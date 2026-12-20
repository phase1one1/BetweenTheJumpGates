// Bounded test-only sequencing model. Not production transport, journaling, authentication or gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';

const initial = () => ({ stream: 1, admitted: 0, committed: 0, ack: 0, oldAck: null,
  queue: [], held: false, focusLost: false, retryAttempted: false, fired: [], suppressed: [], retired: [] });

function actions(state, bug) {
  const out = [];
  const add = (name, mutate) => { const next = structuredClone(state); mutate(next); out.push([name, next]); };
  if (state.stream === 1 && state.admitted === 0 && !state.focusLost) add('queue_fire', (s) => {
    s.admitted = 1; s.held = true; s.queue.push({ sequence: 1, actionId: 'fire-1', cancelled: false });
    if (bug === 'eager_ack') s.ack = 1;
  });
  if (state.stream === 1 && !state.focusLost) add('focus_loss', (s) => {
    s.focusLost = true; s.held = false;
    for (const entry of s.queue) {
      if (!s.suppressed.includes(entry.actionId)) s.suppressed.push(entry.actionId);
      if (bug !== 'no_tombstone') entry.cancelled = true;
    }
  });
  if (state.queue.length > 0) add('commit_tick', (s) => {
    const entry = s.queue.shift();
    s.committed = entry.sequence; s.ack = entry.sequence;
    if (!entry.cancelled) s.fired.push(entry.actionId);
    else if (!s.retired.includes(entry.actionId)) s.retired.push(entry.actionId);
  });
  if (state.stream === 1) add('disconnect_and_fence', (s) => {
    s.oldAck = s.ack;
    for (const entry of s.queue) {
      if (!s.suppressed.includes(entry.actionId)) s.suppressed.push(entry.actionId);
      if (!s.retired.includes(entry.actionId)) s.retired.push(entry.actionId);
    }
    s.queue = []; s.held = false; s.stream = 2; s.admitted = 0; s.committed = 0; s.ack = 0;
  });
  if (state.stream === 2 && !state.retryAttempted && (state.fired.includes('fire-1') || state.retired.includes('fire-1'))) add('retry_same_action', (s) => {
    s.retryAttempted = true;
    const wasCommitted = s.fired.includes('fire-1');
    if ((wasCommitted && bug === 'reuse_committed') || (!wasCommitted && bug === 'reuse_discarded')) {
      s.admitted = 1; s.queue.push({ sequence: 1, actionId: 'fire-1', cancelled: false });
    }
  });
  return out;
}

function violation(s) {
  if (s.ack !== s.committed) return 'ack before commit';
  if (s.admitted - s.committed !== s.queue.length) return 'sequence hole';
  if (new Set(s.fired).size !== s.fired.length) return 'duplicate committed action';
  if (s.fired.some((id) => s.suppressed.includes(id))) return 'cancelled action fired';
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
    for (const [name, next] of actions(state, bug)) queue.push([next, [...trace, name]]);
  }
  return { reason: null, trace: [], states: seen.size };
}

test('bounded focus cancellation and reconnect model preserves committed action identity', () => {
  const result = explore(); assert.equal(result.reason, null); assert.ok(result.states > 5);
});

test('acknowledging an uncommitted queued input is detected', () => {
  const result = explore('eager_ack'); assert.equal(result.reason, 'ack before commit');
  assert.deepEqual(result.trace, ['queue_fire']);
});

test('focus loss must cancel queued unsafe actions before commit', () => {
  const result = explore('no_tombstone'); assert.equal(result.reason, 'cancelled action fired');
  assert.deepEqual(result.trace, ['queue_fire', 'focus_loss', 'commit_tick']);
});

test('reconnect cannot reapply a committed action ID', () => {
  const result = explore('reuse_committed'); assert.equal(result.reason, 'duplicate committed action');
  assert.deepEqual(result.trace, ['queue_fire', 'commit_tick', 'disconnect_and_fence', 'retry_same_action', 'commit_tick']);
});

test('discarded old-stream action must not be automatically replayed on reconnect', () => {
  const result = explore('reuse_discarded'); assert.equal(result.reason, 'cancelled action fired');
  assert.deepEqual(result.trace, ['queue_fire', 'disconnect_and_fence', 'retry_same_action', 'commit_tick']);
});
