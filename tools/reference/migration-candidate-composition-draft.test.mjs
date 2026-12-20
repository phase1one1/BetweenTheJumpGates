import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareMigrationCandidateDraft as prepare} from './migration-candidate-composition-draft.mjs';
import {decideMigrationHistoryDraft as decide} from './migration-history-draft.mjs';
import {migrationIdentityDigestDraft as framed} from './migration-identity-framing-draft.mjs';
const enc=new TextEncoder();
const source='{"version":1,"operations":[{"kind":"create_table","table":"fixture_a","columns":[{"name":"value","type":"integer","nullable":false}]}]}';
const make=(text=source,id='0001_first')=>prepare(id,enc.encode(text));
test('exact prepared bytes and plan produce the four-field history record plus separate framed digest',()=>{
  const a=make();assert.deepEqual(Object.keys(a.record),['id','sourceDigest','planDigest','compiler']);
  assert.equal(a.identityDigest,framed(a.record));assert.deepEqual(decide([],a.record),{decision:'apply'});
  assert.deepEqual(decide([a.record],make().record),{decision:'no_op'});
  assert.deepEqual(decide([],{...a.record,identityDigest:a.identityDigest}),{decision:'invalid_input'});
});
test('same ordinal with changed exact bytes, plan or ID conflicts rather than being treated as a retry',()=>{
  const original=make(),space=make(` ${source}\n`),changed=make(source.replace('fixture_a','fixture_b')),renamed=make(source,'0001_other');
  assert.notEqual(space.record.sourceDigest,original.record.sourceDigest);assert.equal(space.record.planDigest,original.record.planDigest);
  for(const next of [space,changed,renamed]){assert.notEqual(next.identityDigest,original.identityDigest);assert.deepEqual(decide([original.record],next.record),{decision:'conflict'});}
});
test('invalid ID or malformed/unsafe input cannot form a candidate',()=>{
  assert.throws(()=>make(source,'0000_first'),TypeError);
  assert.throws(()=>make(source.replace('"version":1','"version":0,"version":1')),/duplicate_key/);
  assert.throws(()=>prepare('0001_first',new Uint8Array(new SharedArrayBuffer(4))),TypeError);
});
