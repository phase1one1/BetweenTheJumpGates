import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-outfit-candidate.v0.schema.json'));
const candidates=(await read('content/fixtures/g1-candidates/records.draft.json')).records.filter(r=>['utility','fixed_weapon'].includes(r.kind));
test('actual scanner and fixed-weapon candidates match draft review shapes',()=>{
  assert.equal(candidates.length,2);for(const record of candidates)assert.equal(validate(record),true,JSON.stringify(validate.errors));
});
test('rejects fake acceptance, missing dependencies, invalid values and changed unresolved claims',()=>{
  const scanner=candidates.find(r=>r.kind==='utility'),gun=candidates.find(r=>r.kind==='fixed_weapon');
  for(const [sample,change] of [
    [scanner,r=>{r.status='accepted';}],[scanner,r=>{delete r.assetId;}],[scanner,r=>{r.scanRules='approved';}],
    [scanner,r=>{r.candidateRatedInputW=-1;}],[scanner,r=>{r.size=0;}],[scanner,r=>{r.extra='unknown';}],
    [gun,r=>{delete r.weaponId;}],[gun,r=>{r.fitAndClearance='approved';}],[gun,r=>{r.busAndRecoil='ready';}],
    [gun,r=>{r.massKg=0;}],[gun,r=>{r.kind='utility';}],[gun,r=>{r.assetId='bad';}],
  ]){const record=structuredClone(sample);change(record);assert.equal(validate(record),false);}
});
