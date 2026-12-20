// Actual helper checks: no pack/compiler/authorization assumptions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReferenceRegistry as create} from '../../packages/content-schema/reference-registry.mjs';

test('identity and approved category snapshots survive ordinary caller mutations',()=>{
  const record={id:'asset.fixture.ship',category:'asset'},records=[record],categories=new Set(['asset']);
  const registry=create(records,categories);record.id='asset.fixture.other';record.category='other';records.length=0;categories.clear();
  assert.deepEqual(registry.resolve('asset.fixture.ship','asset'),{ok:true,id:'asset.fixture.ship'});
  assert.deepEqual(registry.resolve('asset.fixture.other','asset'),{ok:false,code:'MISSING_REFERENCE'});
});
test('complete duplicate check, holes and inherited indexes reject construction',()=>{
  const ok={id:'asset.fixture.ship',category:'asset'}, categories=new Set(['asset','collision']);
  assert.throws(()=>create([ok,{id:ok.id,category:'collision'}],categories),/Duplicate/);
  assert.throws(()=>create([ok,{...ok}],categories),/Duplicate/);
  const sparse=Array(1);Object.setPrototypeOf(sparse,Object.assign(Object.create(Array.prototype),{'0':ok}));
  assert.throws(()=>create(sparse,categories),/Sparse/);
});
test('resolving bad IDs, wrong category and absent IDs produces distinct results',()=>{
  const r=create([{id:'asset.fixture.ship',category:'asset'}],new Set(['asset','collision']));
  assert.deepEqual(r.resolve('ASSET.fixture.ship','asset'),{ok:false,code:'INVALID_REFERENCE'});
  assert.deepEqual(r.resolve('asset.fixture.missing','asset'),{ok:false,code:'MISSING_REFERENCE'});
  assert.deepEqual(r.resolve('asset.fixture.ship','collision'),{ok:false,code:'WRONG_CATEGORY'});
  assert.deepEqual(r.resolve('asset.fixture.ship','not-registered'),{ok:false,code:'INVALID_REFERENCE'});
});
test('category accessors are rejected without executing them',()=>{
  let calls=0;
  const record={id:'asset.fixture.ship',get category(){calls++;return calls<=2?'asset':'unapproved';}};
  assert.throws(()=>create([record],new Set(['asset'])),TypeError);
  assert.equal(calls,0);
});
test('identity accessors cannot overwrite an earlier ID',()=>{
  let calls=0;const spoof={get id(){calls++;return calls<=2?'asset.fixture.other':'asset.fixture.ship';},category:'collision'};
  assert.throws(()=>create([{id:'asset.fixture.ship',category:'asset'},spoof],new Set(['asset','collision'])),TypeError);
  assert.equal(calls,0);
});
test('overridden set methods cannot approve an unregistered category',()=>{
  const categories=new Set(['asset']);categories.has=()=>true;
  assert.throws(()=>create([{id:'asset.fixture.ship',category:'collision'}],categories),TypeError);
});
