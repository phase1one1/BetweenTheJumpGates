import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-collision-candidate.v0.schema.json'));
const records=(await read('content/fixtures/g1-candidates/records.draft.json')).records;
const collision=records.find(r=>r.id==='collision.ship.human.meridian');
test('actual missing-collision placeholder matches the unapproved draft shape',()=>assert.equal(validate(collision),true,JSON.stringify(validate.errors)));
test('does not permit silent omission, fake resolution, approval or extra executable fields',()=>{
  for(const mutate of [
    r=>{delete r.id;},r=>{delete r.broadPhase;},r=>{r.kind='visual_asset';},r=>{r.status='accepted';},
    r=>{r.broadPhase='ready';},r=>{r.physicalProxy='assets/proxy.glb';},r=>{r.hitRegions=[];},
    r=>{r.id='bad';},r=>{r.script='execute()';}
  ]){const value=structuredClone(collision);mutate(value);assert.equal(validate(value),false);}
});
