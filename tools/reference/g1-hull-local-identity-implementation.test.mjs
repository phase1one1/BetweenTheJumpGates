import test from 'node:test';
import assert from 'node:assert/strict';
import {createG1HullLocalIdentity as create} from '../../packages/content-schema/g1-hull-local-identity.mjs';
const hull=()=>({slots:[{id:'a'},{id:'b'}],mounts:[{id:'a'},{id:'c'}]});
test('same spelling resolves independently within each selected namespace',()=>{
  const index=create(hull());assert.equal(index.ok,true);
  assert.deepEqual(index.resolve('slot','a'),{ok:true,index:0});
  assert.deepEqual(index.resolve('mount','a'),{ok:true,index:0});
  assert.deepEqual(index.resolve('slot','c'),{ok:false,code:'MISSING_LOCATION'});
  assert.deepEqual(index.resolve('mount','b'),{ok:false,code:'MISSING_LOCATION'});
  assert.deepEqual(index.resolve('other','a'),{ok:false,code:'INVALID_NAMESPACE'});
});
test('duplicates reject the whole index with the conflicting positions, even if unused',()=>{
  for(const [property,kind] of [['slots','slot'],['mounts','mount']]){
    const h=hull();h[property].push({id:h[property][0].id});
    assert.deepEqual(create(h),{ok:false,code:'DUPLICATE_LOCATION',kind,id:'a',firstIndex:0,index:2});
  }
});
test('indexes are per hull and snapshot identities after construction',()=>{
  const h=hull(),first=create(h),other=create({slots:[{id:'z'}],mounts:[]});
  h.slots[0].id='changed';h.mounts.push({id:'new'});
  assert.deepEqual(first.resolve('slot','a'),{ok:true,index:0});
  assert.deepEqual(first.resolve('mount','new'),{ok:false,code:'MISSING_LOCATION'});
  assert.deepEqual(other.resolve('slot','a'),{ok:false,code:'MISSING_LOCATION'});
  assert.deepEqual(other.resolve('slot','z'),{ok:true,index:0});
});
