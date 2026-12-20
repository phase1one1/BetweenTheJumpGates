// Counterexamples to interpreting arithmetic candidate as a full admission system.
import test from 'node:test';
import assert from 'node:assert/strict';
const M=Number.MAX_SAFE_INTEGER;
const candidateTick=({T,nextOpen,estimate,previous})=>Math.max(nextOpen,estimate,previous===null?0:previous+1)<=T+2;
test('upper horizon alone accepts an estimate far outside the proposed lower bound',()=>{
  assert.equal(candidateTick({T:100,nextOpen:101,estimate:0,previous:null}),true);
  assert.equal(0>=Math.max(0,100-6),false); // separate admission-window check rejects it
});
test('arithmetic alone cannot establish queue capacity',()=>{
  const arithmetic=candidateTick({T:100,nextOpen:101,estimate:101,previous:null});
  const queued=2,capacity=2;
  assert.equal(arithmetic,true);assert.equal(queued<capacity,false);
});
test('a retained duplicate must be identified before requiring a new sequence number',()=>{
  const lastAdmitted=M,retained={sequence:M,fingerprint:'same',result:'committed'};
  const retry={sequence:M,fingerprint:'same'};
  assert.equal(retry.sequence===retained.sequence&&retry.fingerprint===retained.fingerprint,true);
  assert.equal(lastAdmitted<M,false); // new admission blocked, existing disposition still retrievable after auth
});
test('safe arithmetic at last ticks does not prove there is room to drain a safety queue',()=>{
  const T=M-2,pending=[M-1,M];
  assert.equal(pending.every(Number.isSafeInteger),true);
  const requiredAfterSealed=M+1;
  assert.equal(Number.isSafeInteger(requiredAfterSealed),false);
  assert.equal(T+2,M);
});
test('an incorrectly omitted prior assignment can reorder otherwise valid arithmetic',()=>{
  const T=100,nextOpen=101,estimate=101,actualPrevious=102;
  const missingPrior=Math.max(nextOpen,estimate,0);
  const realPrior=Math.max(nextOpen,estimate,actualPrevious+1);
  assert.equal(missingPrior,101);assert.equal(realPrior,103);assert.ok(realPrior>T+2);
});
