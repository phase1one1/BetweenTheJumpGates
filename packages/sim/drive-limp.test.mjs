import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot,tick} from './flight.mjs';
import {limpCause,HULL_LIMP_FRACTION} from './drive-limp.mjs';

// Owner 2026-12-03: a damaged drive or a hull under a quarter halves the speed limit, and the HUD says why.
const limitOf=mutate=>{
  const world=createWorld('epsilon');addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:false});mutate(pilot);tick(world,.05);return pilot;
};
test('a hull under a quarter or a damaged drive halves the speed limit; the two do not stack', () => {
  const healthy=limitOf(()=>{});
  const low=limitOf(p=>{p.hull=p.maxHull*(HULL_LIMP_FRACTION-.05);});
  const drive=limitOf(p=>{p.driveDamaged=true;});
  const both=limitOf(p=>{p.driveDamaged=true;p.hull=p.maxHull*.1;});
  const above=limitOf(p=>{p.hull=p.maxHull*(HULL_LIMP_FRACTION+.05);});
  assert.ok(Math.abs(low.speedLimit-healthy.speedLimit/2)<1e-6,'hull limp halves');
  assert.ok(Math.abs(drive.speedLimit-healthy.speedLimit/2)<1e-6,'drive limp halves');
  assert.ok(Math.abs(both.speedLimit-healthy.speedLimit/2)<1e-6,'no stacking');
  assert.equal(above.speedLimit,healthy.speedLimit);
  assert.equal(limpCause(low),'hull');assert.equal(limpCause(both),'drive');assert.equal(limpCause(above),null);
});
