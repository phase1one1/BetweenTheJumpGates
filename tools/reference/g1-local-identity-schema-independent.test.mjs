import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root)));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const hull=await read('content/fixtures/g1/ship.meridian.json'),loadout=await read('content/fixtures/g1/loadout.meridian.json');
const adapt=(r,type)=>({...structuredClone(r),recordType:type,schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'independent review',sourceRecordIds:[]}});
test('schema rejects exact duplicate objects but permits same IDs on differing objects',()=>{
  const h=adapt(hull,'hull');h.slots.push(structuredClone(h.slots[0]));assert.equal(validate(h),false);
  h.slots[h.slots.length-1].maxSize++;assert.equal(validate(h),true,JSON.stringify(validate.errors));
  const l=adapt(loadout,'loadout');l.installed.push(structuredClone(l.installed[0]));assert.equal(validate(l),false);
  l.installed[l.installed.length-1].outfitId='outfit.test.other';assert.equal(validate(l),true,JSON.stringify(validate.errors));
});
test('schema permits same weapon group number with different mount sets',()=>{
  const l=adapt(loadout,'loadout');l.weaponGroups.push({group:1,mountIds:['rack_a']});
  assert.equal(validate(l),true,JSON.stringify(validate.errors));
  assert.equal(l.weaponGroups.filter(g=>g.group===1).length,2);
});
