// In-memory review of a possible caller discipline, not a content compiler.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import {g1LoadoutReferenceFields} from '../../packages/content-schema/g1-loadout-reference-fields.mjs';
import {createG1HullLocalIdentity} from '../../packages/content-schema/g1-hull-local-identity.mjs';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const shape=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
async function records(){
  const hull=await read('content/fixtures/g1/ship.meridian.json');
  const loadout=await read('content/fixtures/g1/loadout.meridian.json');
  for(const [type,value] of [['hull',hull],['loadout',loadout]]) Object.assign(value,{recordType:type,schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}});
  assert.equal(shape(hull),true);assert.equal(shape(loadout),true);
  return {hull,loadout};
}
function freezeJson(value){
  if(value && typeof value==='object'){for(const item of Object.values(value))freezeJson(item);Object.freeze(value);}
  return value;
}

test('mutable loadout order makes extracted index paths refer to different entries',async()=>{
  const {loadout}=await records();const refs=g1LoadoutReferenceFields(loadout);
  const first=refs.find(ref=>ref.path==='/installed/0/outfitId');
  loadout.installed.reverse();
  assert.notEqual(loadout.installed[0].outfitId,first.id);
});

test('a caller-owned frozen JSON snapshot keeps captured paths and local indices aligned',async()=>{
  const originals=await records();
  const snapshot=freezeJson(structuredClone(originals));
  assert.equal(shape(snapshot.hull),true);assert.equal(shape(snapshot.loadout),true);
  const refs=g1LoadoutReferenceFields(snapshot.loadout);
  const locations=createG1HullLocalIdentity(snapshot.hull);
  assert.equal(snapshot.loadout.hullId,snapshot.hull.id);
  const mount=locations.resolve('mount','nose_a');
  assert.equal(snapshot.hull.mounts[mount.index].id,'nose_a');
  assert.equal(refs.find(ref=>ref.path==='/installed/0/outfitId').id,snapshot.loadout.installed[0].outfitId);
  originals.hull.mounts.reverse();originals.loadout.installed.reverse();
  assert.throws(()=>snapshot.loadout.installed.reverse(),TypeError);
  assert.throws(()=>{snapshot.hull.mounts[0].id='changed';},TypeError);
  assert.equal(snapshot.hull.mounts[mount.index].id,'nose_a');
});

test('local identity helper does not verify the loadout selected this hull',async()=>{
  const {hull,loadout}=await records();
  loadout.hullId='ship.test.other';
  assert.equal(shape(loadout),true);
  const locations=createG1HullLocalIdentity(hull);
  assert.equal(locations.resolve('mount','nose_a').ok,true);
  assert.notEqual(loadout.hullId,hull.id);
});
