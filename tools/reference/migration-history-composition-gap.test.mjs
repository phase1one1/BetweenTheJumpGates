// Counterexamples only; no database or persisted ledger.
import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMigrationCandidateDraft as prepare} from './migration-candidate-composition-draft.mjs';
import {decideMigrationHistoryDraft as decide} from './migration-history-draft.mjs';
const enc=new TextEncoder();
const doc=table=>`{"version":1,"operations":[{"kind":"create_table","table":"${table}","columns":[{"name":"value","type":"integer","nullable":false}]}]}`;
const make=(id,table)=>prepare(id,enc.encode(doc(table))).record;
test('a next candidate is admitted despite a well-formed altered predecessor',()=>{
  const genuine=make('0001_first','fixture_a'),altered=make('0001_first','fixture_other'),next=make('0002_second','fixture_b');
  assert.notEqual(genuine.sourceDigest,altered.sourceDigest);
  assert.deepEqual(decide([altered],next),{decision:'apply'});
  assert.deepEqual(decide([altered],genuine),{decision:'conflict'});
});
test('a truncated suffix is indistinguishable from a legitimately shorter history',()=>{
  const first=make('0001_first','fixture_a'),second=make('0002_second','fixture_b');
  assert.deepEqual(decide([first,second],second),{decision:'no_op'});
  assert.deepEqual(decide([first],second),{decision:'apply'});
});
test('visible internal gaps and missing tuple dimensions fail, not as a valid next migration',()=>{
  const first=make('0001_first','fixture_a'),second=make('0002_second','fixture_b');
  assert.deepEqual(decide([second],first),{decision:'invalid_history'});
  const partial={...first};delete partial.planDigest;
  assert.deepEqual(decide([partial],second),{decision:'invalid_history'});
});
