// Draft schema counterexamples, not an accepted occupancy validator.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
const root=new URL('../../',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const hull=await read('content/fixtures/g1/ship.meridian.json'),loadout=await read('content/fixtures/g1/loadout.meridian.json');
function adapt(record,recordType){return {...structuredClone(record),recordType,schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic schema-review example',sourceRecordIds:[]}};}
test('distinct slot or mount objects with duplicate local IDs pass uniqueItems',()=>{
  const h=adapt(hull,'hull');h.slots.push({...h.slots[0],maxSize:3});h.mounts.push({...h.mounts[0],maxSize:2});
  assert.equal(validate(h),true,JSON.stringify(validate.errors));
  assert.equal(h.slots.filter(x=>x.id==='reactor').length,2);assert.equal(h.mounts.filter(x=>x.id==='nose_a').length,2);
});
test('two distinct assignments to the same location pass uniqueItems',()=>{
  const l=adapt(loadout,'loadout');l.installed.push({slotId:'reactor',outfitId:'outfit.other.reactor'});
  assert.equal(validate(l),true,JSON.stringify(validate.errors));assert.equal(l.installed.filter(x=>x.slotId==='reactor').length,2);
});
test('same spelling in slot and mount namespaces remains distinct, both/neither fields fail',()=>{
  const h=adapt(hull,'hull');h.mounts[0].id=h.slots[0].id;assert.equal(validate(h),true,JSON.stringify(validate.errors));
  const l=adapt(loadout,'loadout');l.installed[0].mountId='reactor';assert.equal(validate(l),false);
  delete l.installed[0].mountId;delete l.installed[0].slotId;assert.equal(validate(l),false);
});
