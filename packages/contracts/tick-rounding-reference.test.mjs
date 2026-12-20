// Test-only numerical ledger example; not production power arbitration or physics.
import test from 'node:test';
import assert from 'node:assert/strict';

const tolerance = 1e-12;
const reactorJ = 1e15 / 30;
const justOver = [0.4, 0.3, 0.3000000000005];
const justUnder = [0.4, 0.3, 0.2999999999995];

function reviewBudgets(shares) {
  if (shares.length !== 3 || shares.some((x) => !Number.isFinite(x) || x < 0 || x > 1)) throw Error('invalid share');
  if (Math.abs(shares.reduce((a, b) => a + b, 0) - 1) > tolerance) throw Error('allocation sum');
  return shares.map((share) => reactorJ * share);
}

function candidateCappedDraws(budgets) {
  // Candidate consumer ordering is only a test assumption, not an accepted tick policy.
  let remaining = reactorJ;
  const delivered = budgets.map((budget) => {
    const amount = Math.min(budget, remaining);
    remaining = Math.max(0, remaining - amount);
    return amount;
  });
  return { delivered, remaining };
}

test('valid near-one share sum can produce materially overcommitted raw budgets', () => {
  assert.ok(Math.abs(justOver.reduce((a, b) => a + b, 0) - 1) < tolerance);
  const raw = reviewBudgets(justOver);
  const overspend = raw.reduce((a, b) => a + b, 0) - reactorJ;
  assert.ok(overspend > 1, `uncapped spending would create ${overspend} J`);
});

test('candidate global delivery cap keeps raw reservations while bounding actual draws', () => {
  const raw = reviewBudgets(justOver);
  const { delivered, remaining } = candidateCappedDraws(raw);
  assert.deepEqual(raw, justOver.map((share) => reactorJ * share), 'raw reservations were not normalized');
  assert.equal(delivered[0], raw[0]); assert.equal(delivered[1], raw[1]);
  assert.ok(delivered[2] < raw[2], 'last eligible demand receives the bounded remainder');
  assert.ok(delivered.reduce((a, b) => a + b, 0) <= reactorJ + 0.01);
  assert.ok(remaining >= 0);
});

test('a near-one sum below one leaves unused reactor energy rather than over-drawing', () => {
  const raw = reviewBudgets(justUnder);
  const { delivered, remaining } = candidateCappedDraws(raw);
  assert.deepEqual(delivered, raw);
  assert.ok(remaining > 1);
  assert.ok(Math.abs(delivered.reduce((a, b) => a + b, 0) + remaining - reactorJ) <= 0.01);
});

test('negative control detects uncapped aggregate demand; invalid sums fail validation', () => {
  const raw = reviewBudgets(justOver);
  const unsafeDelivered = raw.reduce((a, b) => a + b, 0); // intentionally broken implementation
  assert.ok(unsafeDelivered > reactorJ + 0.01, 'negative control must violate the energy ceiling');
  assert.throws(() => reviewBudgets([0.4, 0.3, 0.300000000002]), /allocation sum/);
  assert.throws(() => reviewBudgets([0.4, Number.NaN, 0.6]), /invalid share/);
});
