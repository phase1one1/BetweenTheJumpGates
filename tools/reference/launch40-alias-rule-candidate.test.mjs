// Candidate prefix rule over a caller-supplied validated source table, not runtime registry.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isContentId} from '../../packages/contracts/content-id.mjs';
const root=new URL('../../',import.meta.url);
const doc=JSON.parse(await readFile(new URL('content/fixtures/launch40-roster-anchors.draft.json',root),'utf8'));
function candidate(rows){
  if(!Array.isArray(rows)||rows.length!==40)throw TypeError('invalid roster');
  const byKey=new Map(),ids=new Set();
  for(const r of rows){
    const id=`system.${r.suffix}`;
    if(!Number.isSafeInteger(r.mapKey)||r.mapKey<1||r.mapKey>40||typeof r.suffix!=='string'||!/^[a-z][a-z0-9_]*(?![\s\S])/.test(r.suffix)||!isContentId(id)||byKey.has(r.mapKey)||ids.has(id))throw TypeError('invalid or duplicate');
    byKey.set(r.mapKey,id);ids.add(id);
  }
  return key=>Number.isSafeInteger(key)?byKey.get(key):undefined;
}
test('table-derived candidate maps keys to distinct valid prefixed IDs',()=>{
  const lookup=candidate(doc.systems);
  assert.equal(lookup(1),'system.epsilon');assert.equal(lookup(19),'system.sigma_957');
  assert.equal(lookup(38),'system.zhadum');assert.equal(new Set(doc.systems.map(x=>lookup(x.mapKey))).size,40);
  for(const bad of ['1',0,41,1.5,null])assert.equal(lookup(bad),undefined);
});
test('duplicate aliases or suffixes and noncanonical suffixes fail before lookup',()=>{
  const duplicateKey=structuredClone(doc.systems);duplicateKey[1].mapKey=1;
  const duplicateSuffix=structuredClone(doc.systems);duplicateSuffix[1].suffix=duplicateSuffix[0].suffix;
  const uppercase=structuredClone(doc.systems);uppercase[1].suffix='New_Harbor';
  const multipleSegments=structuredClone(doc.systems);multipleSegments[1].suffix='new.harbor';
  for(const bad of [duplicateKey,duplicateSuffix,uppercase,multipleSegments])assert.throws(()=>candidate(bad));
});
test('syntactically valid invented suffix passes shape, so source authenticity matters',()=>{
  const forged=structuredClone(doc.systems);forged[0].suffix='not_epsilon';
  assert.equal(candidate(forged)(1),'system.not_epsilon');
});
