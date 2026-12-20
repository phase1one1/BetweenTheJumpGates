// Abstract committed identity replay; no stream/auth/DB implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
function shoot(state,id){
  if(state.committed.has(id))return 'duplicate';
  if(state.ammo===0)return 'dry';
  state.ammo--;state.committed.add(id);state.shots++;return 'committed';
}
test('lost response and reconnect do not replay a committed fire edge',()=>{
  const state={ammo:2,shots:0,committed:new Set()};
  assert.equal(shoot(state,'edge-a'),'committed');
  const recovered={ammo:state.ammo,shots:state.shots,committed:new Set(state.committed)};
  assert.equal(shoot(recovered,'edge-a'),'duplicate');
  assert.deepEqual([recovered.ammo,recovered.shots],[1,1]);
});
test('recovery which drops dedup evidence can duplicate a committed effect',()=>{
  const broken={ammo:1,shots:1,committed:new Set()};
  assert.equal(shoot(broken,'edge-a'),'committed');assert.deepEqual([broken.ammo,broken.shots],[0,2]);
});
test('distinct new fire decision is not deduplicated by ship identity alone',()=>{
  const state={ammo:2,shots:0,committed:new Set()};
  shoot(state,'edge-a');assert.equal(shoot(state,'edge-b'),'committed');assert.equal(state.shots,2);
});
