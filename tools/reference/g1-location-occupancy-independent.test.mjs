// Independent schema/occupancy scope checks; no custody or fit implementation.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import {checkG1LocationOccupancy} from '../../packages/content-schema/g1-location-occupancy.mjs';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const original=await read('content/fixtures/g1/loadout.meridian.json');
function loadout(installed){
  return {...structuredClone(original),recordType:'loadout',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]},installed};
}

test('schema-valid duplicate locations are caught even if outfit definitions differ',()=>{
  const value=loadout([{slotId:'utility_a',outfitId:'outfit.test.one'},{slotId:'utility_a',outfitId:'outfit.test.two'}]);
  assert.equal(validate(value),true,JSON.stringify(validate.errors));
  assert.deepEqual(checkG1LocationOccupancy(value.installed),{ok:false,code:'LOCATION_OCCUPIED',kind:'slot',id:'utility_a',firstIndex:0,index:1});
});

test('same spelling in separate namespaces and repeated definition remain distinct',()=>{
  const value=loadout([{slotId:'same',outfitId:'outfit.test.same'},{mountId:'same',outfitId:'outfit.test.same'}]);
  assert.equal(validate(value),true,JSON.stringify(validate.errors));
  assert.deepEqual(checkG1LocationOccupancy(value.installed),{ok:true});
  // Neither schema nor this result establishes that the selected hull contains
  // those locations or that two owned instances exist.
});

test('exactly-one-selector validation is a required caller precondition',()=>{
  for(const invalid of [
    {slotId:'a',mountId:'b',outfitId:'outfit.test.one'},
    {outfitId:'outfit.test.one'},
  ]){
    const value=loadout([invalid,{slotId:'other',outfitId:'outfit.test.two'}]);
    assert.equal(validate(value),false);
    assert.deepEqual(checkG1LocationOccupancy(value.installed),{ok:true});
  }
});
