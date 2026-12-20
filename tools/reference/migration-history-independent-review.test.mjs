// Offline counterexamples; no migration state or SQL is touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import {decideMigrationHistoryDraft as decide} from './migration-history-draft.mjs';
const rec=(id,s='a',p='b')=>({id,sourceDigest:s.repeat(64),planDigest:p.repeat(64),compiler:'migration-plan-draft-v1'});

test('truncated history is indistinguishable from legitimately shorter history to the model',()=>{
  const first=rec('0001_first'),second=rec('0002_second');
  assert.equal(decide([first,second],second).decision,'no_op');
  assert.equal(decide([first],second).decision,'apply');
});
test('coordinated source/plan digest tampering gives an apparently exact retry',()=>{
  const modified=rec('0001_first','c','d');
  assert.equal(decide([modified],{...modified}).decision,'no_op');
});
test('a candidate at a previously applied ordinal with a changed label is conflict',()=>{
  const first=rec('0001_first');assert.equal(decide([first],rec('0001_other')).decision,'conflict');
  assert.equal(decide([first],rec('0003_third')).decision,'out_of_order');
});
test('four-digit numbering ends at 9999 and rejects a 10000th id',()=>{
  const history=Array.from({length:9999},(_,i)=>rec(`${String(i+1).padStart(4,'0')}_m`));
  assert.equal(decide(history,rec('9999_m')).decision,'no_op');
  assert.equal(decide(history,rec('10000_m')).decision,'invalid_input');
});
test('record shape validation ignores symbol properties, which parsed JSON cannot contain',()=>{
  const r=rec('0001_first');r[Symbol('extra')]='ignored';
  assert.equal(decide([],r).decision,'apply');
});
