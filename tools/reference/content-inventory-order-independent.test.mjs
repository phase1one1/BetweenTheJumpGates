// Finite Buffer.compare checks only; keys are already-authorized copied bytes.
import {test} from 'node:test';
import assert from 'node:assert/strict';

test('sampled byte keys have antisymmetric and transitive lexicographic order',()=>{
  const keys=[Buffer.from([0]),Buffer.from([0,0]),Buffer.from([0,255]),Buffer.from([1]),Buffer.from([1,0]),Buffer.from([128]),Buffer.from([255])];
  for(const a of keys) for(const b of keys) {
    assert.equal(Math.sign(Buffer.compare(a,b))+Math.sign(Buffer.compare(b,a)),0);
    for(const c of keys) if(Buffer.compare(a,b)<0&&Buffer.compare(b,c)<0) assert.ok(Buffer.compare(a,c)<0);
  }
});

test('identical keys remain duplicates regardless of distinct leaf labels',()=>{
  const entries=[{key:Buffer.from([0,255]),digest:'a'},{key:Buffer.from([0,255]),digest:'b'}];
  entries.sort((a,b)=>Buffer.compare(a.key,b.key));
  assert.equal(Buffer.compare(entries[0].key,entries[1].key),0);
  assert.notEqual(entries[0].digest,entries[1].digest);
});
