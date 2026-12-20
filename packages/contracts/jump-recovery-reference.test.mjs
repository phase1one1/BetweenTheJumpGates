// Bounded test-only transfer reference model; not a server, database or network implementation.
import test from 'node:test';
import assert from 'node:assert/strict';

const initial = () => ({ phase: 'idle', authorized: true, owners: ['source'],
  chargeUnits: 20, committedChargeDebits: 0, cargoUnits: 7, escrowCredits: 20 });

function actions(state, bug) {
  const out = [];
  const add = (name, apply) => { const next = structuredClone(state); apply(next); out.push([name, next]); };
  if (state.phase === 'idle') add('request', (s) => { s.phase = 'requested'; });
  if (state.authorized) add('revoke_access', (s) => {
    s.authorized = false;
    if (s.phase === 'arrived') { s.phase = 'holding'; s.owners = ['holding']; }
  });
  if (state.phase === 'requested') add('commit', (s) => {
    if (!s.authorized) { s.phase = 'aborted'; return; }
    s.phase = 'transit'; s.owners = ['transit']; s.chargeUnits -= 5; s.committedChargeDebits += 1;
  });
  if (['transit', 'arrived', 'holding', 'returned'].includes(state.phase)) add('retry_same_commit', (s) => {
    if (bug === 'double_charge') { s.chargeUnits -= 5; s.committedChargeDebits += 1; }
  });
  if (state.phase === 'transit') add('arrive', (s) => {
    if (!s.authorized && bug !== 'unauthorized_arrival') { s.phase = 'holding'; s.owners = ['holding']; }
    else { s.phase = 'arrived'; s.owners = bug === 'duplicate_owner' ? ['source', 'destination'] : ['destination']; }
  });
  if (state.phase === 'holding') add('safe_return', (s) => { s.phase = 'returned'; s.owners = ['source']; });
  return out;
}

function violation(state) {
  if (state.owners.length !== 1) return 'more than one ship authority';
  if (!state.authorized && state.owners.includes('destination')) return 'unauthorized live arrival';
  if (state.committedChargeDebits > 1 || state.chargeUnits < 15) return 'jump charge duplicated';
  if (state.cargoUnits !== 7 || state.escrowCredits !== 20) return 'cargo or escrow lost';
  return null;
}

function explore(bug = null) {
  const queue = [[initial(), []]], seen = new Set();
  for (let i = 0; i < queue.length; i++) {
    const [state, trace] = queue[i];
    const key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key);
    const reason = violation(state);
    if (reason) return { reason, trace, states: seen.size };
    for (const [name, next] of actions(state, bug)) queue.push([next, [...trace, name]]);
  }
  return { reason: null, trace: [], states: seen.size };
}

test('bounded authorized transfer and denial preserve modeled invariants', () => {
  const result = explore();
  assert.equal(result.reason, null);
  assert.ok(result.states > 5);
});

test('rechecking access catches denied arrival after commitment', () => {
  const result = explore('unauthorized_arrival');
  assert.equal(result.reason, 'unauthorized live arrival');
  assert.deepEqual(result.trace, ['request', 'commit', 'revoke_access', 'arrive']);
});

test('a duplicate ownership transition cannot activate two ships', () => {
  const result = explore('duplicate_owner');
  assert.equal(result.reason, 'more than one ship authority');
  assert.deepEqual(result.trace, ['request', 'commit', 'arrive']);
});

test('retry of an already committed transfer cannot debit jump charge twice', () => {
  const result = explore('double_charge');
  assert.equal(result.reason, 'jump charge duplicated');
  assert.deepEqual(result.trace, ['request', 'commit', 'retry_same_commit']);
});
