import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true,allErrors:false});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-weapon-candidate.v0.schema.json'));
const records=(await read('content/fixtures/g1-candidates/transitive-records.draft.json')).records;
const weapon=records.find(r=>r.id==='weapon.human.light_pulse_cannon');
test('actual unapproved pulse weapon placeholder matches the draft shape',()=>assert.equal(validate(weapon),true,JSON.stringify(validate.errors)));
test('rejects fake approval, missing fields, unresolved-policy replacement and invalid parameters',()=>{
  for(const change of [
    r=>{delete r.id;},r=>{delete r.ammoPolicy;},r=>{r.status='accepted';},r=>{r.kind='visual_asset';},
    r=>{r.candidatePrimitive='burst_projectile';},r=>{r.ammoPolicy='none';},r=>{r.collisionAndMuzzle='verified';},
    r=>{r.damageType='kinetic';},r=>{r.cooldownAndHeat='ready';},r=>{r.candidateShotEnergyJ=-1;},
    r=>{r.candidateShotsPerSecond=0;},r=>{r.candidateProjectileSpeedMps=Infinity;},r=>{r.candidateProjectileLifetimeS=NaN;},
    r=>{r.script='execute()';},r=>{r.id='not-valid';}
  ]){const value=structuredClone(weapon);change(value);assert.equal(validate(value),false);}
});
