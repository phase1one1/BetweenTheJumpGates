import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1LoadoutReferenceFields} from '../../packages/content-schema/g1-loadout-reference-fields.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const raw=await read('content/fixtures/g1/loadout.meridian.json');
const adapted=()=>({...structuredClone(raw),recordType:'loadout',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'independent review',sourceRecordIds:[]}});
test('maximum schema-valid arrays retain every global occurrence in exact order',()=>{
  const r=adapted();r.installed=Array.from({length:128},(_,i)=>({slotId:`slot_${i}`,outfitId:'outfit.test.same'}));
  r.ammo=Array.from({length:64},(_,i)=>({ammoId:'ammo.test.same',quantity:i}));
  assert.equal(validate(r),true,JSON.stringify(validate.errors));
  const result=g1LoadoutReferenceFields(r);assert.equal(result.length,193);
  assert.deepEqual(result[0],{path:'/hullId',id:r.hullId,field:'hullId'});
  for(let i=0;i<128;i++)assert.deepEqual(result[1+i],{path:`/installed/${i}/outfitId`,id:'outfit.test.same',field:'outfitId'});
  for(let i=0;i<64;i++)assert.deepEqual(result[129+i],{path:`/ammo/${i}/ammoId`,id:'ammo.test.same',field:'ammoId'});
});
test('schema-valid local and provenance references remain outside global helper scope',()=>{
  const r=adapted();r.provenance={tier:'screen',note:'synthetic',sourceRecordIds:['source.test.ref']};
  r.weaponGroups=[{group:1,mountIds:['nose_a']}];
  // Different objects sharing a local slot are schema-valid but need a separate occupancy check.
  r.installed=[{slotId:'reactor',outfitId:'outfit.test.one'},{slotId:'reactor',outfitId:'outfit.test.two'}];
  assert.equal(validate(r),true,JSON.stringify(validate.errors));
  const result=g1LoadoutReferenceFields(r);
  assert.deepEqual(result.map(x=>x.path),['/hullId','/installed/0/outfitId','/installed/1/outfitId']);
  assert.ok(!result.some(x=>x.id==='source.test.ref'||x.id==='reactor'||x.id==='nose_a'));
});
test('missing required ammo fails schema before extraction; helper precondition is not enforced',()=>{
  const r=adapted();delete r.ammo;assert.equal(validate(r),false);
  assert.throws(()=>g1LoadoutReferenceFields(r),TypeError);
  r.ammo=[];assert.equal(validate(r),true,JSON.stringify(validate.errors));assert.equal(g1LoadoutReferenceFields(r).length,5);
});
