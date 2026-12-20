// Illustrative immediate-revocation policy only; not an accepted rollout rule.
// Interleaving model only; no auth, synchronization primitive or network is implemented.
import test from 'node:test';
import assert from 'node:assert/strict';
const offer={protocol:1,build:'build-a',tuple:['v1','sim-a','content-a']};
const current=()=>({bindingEpoch:1,buildEpoch:1,tuple:[...offer.tuple],builds:new Set(['build-a'])});
const snapshot=state=>({bindingEpoch:state.bindingEpoch,buildEpoch:state.buildEpoch,tuple:[...state.tuple],builds:new Set(state.builds)});
const matches=(client,view)=>client.protocol===1 && view.builds.has(client.build) && client.tuple.every((v,i)=>v===view.tuple[i]);
const gate=(client,captured,state)=>captured.bindingEpoch===state.bindingEpoch && captured.buildEpoch===state.buildEpoch && matches(client,state);

test('stale binding still matches old values but must not permit current input',()=>{
  const state=current(), prior=snapshot(state);assert.equal(matches(offer,prior),true);
  state.bindingEpoch++;state.tuple[2]='content-b';
  assert.equal(matches(offer,prior),true);assert.equal(gate(offer,prior,state),false);
});
test('revoked build remains in prior allowlist but must not permit current input',()=>{
  const state=current(),prior=snapshot(state);state.buildEpoch++;state.builds.delete('build-a');
  assert.equal(matches(offer,prior),true);assert.equal(gate(offer,prior,state),false);
});
test('version comparison cannot prove freshness when caller has equally stale state',()=>{
  const state=current(),prior=snapshot(state),oldServerView=snapshot(state);
  state.buildEpoch++;state.builds.clear();
  assert.equal(gate(offer,prior,oldServerView),true);
  assert.equal(gate(offer,prior,state),false);
});
