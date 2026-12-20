// Offline vectors for a proposed exact-byte digest; not a migration executor.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {compileMigrationPlanDraft} from './migration-plan-draft.mjs';

const source='{"version":1,"operations":[{"kind":"create_table","table":"sample","columns":[{"name":"value","type":"integer","nullable":false}]}]}';
const spaced='{ "version":1,"operations":[{"kind":"create_table","table":"sample","columns":[{"name":"value","type":"integer","nullable":false}]}]}';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

test('exact UTF-8 source bytes distinguish whitespace despite same draft plan',()=>{
  assert.equal(digest(Buffer.from(source,'utf8')),'d472f114d0641e77e3c392a7e03517f289f56e8a540f65a9239e3f6f2f902b68');
  assert.equal(digest(Buffer.from(spaced,'utf8')),'e301877b689ca3d74dc11f0eefd47385e3c9c7450335237620e885990a106266');
  assert.notEqual(digest(Buffer.from(source)),digest(Buffer.from(spaced)));
  assert.deepEqual(compileMigrationPlanDraft(JSON.parse(source)),compileMigrationPlanDraft(JSON.parse(spaced)));
});

test('candidate snapshot hashes the selected view and survives later caller mutation',()=>{
  const encoded=Buffer.from(source,'utf8');
  const container=Buffer.concat([Buffer.from([0xff]),encoded,Buffer.from([0x00])]);
  const snapshot=Buffer.from(container.subarray(1,-1));
  const captured=digest(snapshot);
  container.fill(0);
  assert.equal(digest(snapshot),captured);
  assert.equal(captured,'d472f114d0641e77e3c392a7e03517f289f56e8a540f65a9239e3f6f2f902b68');
});

test('ordinary JSON parsing accepts duplicate keys and is not the strict validation boundary',()=>{
  const duplicate='{"version":0,"version":1,"operations":[]}';
  assert.equal(JSON.parse(duplicate).version,1);
  assert.notEqual(digest(Buffer.from(duplicate)),digest(Buffer.from('{"version":1,"operations":[]}')));
});
