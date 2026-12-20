import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1PowerOutfitReferenceFields as extract} from '../../packages/content-schema/g1-power-outfit-reference-fields.mjs';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await Promise.all(['outfit.reactor.json','outfit.drive.json'].map(name=>read(`content/fixtures/g1/${name}`)));
function adapted(index){return {...structuredClone(original[index]),recordType:['reactor','drive'][index],schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'synthetic schema review',sourceRecordIds:[]}};}
test('adapted real reactor and drive emit their respective asset references',()=>{
  for(let i=0;i<2;i++){
    const record=adapted(i);assert.equal(validate(record),true,JSON.stringify(validate.errors));
    assert.deepEqual(extract(record),[{path:'/assetId',id:record.assetId,category:'asset'}]);
  }
});
test('schema-valid missing or wrong-category assets still fail provisional lookup',()=>{
  const record=adapted(0),ref=extract(record)[0],registry=createReferenceRegistry([{id:ref.id,category:'weapon'}],new Set(['asset','weapon']));
  assert.equal(validate(record),true);assert.equal(registry.resolve(ref.id,ref.category).code,'WRONG_CATEGORY');
  assert.equal(createReferenceRegistry([],new Set(['asset'])).resolve(ref.id,'asset').code,'MISSING_REFERENCE');
});
test('schema rejects missing asset and helper snapshots IDs without inspecting provenance',()=>{
  const bad=adapted(1);delete bad.assetId;assert.equal(validate(bad),false);
  const record=adapted(1);record.provenance={tier:'screen',note:'synthetic',sourceRecordIds:['source.test.reference']};
  assert.equal(validate(record),true,JSON.stringify(validate.errors));
  const refs=extract(record),previous=record.assetId;record.assetId='asset.test.changed';
  assert.deepEqual(refs,[{path:'/assetId',id:previous,category:'asset'}]);
  assert.throws(()=>extract({recordType:'hull'}));
});
