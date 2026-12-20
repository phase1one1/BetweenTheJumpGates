// Candidate schema parity and explicit non-authority examples only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-outfit-candidate.v0.schema.json'));
const fixture=await read('content/fixtures/g1-candidates/records.draft.json');
const scanner=fixture.records.find(record=>record.kind==='utility');
const weapon=fixture.records.find(record=>record.kind==='fixed_weapon');

test('provisional numeric endpoints and nonfinite values behave as declared',()=>{
  for(const [key,accepted,rejected] of [
    ['size',[1,16],[0,17,1.5]],
    ['massKg',[0.1,1000000000],[0,-1,1000000001,Infinity,NaN]],
    ['candidateRatedInputW',[0,1000000000],[-1,1000000001,Infinity,NaN]],
  ]){
    for(const value of accepted) assert.equal(validate({...scanner,[key]:value}),true,`${key}:${value}`);
    for(const value of rejected) assert.equal(validate({...scanner,[key]:value}),false,`${key}:${value}`);
  }
});

test('valid ID syntax does not establish referenced category or existence',()=>{
  // These misleading identities deliberately pass shape only.
  assert.equal(validate({...scanner,assetId:'weapon.test.missing'}),true);
  assert.equal(validate({...weapon,weaponId:'faction.test.missing',assetId:'license.test.missing'}),true);
});
