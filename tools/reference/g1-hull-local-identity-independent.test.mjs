// Independent review over the unapproved v0 schema's ordinary JSON hulls.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import {createG1HullLocalIdentity} from '../../packages/content-schema/g1-hull-local-identity.mjs';

const read=async path=>JSON.parse(await readFile(new URL(`../../${path}`,import.meta.url)));
const ajv=new Ajv2020({strict:true});
ajv.addSchema(await read('packages/content-schema/content-id.v1.schema.json'));
const shape=ajv.compile(await read('packages/content-schema/g1-records.v0.schema.json'));
async function hull(){
  const value=await read('content/fixtures/g1/ship.meridian.json');
  Object.assign(value,{recordType:'hull',schemaVersion:0,contentVersion:'fixture.0',provenance:{tier:'inspired',note:'Synthetic review',sourceRecordIds:[]}});
  return value;
}

test('schema-valid equal spelling resolves to distinct indices in separate namespaces',async()=>{
  const value=await hull();value.mounts[0].id=value.slots[2].id;
  assert.equal(shape(value),true,JSON.stringify(shape.errors));
  const index=createG1HullLocalIdentity(value);
  assert.deepEqual(index.resolve('slot','utility_a'),{ok:true,index:2});
  assert.deepEqual(index.resolve('mount','utility_a'),{ok:true,index:0});
  assert.deepEqual(index.resolve('slot','nose_a'),{ok:false,code:'MISSING_LOCATION'});
});

test('schema-valid distinct objects with same local ID fail identity uniqueness',async()=>{
  const value=await hull();value.slots.push({...value.slots[0],maxSize:value.slots[0].maxSize+1});
  assert.equal(shape(value),true,JSON.stringify(shape.errors));
  assert.deepEqual(createG1HullLocalIdentity(value),{ok:false,code:'DUPLICATE_LOCATION',kind:'slot',id:'reactor',firstIndex:0,index:3});
});

test('identity snapshot alone does not freeze or bind the caller hull',async()=>{
  const value=await hull();assert.equal(shape(value),true);
  const index=createG1HullLocalIdentity(value);
  value.slots.reverse(); // Deliberately violate the immutable-hull precondition.
  const result=index.resolve('slot','reactor');
  assert.deepEqual(result,{ok:true,index:0});
  assert.notEqual(value.slots[result.index].id,'reactor');
  // The caller must retain the same immutable selected hull, not use a stale
  // index as authorization or assume this helper freezes its input.
});
