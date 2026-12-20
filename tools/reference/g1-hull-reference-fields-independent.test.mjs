import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1HullReferenceFields as extract} from '../../packages/content-schema/g1-hull-reference-fields.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await read('content/fixtures/g1/ship.meridian.json');
function hull(){return {...structuredClone(original),recordType:'hull',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}};}
test('maximum license array retains each source index and proposed category',()=>{
  const h=hull();h.acquisition.licenseIds=Array.from({length:32},(_,i)=>`license.fixture.l${i}`);
  assert.equal(validate(h),true,JSON.stringify(validate.errors));const refs=extract(h);
  assert.equal(refs.length,36);for(let i=0;i<32;i++)assert.deepEqual(refs[i+4],{path:`/acquisition/licenseIds/${i}`,id:`license.fixture.l${i}`,category:'license'});
});
test('empty array is valid but missing or duplicate entries are not accepted by v0 shape',()=>{
  const h=hull();h.acquisition.licenseIds=[];assert.equal(validate(h),true);assert.equal(extract(h).length,4);
  delete h.acquisition.licenseIds;assert.equal(validate(h),false);assert.throws(()=>extract(h));
  h.acquisition.licenseIds=['license.fixture.same','license.fixture.same'];assert.equal(validate(h),false);
});
test('absent scalar and generic prefixes expose schema-validation and category preconditions',()=>{
  const h=hull();delete h.factionId;assert.equal(validate(h),false);assert.equal(extract(h)[0].id,undefined);
  h.factionId='weapon.fixture.generic';assert.equal(validate(h),true);assert.deepEqual(extract(h)[0],{path:'/factionId',id:'weapon.fixture.generic',category:'faction'});
});
