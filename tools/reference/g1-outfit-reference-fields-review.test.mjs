import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1OutfitReferenceFields as extract} from '../../packages/content-schema/g1-outfit-reference-fields.mjs';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-outfit-candidate.v0.schema.json'));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),extra=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
const scanner=direct.records.find(r=>r.kind==='utility'),gun=direct.records.find(r=>r.kind==='fixed_weapon');
// Categories are reviewer-supplied for this fixture, not derived or approved.
const identities=extra.records.map(r=>({id:r.id,category:r.kind==='visual_asset'?'asset':'weapon'}));
const registry=createReferenceRegistry(identities,new Set(['asset','weapon']));
test('validated actual candidates emit exactly their source-specific reference occurrences',()=>{
  for(const r of [scanner,gun])assert.equal(validate(r),true,JSON.stringify(validate.errors));
  assert.deepEqual(extract(scanner),[{path:'/assetId',id:scanner.assetId,category:'asset'}]);
  assert.deepEqual(extract(gun),[{path:'/assetId',id:gun.assetId,category:'asset'},{path:'/weaponId',id:gun.weaponId,category:'weapon'}]);
  for(const r of [scanner,gun])for(const ref of extract(r))assert.equal(registry.resolve(ref.id,ref.category).ok,true);
});
test('valid syntax does not hide absent or wrong-category targets',()=>{
  const missing={...gun,weaponId:'weapon.test.missing'};assert.equal(validate(missing),true);
  const ref=extract(missing).find(x=>x.path==='/weaponId');assert.equal(registry.resolve(ref.id,ref.category).code,'MISSING_REFERENCE');
  const wrong={...gun,weaponId:scanner.assetId};assert.equal(validate(wrong),true);
  const wrongRef=extract(wrong).find(x=>x.path==='/weaponId');assert.equal(registry.resolve(wrongRef.id,wrongRef.category).code,'WRONG_CATEGORY');
});
test('schema rejects missing fields before extraction, and output snapshots IDs',()=>{
  const bad={...gun};delete bad.weaponId;assert.equal(validate(bad),false);
  const copy=structuredClone(gun),before=structuredClone(copy),refs=extract(copy);assert.deepEqual(copy,before);
  copy.weaponId='weapon.test.changed';assert.equal(refs[1].id,before.weaponId);
  assert.throws(()=>extract({kind:'unknown'}));
});
