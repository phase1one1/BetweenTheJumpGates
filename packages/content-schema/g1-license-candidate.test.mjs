import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-license-candidate.v0.schema.json'));
const records=(await read('content/fixtures/g1-candidates/records.draft.json')).records;
const license=records.find(r=>r.id==='license.civilian_pilot');
test('actual unapproved civilian license candidate has the draft shape',()=>assert.equal(validate(license),true,JSON.stringify(validate.errors)));
test('rejects false authorization claims, invalid identity, absent decisions and unknown fields',()=>{
  for(const mutate of [
    r=>{delete r.id;},r=>{delete r.revocationPolicy;},r=>{r.id='invalid';},r=>{r.kind='faction';},
    r=>{r.status='accepted';},r=>{r.subjectScope='campaign';},r=>{r.grantPolicy='automatic';},
    r=>{r.revocationPolicy='never';},r=>{r.displayName='   ';},r=>{r.script='grant()';}
  ]){const candidate=structuredClone(license);mutate(candidate);assert.equal(validate(candidate),false);}
});
