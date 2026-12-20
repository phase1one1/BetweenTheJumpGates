import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareInventoryByteKeys as compare} from '../../packages/content-schema/inventory-byte-key-order.mjs';
const bytes=(...values)=>Uint8Array.from(values);
test('compares first differing unsigned byte and strict prefixes',()=>{
  const keys=[bytes(255),bytes(97,0),bytes(97),bytes(65),bytes(128),bytes(97,1)];
  assert.deepEqual(keys.sort(compare).map(k=>Buffer.from(k).toString('hex')),['41','61','6100','6101','80','ff']);
  assert.equal(compare(bytes(127),bytes(128)),-1);
  assert.equal(compare(bytes(128),bytes(127)),1);
  assert.equal(compare(bytes(1),bytes(1,0)),-1);
  assert.equal(compare(bytes(1,0),bytes(1)),1);
});
test('identical byte sequences compare equal regardless of allocation',()=>{
  assert.equal(compare(bytes(0,255),bytes(0,255)),0);
  assert.notEqual(compare(bytes(0,255),bytes(0,254)),0);
});
