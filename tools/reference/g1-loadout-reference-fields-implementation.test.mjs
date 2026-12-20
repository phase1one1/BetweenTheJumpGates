import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1LoadoutReferenceFields as fields} from '../../packages/content-schema/g1-loadout-reference-fields.mjs';
const root=new URL('../../',import.meta.url);
const read=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await read('content/fixtures/g1/loadout.meridian.json');
function adapted(){return {...structuredClone(original),recordType:'loadout',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic schema-review example',sourceRecordIds:[]}};}
function checked(r){assert.equal(validate(r),true,JSON.stringify(validate.errors));return r;}
test('actual sample, adapted to draft envelope, returns exact path and ID for each occurrence',()=>{
  const r=checked(adapted());
  assert.deepEqual(fields(r),[
    {path:'/hullId',id:r.hullId,field:'hullId'},
    ...r.installed.map((item,i)=>({path:`/installed/${i}/outfitId`,id:item.outfitId,field:'outfitId'}))
  ]);
  assert.equal(fields(r).length,5);
});
test('repeated target IDs remain separate occurrences with distinct paths',()=>{
  const r=adapted();r.installed.push({slotId:'another',outfitId:r.installed[0].outfitId});
  r.ammo=[{ammoId:'ammo.kinetic.light_round',quantity:1},{ammoId:'ammo.kinetic.light_round',quantity:2}];checked(r);
  const result=fields(r);
  assert.deepEqual(result.slice(-3),[
    {path:'/installed/4/outfitId',id:r.installed[0].outfitId,field:'outfitId'},
    {path:'/ammo/0/ammoId',id:r.ammo[0].ammoId,field:'ammoId'},
    {path:'/ammo/1/ammoId',id:r.ammo[1].ammoId,field:'ammoId'}]);
  assert.equal(result.length,8);
});
test('results snapshot primitive IDs and do not mutate the source',()=>{
  const r=checked(adapted()),before=structuredClone(r),result=fields(r);
  assert.deepEqual(r,before);r.installed[0].outfitId='outfit.changed.example';
  assert.equal(result[1].id,before.installed[0].outfitId);
});
