import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReferenceRegistry} from './reference-registry.mjs';

test('resolves exact identity and category without granting readiness',()=>{
  const records=[{id:'asset.example',category:'asset'},{id:'weapon.example',category:'weapon'}];
  const categories=new Set(['asset','weapon']);
  const registry=createReferenceRegistry(records,categories);
  assert.deepEqual(registry.resolve('asset.example','asset'),{ok:true,id:'asset.example'});
  assert.deepEqual(registry.resolve('asset.missing','asset'),{ok:false,code:'MISSING_REFERENCE'});
  assert.deepEqual(registry.resolve('asset.example','weapon'),{ok:false,code:'WRONG_CATEGORY'});
  assert.deepEqual(registry.resolve('asset.example','unknown'),{ok:false,code:'INVALID_REFERENCE'});
  records[0].category='weapon'; categories.delete('asset');
  assert.deepEqual(registry.resolve('asset.example','asset'),{ok:true,id:'asset.example'});
});
test('rejects duplicate, malformed, unregistered and sparse entries',()=>{
  const categories=new Set(['asset','weapon']);
  assert.throws(()=>createReferenceRegistry([{id:'asset.example',category:'asset'},{id:'asset.example',category:'weapon'}],categories),/Duplicate/);
  assert.throws(()=>createReferenceRegistry([{id:'Bad',category:'asset'}],categories),TypeError);
  assert.throws(()=>createReferenceRegistry([{id:'asset.example',category:'other'}],categories),TypeError);
  assert.throws(()=>createReferenceRegistry(Array(1),categories),TypeError);
});
