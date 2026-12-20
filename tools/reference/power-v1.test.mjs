// Tests the reference oracle only, not production flight or W0 acceptance.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculatePowerReference } from './power-v1.mjs';

const fixture = JSON.parse(readFileSync(new URL('../../packages/test-fixtures/flight-power-v0.json', import.meta.url), 'utf8'));
const common = fixture.common;
const base = () => ({
  reactorAvailableW: common.reactorAvailableW, essentialW: common.essentialW,
  driveRatedW: common.driveRatedW, driveRatedThrustN: common.driveRatedThrustN,
  driveSupportedSpeedMps: common.driveSupportedSpeedMps, loadedMassKg: 100000,
  thrustHealthFactor: 1, driveHealthFactor: 1, idleFraction: 0.1,
  normalizedThrustDemand: 1, dtSeconds: 1 / common.tickRateHz,
  allocation: { engines: 0.8, defenses: 0.1, weapons: 0.1 },
});
const valid = (input) => {
  const result = calculatePowerReference(input);
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.value;
};
const invalid = (input, field, reason) => {
  const result = calculatePowerReference(input);
  assert.deepEqual(result, { ok: false, error: { code: 'INVALID_INPUT', field, reason } });
  assert.equal('value' in result, false);
};

test('all six independently specified steady-state fixture cases match', () => {
  for (const entry of fixture.cases) {
    const i = entry.input;
    const actual = valid({ ...base(), loadedMassKg: i.loadedMassKg, normalizedThrustDemand: i.normalizedThrustDemand,
      allocation: { engines: i.engineShare, defenses: i.defenseShare, weapons: i.weaponShare } });
    for (const [name, expected] of Object.entries(entry.expected)) {
      const mapped = { fullThrustAccelerationMps2: 'fullAccelerationMps2', engineDrawJPerTick: 'engineDrawJ' }[name] || name;
      assert.ok(Math.abs(actual[mapped] - expected) <= 1e-6, `${entry.id}: ${name}`);
    }
  }
});

test('essential demand at and above supply leaves no channel power', () => {
  for (const essentialW of [100, 150]) {
    const value = valid({ ...base(), reactorAvailableW: 100, essentialW });
    assert.equal(value.essentialSuppliedW, 100);
    assert.equal(value.essentialDeficitW, essentialW - 100);
    assert.equal(value.distributableW, 0);
    assert.equal(value.engineReservationW + value.defenseReservationW + value.weaponReservationW, 0);
  }
});

test('health factors affect independent outcomes and demand only affects draw', () => {
  const reference = valid(base());
  const force = valid({ ...base(), thrustHealthFactor: 0.5, driveHealthFactor: 0 });
  assert.equal(force.fullThrustN, reference.fullThrustN * 0.5);
  assert.equal(force.supportedSpeedMps, 0);
  const speed = valid({ ...base(), thrustHealthFactor: 0, driveHealthFactor: 0.25 });
  assert.equal(speed.fullThrustN, 0);
  assert.equal(speed.supportedSpeedMps, reference.supportedSpeedMps * 0.25);
  const idle = valid({ ...base(), normalizedThrustDemand: 0 });
  assert.equal(idle.fullThrustN, reference.fullThrustN);
  assert.equal(idle.engineDrawW, idle.engineAvailableW * 0.1);
  assert.equal(reference.engineDrawJ, reference.engineAvailableW * base().dtSeconds);
});

test('drive saturation and mass affect only their specified quantities', () => {
  const a = valid({ ...base(), reactorAvailableW: 50e6, allocation: { engines: 1, defenses: 0, weapons: 0 } });
  const b = valid({ ...base(), reactorAvailableW: 100e6, loadedMassKg: 200000, allocation: { engines: 1, defenses: 0, weapons: 0 } });
  assert.equal(a.engineAvailableW, b.engineAvailableW);
  assert.equal(a.fullThrustN, b.fullThrustN);
  assert.equal(a.engineDrawW, b.engineDrawW);
  assert.equal(a.supportedSpeedMps, b.supportedSpeedMps);
  assert.equal(b.fullAccelerationMps2, a.fullAccelerationMps2 / 2);
});

test('validation rejects missing, non-number, nonfinite and out-of-range inputs', () => {
  invalid(undefined, '$', 'required');
  invalid(null, '$', 'type');
  const missing = base(); delete missing.driveRatedW;
  invalid(missing, 'driveRatedW', 'required');
  invalid({ ...base(), loadedMassKg: '100' }, 'loadedMassKg', 'type');
  invalid({ ...base(), reactorAvailableW: Infinity }, 'reactorAvailableW', 'finite');
  invalid({ ...base(), essentialW: NaN }, 'essentialW', 'finite');
  for (const [field, value] of [['driveRatedW', 0], ['driveRatedW', -1], ['loadedMassKg', 0], ['dtSeconds', 0],
    ['dtSeconds', 1.01], ['thrustHealthFactor', -0.1], ['driveHealthFactor', 1.1], ['idleFraction', -1],
    ['normalizedThrustDemand', 1.1], ['reactorAvailableW', 1e15 + 1], ['driveSupportedSpeedMps', 1e9 + 1]]) {
    invalid({ ...base(), [field]: value }, field, 'range');
  }
  invalid({ ...base(), allocation: undefined }, 'allocation', 'required');
  invalid({ ...base(), allocation: [] }, 'allocation', 'type');
  invalid({ ...base(), allocation: { engines: -0.1, defenses: 0.5, weapons: 0.6 } }, 'allocation.engines', 'range');
  invalid({ ...base(), allocation: { engines: 1.1, defenses: 0, weapons: 0 } }, 'allocation.engines', 'range');
  invalid({ ...base(), allocation: { engines: NaN, defenses: 0, weapons: 1 } }, 'allocation.engines', 'finite');
  invalid({ ...base(), allocation: { engines: 0.2, defenses: 0.2 } }, 'allocation.weapons', 'required');
  invalid({ ...base(), allocation: { engines: 0.2, defenses: 0.2, weapons: 0.2 } }, 'allocation', 'allocation_sum');
});

test('share tolerance uses actual representable sum, and zero is canonicalized', () => {
  const inside = { engines: 0.5, defenses: 0.5, weapons: 0.999e-12 };
  const outside = { engines: 0.5, defenses: 0.5, weapons: 1.01e-12 };
  assert.ok(Math.abs(inside.engines + inside.defenses + inside.weapons - 1) <= 1e-12);
  assert.ok(Math.abs(outside.engines + outside.defenses + outside.weapons - 1) > 1e-12);
  valid({ ...base(), allocation: inside });
  invalid({ ...base(), allocation: outside }, 'allocation', 'allocation_sum');
  const frozen = Object.freeze({ ...base(), reactorAvailableW: -0, essentialW: -0, allocation: Object.freeze({ engines: -0, defenses: 1, weapons: 0 }) });
  const value = valid(frozen);
  for (const output of Object.values(value)) assert.equal(Object.is(output, -0), false);
  assert.equal(Object.is(frozen.reactorAvailableW, -0), true);
});

test('valid boundaries maintain nonnegative finite accounting and reservation inequalities', () => {
  for (const reactor of [0, 1, 1e15]) for (const engines of [0, 0.5, 1]) for (const demand of [0, 1]) {
    const input = { ...base(), reactorAvailableW: reactor, essentialW: reactor / 2, driveRatedW: Number.MIN_VALUE,
      driveRatedThrustN: 1e15, loadedMassKg: 1e-3, normalizedThrustDemand: demand,
      allocation: { engines, defenses: 1 - engines, weapons: 0 } };
    const value = valid(input);
    for (const number of Object.values(value)) assert.ok(Number.isFinite(number) && number >= 0);
    assert.ok(value.engineDrawW <= value.engineAvailableW && value.engineAvailableW <= value.engineReservationW);
    const sum = value.essentialSuppliedW + value.engineReservationW + value.defenseReservationW + value.weaponReservationW;
    assert.ok(sum <= reactor + Math.max(1e-6, reactor * 1e-12));
  }
});
