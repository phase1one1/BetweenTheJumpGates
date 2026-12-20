import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inventoryDigest} from './pack-inventory-v0.mjs';

const a={path:'content/a.json',sha256:'a'.repeat(64)};
const b={path:'assets/b.glb',sha256:'b'.repeat(64)};
test('inventory ordering is deterministic and bytes use the declared domain and framing',()=>{
  const bytes=`b5-pack-inventory-v0\n${b.path}\t${b.sha256}\n${a.path}\t${a.sha256}\n`;
  assert.equal(inventoryDigest([a,b]),createHash('sha256').update(bytes).digest('hex'));
  assert.equal(inventoryDigest([a,b]),inventoryDigest([b,a]));
  assert.notEqual(inventoryDigest([a,b]),inventoryDigest([{...a,sha256:'c'.repeat(64)},b]));
});
test('rejects ambiguous, escaping and platform-dependent path names',()=>{
  for (const path of ['/a','a/../b','a//b','a/./b','A.json','a\\b','a\nb','é.json','a/'])
    assert.throws(()=>inventoryDigest([{...a,path}]),/invalid path/,path);
  assert.throws(()=>inventoryDigest([a,a]),/duplicate/);
});
test('rejects malformed entries and digests',()=>{
  for (const item of [{...a,extra:1},{...a,sha256:'A'.repeat(64)},{...a,sha256:'x'},{path:a.path},null])
    assert.throws(()=>inventoryDigest([item]));
  assert.throws(()=>inventoryDigest(Array(10001).fill(a)),/invalid inventory/);
});
