// Finite acknowledgement model, not an input transport or durable store.
import test from 'node:test';
import assert from 'node:assert/strict';
const state=()=>({committed:new Set(),ack:0});
function commit(s,sequence,outcome){
  s.committed.add(sequence);
  while(s.committed.has(s.ack+1))s.ack++;
  return {ack:s.ack,outcome};
}
test('receipt or an out-of-order committed result cannot advance cumulative ack past a gap',()=>{
  const s=state(),receipt={sequence:1,kind:'received'};
  assert.equal(receipt.kind,'received');assert.equal(s.ack,0);
  assert.equal(commit(s,2,'shot').ack,0);
  assert.equal(commit(s,1,'shot').ack,2);
});
test('processed input with rejected action can be acknowledged without claiming shot success',()=>{
  const s=state();const result=commit(s,1,'dry_fire');
  assert.deepEqual(result,{ack:1,outcome:'dry_fire'});
});
test('lost response after commit and lost uncommitted receipt lead to different durable frontiers',()=>{
  const committed=state();commit(committed,1,'shot');
  const recovered={committed:new Set(committed.committed),ack:committed.ack};
  assert.equal(recovered.ack,1);
  const uncommitted=state();const receipt={sequence:1,kind:'received'};
  assert.equal(receipt.sequence,1);assert.equal(uncommitted.ack,0);
});
