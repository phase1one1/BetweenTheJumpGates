// Small test-only accounting model; not production tick simulation or journal logic.
import test from 'node:test';
import assert from 'node:assert/strict';

function attempt(state, cost, allowed = true) {
  // Direct and cap limits already refer to the current tick's remaining budgets.
  if (!allowed) return { ...state, admitted: false, direct: 0, capDebit: 0 };
  const direct = Math.min(state.reactor, state.channel, cost);
  const capDebit = cost - direct;
  if (capDebit > Math.min(state.stored, state.dischargeRemaining)) return { ...state, admitted: false, direct: 0, capDebit: 0 };
  return { reactor: state.reactor - direct, channel: state.channel - direct, stored: state.stored - capDebit,
    dischargeRemaining: state.dischargeRemaining - capDebit, admitted: true, direct, capDebit };
}

test('capacitor storage cannot exceed remaining per-tick discharge allowance', () => {
  const start = { reactor: 70, channel: 80, stored: 50, dischargeRemaining: 20 };
  const fail = attempt(start, 100);
  assert.equal(fail.admitted, false); assert.equal(fail.direct, 0); assert.equal(fail.capDebit, 0);
  assert.deepEqual(start, { reactor: 70, channel: 80, stored: 50, dischargeRemaining: 20 });
  const succeed = attempt(start, 90);
  assert.equal(succeed.admitted, true); assert.equal(succeed.direct, 70); assert.equal(succeed.capDebit, 20);
  assert.equal(succeed.reactor, 0); assert.equal(succeed.stored, 30); assert.equal(succeed.dischargeRemaining, 0);
});

test('multiple actions cannot reuse discharge allowance or partially debit a rejected shot', () => {
  const first = attempt({ reactor: 100, channel: 100, stored: 50, dischargeRemaining: 30 }, 120);
  assert.equal(first.admitted, true); assert.equal(first.direct, 100); assert.equal(first.capDebit, 20);
  const before = { reactor: first.reactor, channel: first.channel, stored: first.stored, dischargeRemaining: first.dischargeRemaining };
  const second = attempt(before, 20);
  assert.equal(second.admitted, false); assert.equal(second.direct + second.capDebit, 0);
  assert.deepEqual(before, { reactor: 0, channel: 0, stored: 30, dischargeRemaining: 10 });
  const third = attempt(before, 10);
  assert.equal(third.admitted, true); assert.equal(third.capDebit, 10); assert.equal(third.dischargeRemaining, 0);
});

test('below-one channel pool cannot charge an unallocated reactor residual', () => {
  const reactor = 1e9, shares = [0.4, 0.3, 0.2999999999995];
  const allocations = shares.map((share) => reactor * share);
  const pooled = allocations.reduce((a, b) => a + b, 0);
  const charge = Math.min(reactor, pooled, 1e9, 1e9);
  assert.ok(reactor - pooled > 0.0004 && reactor - pooled < 0.0006);
  assert.equal(charge, pooled);
  const brokenCharge = Math.min(reactor, 1e9, 1e9);
  assert.ok(brokenCharge > charge, 'negative control omits the channel allocation cap');
});

test('unused engine reservation above drive rating can remain in proposed charge pool', () => {
  const allocations = [80, 10, 10], actualDraws = [20, 5, 5], driveCap = 50;
  assert.ok(actualDraws[0] <= driveCap);
  const pooled = allocations.reduce((sum, allocation, i) => sum + allocation - actualDraws[i], 0);
  assert.equal(pooled, 70);
  const brokenPool = (driveCap - actualDraws[0]) + (10 - 5) + (10 - 5);
  assert.equal(brokenPool, 40);
  assert.notEqual(brokenPool, pooled);
});

test('non-energy rejection consumes no supply and numerical tolerance cannot buy a shot', () => {
  const start = { reactor: 100, channel: 100, stored: 50, dischargeRemaining: 50 };
  const noAmmo = attempt(start, 100, false);
  assert.equal(noAmmo.admitted, false); assert.equal(noAmmo.direct + noAmmo.capDebit, 0);
  assert.equal(attempt({ reactor: 99.999999, channel: 100, stored: 0, dischargeRemaining: 0 }, 100).admitted, false);
});
