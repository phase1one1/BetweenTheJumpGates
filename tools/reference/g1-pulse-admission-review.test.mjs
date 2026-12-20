// Hypothetical one-shot atomicity examples; no production simulation or chosen ammo policy.
import test from 'node:test';
import assert from 'node:assert/strict';
function attempt({energy,rounds,admitted,commit}) {
  if(rounds===null)return {outcome:'unresolved',energy,rounds,shots:0};
  if(!admitted || energy<20000 || rounds<1)return {outcome:'rejected',energy,rounds,shots:0};
  const tentative={outcome:'committed',energy:energy-20000,rounds:rounds-1,shots:1};
  return commit?tentative:{outcome:'uncommitted',energy,rounds,shots:0};
}
test('1 J short rejects without spending energy, round or spawning shot',()=>{
  assert.deepEqual(attempt({energy:19999,rounds:1,admitted:true,commit:true}),{outcome:'rejected',energy:19999,rounds:1,shots:0});
});
test('zero rounds reject even with energy; unspecified ammo is not interpreted as free',()=>{
  assert.deepEqual(attempt({energy:20000,rounds:0,admitted:true,commit:true}),{outcome:'rejected',energy:20000,rounds:0,shots:0});
  assert.deepEqual(attempt({energy:20000,rounds:null,admitted:true,commit:true}),{outcome:'unresolved',energy:20000,rounds:null,shots:0});
});
test('enough resources are still not a shot if tick commit fails',()=>{
  assert.deepEqual(attempt({energy:20000,rounds:1,admitted:true,commit:false}),{outcome:'uncommitted',energy:20000,rounds:1,shots:0});
  assert.deepEqual(attempt({energy:20000,rounds:1,admitted:true,commit:true}),{outcome:'committed',energy:0,rounds:0,shots:1});
});
