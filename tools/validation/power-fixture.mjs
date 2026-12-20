// Verifies the draft design example's arithmetic; this is not game simulation.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const data = JSON.parse(await readFile(new URL('../../packages/test-fixtures/flight-power-v0.json', import.meta.url), 'utf8'));
const c = data.common;
for (const { id, input: i, expected: e } of data.cases) {
  const distributable = Math.max(0, c.reactorAvailableW - c.essentialW);
  const reservation = distributable * i.engineShare;
  const available = Math.min(reservation, c.driveRatedW);
  const q = available / c.driveRatedW;
  const force = c.driveRatedThrustN * q * c.thrustHealthFactor;
  const values = {
    distributableW: distributable, engineReservationW: reservation, engineAvailableW: available,
    q, fullThrustN: force, fullThrustAccelerationMps2: force / i.loadedMassKg,
    supportedSpeedMps: c.driveSupportedSpeedMps * Math.sqrt(q) * c.driveHealthFactor,
    engineDrawJPerTick: available * (c.idleFraction + (1 - c.idleFraction) * i.normalizedThrustDemand) / c.tickRateHz,
  };
  assert.ok(Math.abs(i.engineShare + i.defenseShare + i.weaponShare - 1) < 1e-12, `${id}: allocation sum`);
  for (const [key, actual] of Object.entries(values)) {
    assert.ok(Number.isFinite(e[key]) && Math.abs(actual - e[key]) <= data.absoluteTolerance, `${id}: ${key}`);
  }
}
console.log(`Draft steady-state fixture arithmetic: ${data.cases.length} cases verified; not simulation acceptance.`);
