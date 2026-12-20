import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1PowerOutfitReferenceFields as extract} from '../../packages/content-schema/g1-power-outfit-reference-fields.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const originals=await Promise.all(['outfit.reactor.json','outfit.drive.json'].map(f=>read(`content/fixtures/g1/${f}`)));
function adapted(i){return {...structuredClone(originals[i]),recordType:['reactor','drive'][i],schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}};}
test('schema-valid power outfits preserve exact record-relative asset path for each kind',()=>{
  for(let i=0;i<2;i++){const r=adapted(i);assert.equal(validate(r),true,JSON.stringify(validate.errors));assert.deepEqual(extract(r),[{path:'/assetId',id:originals[i].assetId,category:'asset'}]);}
});
test('recordType alone cannot substitute for validating kind and required asset field',()=>{
  const spoof=adapted(0);spoof.kind='drive';assert.equal(validate(spoof),false);assert.equal(extract(spoof)[0].id,spoof.assetId);
  const missing=adapted(1);delete missing.assetId;assert.equal(validate(missing),false);assert.equal(extract(missing)[0].id,undefined);
});
test('a syntactically valid ID prefix and source provenance do not establish target category',()=>{
  const r=adapted(0);r.assetId='weapon.fixture.shared';r.provenance={tier:'screen',note:'synthetic',sourceRecordIds:['source.fixture.ref']};
  assert.equal(validate(r),true,JSON.stringify(validate.errors));assert.deepEqual(extract(r),[{path:'/assetId',id:'weapon.fixture.shared',category:'asset'}]);
});
