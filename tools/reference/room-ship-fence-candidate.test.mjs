// Bounded serialization examples only; no real transaction or authority source.
import test from 'node:test';
import assert from 'node:assert/strict';
function accept(fences,tick){
  if(tick.executor!==fences.executor)return false;
  return tick.ships.every(ship=>fences.ships[ship.id]===ship.generation);
}
const current={executor:2,ships:{a:4,b:7}};
const tick={executor:2,ships:[{id:'a',generation:4},{id:'b',generation:7}]};
test('room executor and each relevant ship fence are independent conditions',()=>{
  assert.equal(accept(current,tick),true);
  assert.equal(accept(current,{...tick,executor:1}),false);
  assert.equal(accept(current,{...tick,ships:[{id:'a',generation:3},{id:'b',generation:7}]}),false);
});
test('distinct tick keys do not stop a stale executor from writing under its old generation',()=>{
  const oldKey={roomGeneration:1,tick:12},newKey={roomGeneration:2,tick:12};
  assert.notDeepEqual(oldKey,newKey);assert.equal(accept(current,{...tick,executor:oldKey.roomGeneration}),false);
});
test('partially filtering a coupled interaction creates a one-sided result',()=>{
  const coupled={executor:2,ships:[{id:'a',generation:3},{id:'b',generation:7}]};
  assert.equal(accept(current,coupled),false);
  const brokenEffects={attackerShotCommitted:false,victimDamageCommitted:true};
  assert.notEqual(brokenEffects.attackerShotCommitted,brokenEffects.victimDamageCommitted);
});
test('rejecting newly authored stale work does not erase previously committed events',()=>{
  const committed=[{id:'shot.earlier',ship:'a',generation:3}];
  assert.equal(accept(current,{...tick,ships:[{id:'a',generation:3}]}),false);
  assert.deepEqual(committed,[{id:'shot.earlier',ship:'a',generation:3}]);
});
