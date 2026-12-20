// Test-only numeric policy examples; not production power, physics, or a DB transaction.
import test from 'node:test';
import assert from 'node:assert/strict';

const shares = [0.4, 0.3, 0.3000000000005];
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

function rawBudgets(reactorW) {
  if (Math.abs(sum(shares) - 1) > 1e-12) throw Error('invalid allocation');
  const energy = reactorW / 30;
  return { energy, raw: shares.map((share) => energy * share) };
}

function deliverWithoutNormalization(energy, raw) {
  let remaining = energy;
  const actual = raw.map((reservation) => {
    const value = Math.min(reservation, remaining);
    remaining = Math.max(0, remaining - value);
    return value;
  });
  return { actual, remaining };
}

function tryDiscrete(state, cost) {
  // Simplified direct-then-cap preflight; channel & discharge limits already applied to inputs.
  const direct = Math.min(state.channel, state.reactor, cost);
  const capacitor = cost - direct;
  if (capacitor > state.capacitor) return { ...state, admitted: false, direct: 0, capDebit: 0 };
  return { channel: state.channel - direct, reactor: state.reactor - direct, capacitor: state.capacitor - capacitor, admitted: true, direct, capDebit: capacitor };
}

test('near-one shares oversubscribe raw reservations at three scales against rational oracle', () => {
  for (const watts of [1e6, 1e10, 1e15]) {
    const { energy, raw } = rawBudgets(watts);
    const observed = sum(raw) - energy;
    // Exact ideal-decimal excess is watts * 5 / (30 * 10^13); Number converts only for comparison.
    const ideal = Number(BigInt(watts) * 5n) / Number(30n * 10n ** 13n);
    assert.ok(observed > 0, `oversubscription at ${watts}`);
    assert.ok(Math.abs(observed - ideal) <= Math.max(1e-10, ideal * 0.001), `rational comparison at ${watts}`);
    const { actual, remaining } = deliverWithoutNormalization(energy, raw);
    assert.ok(sum(actual) <= energy + Math.max(1e-10, energy * Number.EPSILON));
    assert.ok(remaining >= 0);
    assert.deepEqual(raw, shares.map((share) => energy * share), 'candidate does not normalize raw shares');
  }
});

test('insufficient discrete action has no partial debit and a later eligible action can spend', () => {
  const original = { channel: 80, reactor: 70, capacitor: 20 };
  const rejected = tryDiscrete(original, 100);
  assert.equal(rejected.admitted, false); assert.equal(rejected.direct, 0); assert.equal(rejected.capDebit, 0);
  assert.deepEqual(original, { channel: 80, reactor: 70, capacitor: 20 });
  const next = tryDiscrete(original, 50);
  assert.equal(next.admitted, true); assert.equal(next.direct, 50); assert.equal(next.reactor, 20); assert.equal(next.capacitor, 20);
});

test('exact affordability uses direct before capacitor and never borrows tolerance', () => {
  const paid = tryDiscrete({ channel: 80, reactor: 70, capacitor: 30 }, 100);
  assert.equal(paid.admitted, true); assert.equal(paid.direct, 70); assert.equal(paid.capDebit, 30);
  assert.equal(paid.reactor, 0); assert.equal(paid.capacitor, 0);
  assert.equal(tryDiscrete({ channel: 100, reactor: 99.999999, capacitor: 0 }, 100).admitted, false);
});

test('candidate charge pool cannot include unallocated reactor residual', () => {
  const remainingReactor = 100, unusedChannelAllocations = 60, chargeLimit = 80, capacityRemaining = 90;
  const charge = Math.min(remainingReactor, unusedChannelAllocations, chargeLimit, capacityRemaining);
  assert.equal(charge, 60);
  const brokenCharge = Math.min(remainingReactor, chargeLimit, capacityRemaining);
  assert.ok(brokenCharge > unusedChannelAllocations, 'negative control exposes omitted channel-allocation cap');
});
