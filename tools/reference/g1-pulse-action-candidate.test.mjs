// Test-only model of proposed no-ammo pulse; no scheduler, DB, or game code.
import test from 'node:test';
import assert from 'node:assert/strict';
const state=()=>({next:0,events:new Map(),spent:0});
function tick(s,{tick,held=true,eligible=true,energy=20000,commit=true}) {
  const key=`shipgen-1/mount-nose-a/${tick}`;
  if(s.events.has(key))return {kind:'duplicate'};
  if(!held||!eligible||tick<s.next||energy<20000)return {kind:'no_shot'};
  if(!commit)return {kind:'uncommitted'};
  s.events.set(key,{tick});s.next=tick+15;s.spent+=20000;
  return {kind:'shot'};
}
test('admitted held shot cannot repeat before t+15 and retries do not spend twice',()=>{
  const s=state();assert.equal(tick(s,{tick:100}).kind,'shot');
  assert.equal(tick(s,{tick:100}).kind,'duplicate');assert.equal(tick(s,{tick:114}).kind,'no_shot');
  assert.equal(tick(s,{tick:115}).kind,'shot');assert.equal(s.spent,40000);assert.equal(s.events.size,2);
});
test('insufficient energy, released controls and invalid state cause no debit or cooldown',()=>{
  const s=state();
  for(const input of [{tick:1,energy:19999},{tick:1,held:false},{tick:1,eligible:false}])assert.equal(tick(s,input).kind,'no_shot');
  assert.equal(s.spent,0);assert.equal(s.next,0);assert.equal(s.events.size,0);
});
test('uncommitted shot leaves no final event, charge or cooldown',()=>{
  const s=state();assert.equal(tick(s,{tick:100,commit:false}).kind,'uncommitted');
  assert.equal(s.spent,0);assert.equal(s.next,0);assert.equal(s.events.size,0);
  assert.equal(tick(s,{tick:100}).kind,'shot');assert.equal(s.spent,20000);
});
