// Bounded scheduling oracle only; not production admission, networking, auth or durable replay.
import test from 'node:test';
import assert from 'node:assert/strict';

const start = () => ({ tick: 100, nextOpen: 101, admitted: 0, ack: 0, queue: [], records: {}, fired: 0 });
const input = (sequence, estimatedTick, fingerprint = `p${sequence}`) => ({ sequence, estimatedTick, fingerprint, actionId: `a${sequence}` });

function admit(s, p) {
  const old = s.queue.find((entry) => entry.sequence === p.sequence) ?? s.records[p.sequence];
  if (old) return old.fingerprint === p.fingerprint ? old.status : 'conflict';
  if (!Number.isSafeInteger(p.sequence) || p.sequence !== s.admitted + 1) return 'sequence_error';
  if (!Number.isSafeInteger(p.estimatedTick) || p.estimatedTick < Math.max(0, s.tick - 6) || p.estimatedTick > s.tick + 2) return 'window_error';
  if (s.queue.length >= 2) return 'backpressure';
  const prior = s.queue.at(-1)?.assignedTick;
  const assignedTick = Math.max(s.nextOpen, p.estimatedTick, prior === undefined ? s.nextOpen : prior + 1);
  if (assignedTick > s.tick + 2) return 'backpressure';
  s.queue.push({ ...p, assignedTick, status: 'pending', cancelled: false });
  s.admitted = p.sequence;
  return 'pending';
}

function commitNextTick(s, { fail = false, rejectAction = false } = {}) {
  if (fail) return false; // no committed frontier or output changes
  s.tick += 1; s.nextOpen = s.tick + 1;
  if (s.queue[0]?.assignedTick === s.tick) {
    const entry = s.queue.shift();
    entry.status = entry.cancelled ? 'cancelled_by_safety' : rejectAction ? 'action_rejected' : 'committed';
    if (entry.status === 'committed') s.fired += 1;
    s.records[entry.sequence] = entry;
    s.ack = entry.sequence;
  }
  return true;
}

function focusCancel(s) {
  // Candidate rescheduling assumes no already sealed in-flight tick in this tiny model.
  s.queue.forEach((entry, index) => { entry.cancelled = true; entry.assignedTick = s.nextOpen + index; });
}

test('inclusive tick window and backpressure do not consume the next sequence', () => {
  const a = start(); assert.equal(admit(a, input(1, 94)), 'pending'); assert.equal(a.queue[0].assignedTick, 101);
  const b = start(); assert.equal(admit(b, input(1, 93)), 'window_error'); assert.equal(b.admitted, 0);
  const c = start(); assert.equal(admit(c, input(1, 102)), 'pending');
  assert.equal(admit(c, input(2, 100)), 'backpressure'); assert.equal(c.admitted, 1);
  commitNextTick(c); assert.equal(c.ack, 0);
  assert.equal(admit(c, input(2, 100)), 'pending'); assert.equal(c.queue[1].assignedTick, 103);
});

test('duplicate lookup precedes new-window validation and rejects changed fingerprint', () => {
  const s = start(), p = input(1, 94);
  assert.equal(admit(s, p), 'pending'); assert.equal(admit(s, p), 'pending');
  commitNextTick(s); for (let i = 0; i < 10; i++) commitNextTick(s);
  assert.equal(admit(s, p), 'committed');
  assert.equal(admit(s, input(1, 94, 'different')), 'conflict');
  assert.equal(s.fired, 1); assert.equal(s.ack, 1);
});

test('gap, queue full and invalid estimate never consume a sequence', () => {
  const s = start(); assert.equal(admit(s, input(2, 101)), 'sequence_error');
  assert.equal(admit(s, input(1, Number.NaN)), 'window_error'); assert.equal(s.admitted, 0);
  assert.equal(admit(s, input(1, 101)), 'pending'); assert.equal(admit(s, input(2, 102)), 'pending');
  assert.equal(admit(s, input(3, 101)), 'backpressure'); assert.equal(s.admitted, 2);
});

test('failed durable commit never advances ack; committed rejection is not a shot', () => {
  const s = start(); admit(s, input(1, 101));
  assert.equal(commitNextTick(s, { fail: true }), false); assert.equal(s.tick, 100); assert.equal(s.ack, 0);
  commitNextTick(s, { rejectAction: true }); assert.equal(s.ack, 1); assert.equal(s.fired, 0); assert.equal(s.records[1].status, 'action_rejected');
});

test('focus safety converts queued future input to an ordered committed tombstone', () => {
  const s = start(); admit(s, input(1, 102)); focusCancel(s);
  assert.equal(s.queue[0].assignedTick, 101); assert.equal(s.ack, 0);
  commitNextTick(s); assert.equal(s.ack, 1); assert.equal(s.fired, 0); assert.equal(s.records[1].status, 'cancelled_by_safety');
});
