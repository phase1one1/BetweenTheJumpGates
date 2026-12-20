// Comparison and binding interleavings only; not network admission or persistence.
import test from 'node:test';
import assert from 'node:assert/strict';
const same = (a,b) => a.length === b.length && a.every((x,i)=>x===b[i]);
const old = ['sim-1','sim-hash-1','content-hash-1'];
const next = ['sim-2','sim-hash-2','content-hash-2'];

test('equal obsolete client and cached server tuples are not current admission evidence',()=>{
  const cached = {generation:1,tuple:old}, active={generation:2,tuple:next};
  assert.equal(same(old,cached.tuple),true); // broken if trusted as current
  assert.equal(cached.generation === active.generation && same(old,active.tuple),false);
});
test('current equality is not proof of authentically running those artifacts',()=>{
  const asserted=[...next]; assert.equal(same(asserted,next),true);
  const authenticated=false, validBuild=false;
  assert.equal(authenticated && validBuild && same(asserted,next),false);
});
test('equal hashes but differing version labels fail the conservative candidate',()=>{
  const relabel=['sim-2b',next[1],next[2]];
  assert.equal(same(next,relabel),false);
  // Compatibility of distinct labels is a separate policy, not a mathematical consequence.
});
