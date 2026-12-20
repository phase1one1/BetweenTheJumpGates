import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {deriveDraftIdentity} from '../validation/g1-schema-category-draft.mjs';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const schema=await read('packages/content-schema/g1-records.v0.schema.json');
const cases=[['hull','ship.meridian.json'],['reactor','outfit.reactor.json'],['drive','outfit.drive.json'],['loadout','loadout.meridian.json']];

test('every required top-level field is enforced for all four synthetic adapted shapes',async()=>{
  for(const [type,file] of cases){
    const value=await read(`content/fixtures/g1/${file}`);
    Object.assign(value,{recordType:type,schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review only',sourceRecordIds:[]}});
    assert.equal(deriveDraftIdentity(value).ok,true,type);
    for(const key of schema.$defs[type].required){
      const missing=structuredClone(value);delete missing[key];
      assert.deepEqual(deriveDraftIdentity(missing),{ok:false,code:'UNSUPPORTED_OR_INVALID'},`${type}.${key}`);
    }
  }
});

test('malformed JSON-derived object discriminators return refusal rather than coercion errors',()=>{
  for(const text of ['{"recordType":{"toString":null}}','{"recordType":{"toString":null,"valueOf":null}}','{"recordType":["hull"]}']){
    assert.deepEqual(deriveDraftIdentity(JSON.parse(text)),{ok:false,code:'UNSUPPORTED_OR_INVALID'});
  }
});
