// Illustrative interleavings; neither a database nor an authorization implementation.
import test from 'node:test';
import assert from 'node:assert/strict';

function read(state) { return {revision:state.revision,licenses:new Set(state.licenses)}; }
function commit(state,snapshot) {
  if (state.revision !== snapshot.revision) return {ok:false,reason:'RETRY'};
  if (!snapshot.licenses.has('license.fixture.pilot')) return {ok:false,reason:'DENIED'};
  state.commits++; return {ok:true};
}
test('revocation between read and commit must invalidate an earlier positive result',()=>{
  const state={revision:1,licenses:new Set(['license.fixture.pilot']),commits:0};
  const snapshot=read(state); state.licenses.clear(); state.revision++;
  assert.deepEqual(commit(state,snapshot),{ok:false,reason:'RETRY'});
  assert.deepEqual(commit(state,read(state)),{ok:false,reason:'DENIED'});
  assert.equal(state.commits,0);
  assert.equal(snapshot.licenses.has('license.fixture.pilot'),true); // stale-read-only broken control
});
test('comparing an old snapshot with an old expected revision does not establish freshness',()=>{
  const current={revision:8,licenses:new Set(),commits:0};
  const old={revision:7,licenses:new Set(['license.fixture.pilot'])};
  assert.equal(old.revision === 7,true); // caller-supplied old expected value passes
  assert.deepEqual(commit(current,old),{ok:false,reason:'RETRY'});
});
test('one external denial does not distinguish unknown identity from unauthorized subject',()=>{
  const broken = (authorized,known) => !known ? 'UNKNOWN_LICENSE' : !authorized ? 'UNAUTHORIZED' : 'OK';
  const protect = (authorized,known) => broken(authorized,known) === 'OK' ? 'OK' : 'UNAVAILABLE';
  assert.notEqual(broken(false,false),broken(false,true)); // unauthorized caller learns registry status
  assert.equal(protect(false,false),protect(false,true));
});
