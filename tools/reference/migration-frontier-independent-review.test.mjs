// Pure offline counterexamples: no DB, trusted witness, or actual migration.
import test from 'node:test';
import assert from 'node:assert/strict';
import {computeHistoryFrontierDraft as compute,compareHistoryFrontierDraft as compare} from './migration-frontier-draft.mjs';
const rec=id=>({id,sourceDigest:'a'.repeat(64),planDigest:'b'.repeat(64),compiler:'migration-plan-draft-v1'});
const first=()=>rec('0001_first'),second=()=>rec('0002_second');

test('witness from a different target matches an identical ledger',()=>{
  const databaseA={id:'db-a',history:[first()]},databaseB={id:'db-b',history:[first()]};
  const witnessFromA=compute(databaseA.history);
  assert.equal(compare(databaseB.history,witnessFromA).comparison,'match');
  assert.notEqual(databaseA.id,databaseB.id); // missing target binding
});
test('identical history and witness cannot detect unrecorded schema changes',()=>{
  const history=[first()],witness=compute(history);
  const schemaA={tableExists:true},schemaB={tableExists:false};
  assert.equal(compare(history,witness).comparison,'match');assert.notDeepEqual(schemaA,schemaB);
});
test('split commit and witness update produce safe mismatches in both orders',()=>{
  const old=[first()],next=[first(),second()];
  assert.equal(compare(next,compute(old)).comparison,'mismatch');
  assert.equal(compare(old,compute(next)).comparison,'mismatch');
});
test('matching snapshot can become stale before a later action',()=>{
  const saved=[first()],witness=compute(saved),db={history:[...saved]};
  assert.equal(compare(db.history,witness).comparison,'match');
  db.history.push(second());
  assert.equal(compare(db.history,witness).comparison,'mismatch');
});
