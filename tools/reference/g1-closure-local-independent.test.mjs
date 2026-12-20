// Bounded component review, not an invocation of the test-private snapshotReview.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import {createG1HullLocalIdentity} from '../../packages/content-schema/g1-hull-local-identity.mjs';
import {checkG1LocationOccupancy} from '../../packages/content-schema/g1-location-occupancy.mjs';
const root=new URL('../../',import.meta.url),read=async p=>JSON.parse(await readFile(new URL(p,root),'utf8'));
const ajv=new Ajv2020({strict:true});ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const validate=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
const originalHull=await read('content/fixtures/g1/ship.meridian.json'),originalLoadout=await read('content/fixtures/g1/loadout.meridian.json');
function adapt(r,type){return {...structuredClone(r),recordType:type,schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}};}
test('valid local references alone do not detect duplicate occupancy',()=>{
  const hull=adapt(originalHull,'hull'),loadout=adapt(originalLoadout,'loadout');
  loadout.installed[2].slotId='reactor';assert.equal(validate(hull),true);assert.equal(validate(loadout),true);
  const locations=createG1HullLocalIdentity(hull);assert.equal(locations.ok,true);
  for(const item of loadout.installed){const kind=Object.hasOwn(item,'slotId')?'slot':'mount';assert.equal(locations.resolve(kind,item[kind==='slot'?'slotId':'mountId']).ok,true);}
  assert.equal(checkG1LocationOccupancy(loadout.installed).code,'LOCATION_OCCUPIED');
});
test('same label may exist in both local namespaces without ambiguity',()=>{
  const hull=adapt(originalHull,'hull');hull.mounts[0].id='reactor';assert.equal(validate(hull),true);
  const locations=createG1HullLocalIdentity(hull);assert.equal(locations.ok,true);assert.equal(locations.resolve('slot','reactor').ok,true);assert.equal(locations.resolve('mount','reactor').ok,true);
});
