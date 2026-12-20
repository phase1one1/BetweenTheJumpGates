// Test-only finite candidate model; not production protocol, auth, safety controller or database.
import test from 'node:test';
import assert from 'node:assert/strict';

const initial = () => ({ context: 'active', revision: 0, focusUsed: false, resumeUsed: false,
  admitted: 0, committed: 0, ack: 0, queued: null, sealed: null,
  suppressed: [], fired: [], cancelled: [], admittedWhileInhibited: false, sealedMutated: false });

function admitFire(s, bug = null) {
  if (s.queued || s.admitted >= 2 || (s.context !== 'active' && bug !== 'allow_inhibited')) return false;
  if (s.context !== 'active') s.admittedWhileInhibited = true;
  s.admitted += 1;
  s.queued = { sequence: s.admitted, actionId: `fire-${s.admitted}`, cancelled: false };
  return true;
}

function focusLoss(s, bug = null) {
  if (s.focusUsed) return false;
  s.focusUsed = true; s.context = 'inhibited'; s.revision += 1;
  if (s.queued) { s.queued.cancelled = true; s.suppressed.push(s.queued.actionId); }
  // Deliberate broken variant: a sealed tick must be immutable to a later safety event.
  if (bug === 'mutate_sealed' && s.sealed) { s.sealed.cancelled = true; s.sealedMutated = true; }
  return true;
}

function sealTick(s) {
  if (!s.queued || s.sealed) return false;
  s.sealed = s.queued; s.queued = null; return true;
}

function commitTick(s, fail = false) {
  if (!s.sealed || fail) return false; // failure does not publish ack or final outcome
  const entry = s.sealed; s.sealed = null;
  s.committed = entry.sequence; s.ack = entry.sequence;
  if (entry.cancelled) s.cancelled.push(entry.actionId); else s.fired.push(entry.actionId);
  return true;
}

function resume(s) {
  if (s.context !== 'inhibited' || s.resumeUsed) return false;
  s.resumeUsed = true; s.context = 'active'; s.revision += 1; return true;
}

function violation(s) {
  if (s.ack !== s.committed) return 'ack before durable commit';
  if (s.admittedWhileInhibited) return 'unsafe input admitted while inhibited';
  if (s.sealedMutated) return 'sealed tick modified by later safety event';
  if (s.fired.some((id) => s.suppressed.includes(id))) return 'cancelled action fired';
  if (s.admitted - s.committed !== Number(Boolean(s.queued)) + Number(Boolean(s.sealed))) return 'sequence gap';
  return null;
}

function explore(bug = null) {
  const queue = [[initial(), []]], seen = new Set();
  for (let i = 0; i < queue.length; i++) {
    const [state, trace] = queue[i], key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key);
    const reason = violation(state);
    if (reason) return { reason, trace, states: seen.size };
    for (const [name, fn] of [['admit_fire', (s) => admitFire(s, bug)], ['focus_loss', (s) => focusLoss(s, bug)], ['seal_tick', sealTick], ['commit_tick', commitTick], ['resume', resume]]) {
      const next = structuredClone(state); if (fn(next)) queue.push([next, [...trace, name]]);
    }
  }
  return { reason: null, trace: [], states: seen.size };
}

test('bounded candidate preserves focus inhibit and sealed outcome invariants', () => {
  const result = explore(); assert.equal(result.reason, null); assert.ok(result.states > 5);
});

test('broken input admission during focus inhibit is detected', () => {
  const result = explore('allow_inhibited'); assert.equal(result.reason, 'unsafe input admitted while inhibited');
  assert.deepEqual(result.trace, ['focus_loss', 'admit_fire']);
});

test('broken cancellation of an already sealed tick is detected', () => {
  const result = explore('mutate_sealed'); assert.equal(result.reason, 'sealed tick modified by later safety event');
  assert.deepEqual(result.trace, ['admit_fire', 'seal_tick', 'focus_loss']);
});

test('cancellation wins before sealing, then commits a no-fire tombstone', () => {
  const s = initial(); admitFire(s); focusLoss(s); sealTick(s); commitTick(s);
  assert.equal(s.ack, 1); assert.deepEqual(s.fired, []); assert.deepEqual(s.cancelled, ['fire-1']);
});

test('sealing wins before cancellation; failed commit cannot advance ack', () => {
  const s = initial(); admitFire(s); sealTick(s); focusLoss(s);
  assert.equal(commitTick(s, true), false); assert.equal(s.ack, 0); assert.deepEqual(s.fired, []);
  commitTick(s); assert.equal(s.ack, 1); assert.deepEqual(s.fired, ['fire-1']);
  assert.equal(admitFire(s), false, 'inhibited state persists until explicit resume');
  assert.equal(resume(s), true); assert.equal(admitFire(s), true);
});
