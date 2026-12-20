// Finite single-room reference; ordered deliveries and identities are assumed authoritative.
import test from 'node:test';
import assert from 'node:assert/strict';
const initial=()=>({expected:[{id:'a',seq:1,payload:'debit-a'},{id:'c',seq:3,payload:'debit-c'}],applied:new Map(),cursor:0,projection:2});
function map(s,e,tick,order){
  const prior=s.applied.get(e.id);
  if(prior)return prior.seq===e.seq&&prior.payload===e.payload?{kind:'duplicate',tick:prior.tick,order:prior.order}:{kind:'conflict'};
  const expected=s.expected[s.cursor];
  if(!expected||expected.id!==e.id||expected.seq!==e.seq||expected.payload!==e.payload)return {kind:'not_next'};
  s.projection--;s.applied.set(e.id,{...e,tick,order});s.cursor++;return {kind:'mapped'};
}
test('same-target delivery order is enforced without waiting on other-room sequence gaps',()=>{
  const s=initial();assert.deepEqual(map(s,s.expected[1],11,0),{kind:'not_next'});
  assert.deepEqual(map(s,s.expected[0],11,0),{kind:'mapped'});
  assert.deepEqual(map(s,s.expected[1],11,1),{kind:'mapped'});assert.equal(s.projection,0);
});
test('duplicate preserves original mapping and does not change projection twice',()=>{
  const s=initial(),a=s.expected[0];map(s,a,11,0);
  assert.deepEqual(map(s,a,12,1),{kind:'duplicate',tick:11,order:0});assert.equal(s.projection,1);
  assert.deepEqual(map(s,{...a,payload:'different'},12,0),{kind:'conflict'});assert.equal(s.projection,1);
});
