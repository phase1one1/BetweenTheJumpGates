// Test-only tuple comparison. Syntax, authenticity and authorization are deliberately out of scope.
import test from 'node:test';
import assert from 'node:assert/strict';

const equal = (a,b) => a.length === 3 && b.length === 3 && a.every((v,i) => v === b[i]);
const approved = ['sim-v1','sim-hash-a','content-hash-a'];
test('each already-validated simulation/content component must exactly match its peer',()=>{
  assert.equal(equal(approved,[...approved]),true);
  for (let i=0;i<3;i++) {const other=[...approved];other[i]+='-different';assert.equal(equal(approved,other),false);}
  assert.equal(equal(approved,[approved[0],approved[2],approved[1]]),false);
});
test('no case folding, trimming or prefix/version matching',()=>{
  assert.equal(equal(approved,['SIM-V1',approved[1],approved[2]]),false);
  assert.equal(equal(approved,[' sim-v1',approved[1],approved[2]]),false);
  assert.equal(equal(approved,['sim-v1.1',approved[1],approved[2]]),false);
});
test('string equality alone does not validate a digest, build or authenticated peer',()=>{
  const fabricated=['same','not-a-real-digest','not-a-real-digest'];
  assert.equal(equal(fabricated,[...fabricated]),true);
});
