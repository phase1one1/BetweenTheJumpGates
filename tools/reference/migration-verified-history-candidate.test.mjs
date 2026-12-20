// Test-only composition. No witness authentication, DB or SQL execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMigrationCandidateDraft as prepare} from './migration-candidate-composition-draft.mjs';
import {computeHistoryFrontierDraft as compute,compareHistoryFrontierDraft as compare} from './migration-frontier-draft.mjs';
import {decideMigrationHistoryDraft as decide} from './migration-history-draft.mjs';
const enc=new TextEncoder(),format='b5.synthetic-history-witness.v1',target='synthetic_fixture';
const doc=table=>`{"version":1,"operations":[{"kind":"create_table","table":"${table}","columns":[{"name":"value","type":"integer","nullable":false}]}]}`;
const candidate=(id,table)=>prepare(id,enc.encode(doc(table))).record;
const first=candidate('0001_first','fixture_a'),second=candidate('0002_second','fixture_b');
const witness=history=>({format,target,...compute(history)});
function review(history,proof,next){
  // Synthetic ordinary data; a match does not authenticate this object.
  if(!proof||Object.keys(proof).length!==4||proof.format!==format||proof.target!==target)return {decision:'stop_invalid_witness'};
  const result=compare(history,{count:proof.count,digest:proof.digest});
  if(result.comparison!=='match')return {decision:'stop_'+result.comparison};
  return {decision:'untrusted_'+decide(history,next).decision};
}
test('matching synthetic witness permits only untrusted history comparison',()=>{
  assert.deepEqual(review([first],witness([first]),second),{decision:'untrusted_apply'});
  assert.deepEqual(review([first,second],witness([first,second]),second),{decision:'untrusted_no_op'});
});
test('truncation, modified predecessor and invalid witness fail closed in this comparison',()=>{
  const full=witness([first,second]),changed=candidate('0001_first','fixture_changed');
  assert.equal(review([first],full,second).decision,'stop_mismatch');
  assert.equal(review([changed,second],full,second).decision,'stop_mismatch');
  assert.equal(review([first,second],{...full,format:'future'},second).decision,'stop_invalid_witness');
  assert.equal(review([first,second],{...full,target:'other'},second).decision,'stop_invalid_witness');
  assert.equal(review([first,second],{...full,digest:'x'},second).decision,'stop_invalid');
});
test('rolling back both witness and history is indistinguishable from a genuine prefix',()=>{
  const genuinelyShort={history:[first],proof:witness([first])},rolledBack=structuredClone(genuinelyShort);
  assert.deepEqual(review(genuinelyShort.history,genuinelyShort.proof,second),review(rolledBack.history,rolledBack.proof,second));
  assert.equal(review(rolledBack.history,rolledBack.proof,second).decision,'untrusted_apply');
});
