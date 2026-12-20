import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {checkCandidateBundleIdentities as check} from './g1-candidate-identities-draft.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});
for(const file of ['content-id.v1.schema.json','g1-faction-candidate.v0.schema.json','g1-license-candidate.v0.schema.json','g1-visual-candidate.v0.schema.json','g1-collision-candidate.v0.schema.json','g1-outfit-candidate.v0.schema.json','g1-weapon-candidate.v0.schema.json'])ajv.addSchema(await read(`packages/content-schema/${file}`));
const validate=ajv.compile(await read('packages/content-schema/g1-candidate-bundle.v0.schema.json'));
const direct=await read('content/fixtures/g1-candidates/records.draft.json'),transitive=await read('content/fixtures/g1-candidates/transitive-records.draft.json');
test('actual candidate wrappers have no duplicate IDs across their records',()=>{
  assert.ok(validate(direct));assert.ok(validate(transitive));
  assert.deepEqual(check([direct,transitive]),{ok:true,count:direct.records.length+transitive.records.length});
});
test('individually valid wrappers cannot hide a cross-wrapper duplicate ID',()=>{
  const copy=structuredClone(transitive),duplicate=structuredClone(direct.records[0]);copy.records.push(duplicate);
  assert.equal(validate(direct),true);assert.equal(validate(copy),true,JSON.stringify(validate.errors));
  assert.deepEqual(check([direct,copy]),{ok:false,code:'DUPLICATE_ID',first:'/0/records/0/id',second:`/1/records/${copy.records.length-1}/id`});
});
test('different objects with the same ID in one valid wrapper are rejected',()=>{
  const copy=structuredClone(direct),duplicate=structuredClone(copy.records[0]);duplicate.displayName='Different name';copy.records.push(duplicate);
  assert.equal(validate(copy),true,JSON.stringify(validate.errors));
  assert.equal(check([copy]).code,'DUPLICATE_ID');
  assert.equal(check([{records:[{id:'invalid'}]}]).code,'INVALID_ID');
  assert.equal(check([{records:null}]).code,'INVALID_BUNDLE');
});
