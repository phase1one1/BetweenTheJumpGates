// Illustrative generation-fenced action model, not an auth/journal implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
const state=()=>({generation:2,ammo:1,events:new Map()});
function submit(s,{generation,id,payload}){
  if(generation!==s.generation)return {result:'stale'};
  const prev=s.events.get(id);
  if(prev)return prev.payload===payload?{result:'duplicate'}:{result:'conflict'};
  if(s.ammo===0)return {result:'dry'};
  s.ammo--;s.events.set(id,{payload});return {result:'shot'};
}
test('stale ownership generation cannot debit even if a round is available',()=>{
  const s=state();assert.equal(submit(s,{generation:1,id:'a',payload:'nose'}).result,'stale');
  assert.equal(s.ammo,1);assert.equal(s.events.size,0);
});
test('authorized same-generation retry is idempotent but changed payload conflicts',()=>{
  const s=state(),a={generation:2,id:'a',payload:'nose'};
  assert.equal(submit(s,a).result,'shot');assert.equal(submit(s,a).result,'duplicate');
  assert.equal(submit(s,{...a,payload:'other'}).result,'conflict');
  assert.equal(s.ammo,0);assert.equal(s.events.size,1);
});
test('two stale snapshots cannot establish current ownership generation',()=>{
  const actual=state(),cached={...actual,generation:1,events:new Map()};
  assert.equal(submit(cached,{generation:1,id:'a',payload:'nose'}).result,'shot');
  assert.equal(submit(actual,{generation:1,id:'a',payload:'nose'}).result,'stale');
  assert.equal(actual.ammo,1);
});
