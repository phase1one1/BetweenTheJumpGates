import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-faction-candidate.v0.schema.json'));
const records=(await read('content/fixtures/g1-candidates/records.draft.json')).records;
const faction=records.find(r=>r.id==='faction.earth');
test('actual unapproved Earth faction candidate has the draft shape',()=>assert.equal(validate(faction),true,JSON.stringify(validate.errors)));
test('rejects false approval, resolved policies, malformed ID and unknown fields',()=>{
  for(const mutate of [
    r=>{delete r.id;},r=>{delete r.vendorPolicy;},r=>{r.id='invalid';},r=>{r.kind='license';},
    r=>{r.status='approved';},r=>{r.standingPolicy='automatic';},r=>{r.vendorPolicy='available';},
    r=>{r.displayName='   ';},r=>{r.script='execute()';}
  ]){const record=structuredClone(faction);mutate(record);assert.equal(validate(record),false);}
});
