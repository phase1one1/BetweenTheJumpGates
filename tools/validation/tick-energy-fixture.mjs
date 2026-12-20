// Checks conservation invariants in proposed vectors, not the future tick engine.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const data = JSON.parse(await readFile(new URL('../../packages/test-fixtures/tick-energy-v0.json', import.meta.url), 'utf8'));
const near = (a, b, label) => assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= data.absoluteToleranceJ, label);
for (const { id, input, expected: e } of data.cases) {
  near(e.reactorJ, data.common.reactorAvailableW / data.common.tickRateHz, `${id}: reactor energy`);
  near(e.reactorJ, e.essentialSuppliedJ + e.driveDirectJ + e.defenseDirectJ + e.actionDirectJ + e.chargedJ + e.unusedReactorJ, `${id}: reactor conservation`);
  near(e.endCapJ, input.startCapJ + e.chargedJ - e.dischargedJ, `${id}: capacitor conservation`);
  near(e.actionDirectJ, e.actions.reduce((sum, action) => sum + action.directJ, 0), `${id}: action direct sum`);
  near(e.dischargedJ, e.actions.reduce((sum, action) => sum + action.capacitorJ, 0), `${id}: action capacitor sum`);
  assert.ok(!(e.chargedJ > 0 && e.dischargedJ > 0), `${id}: charge/discharge exclusion`);
  assert.ok(e.endCapJ >= 0 && e.endCapJ <= data.common.capacitorCapacityJ, `${id}: capacitor bounds`);
  for (const action of e.actions) if (action.outcome !== 'admitted') near(action.directJ + action.capacitorJ, 0, `${id}: rejected action debit`);
  if (e.actions.some(action => action.id === 'jump' && action.outcome === 'admitted')) {
    for (const action of e.actions.filter(action => action.id !== 'jump')) {
      assert.equal(action.outcome, 'excluded_by_jump', `${id}: jump exclusion`);
    }
  }
}
console.log(`Draft tick-energy conservation: ${data.cases.length} vectors verified; arbitration remains unapproved.`);
