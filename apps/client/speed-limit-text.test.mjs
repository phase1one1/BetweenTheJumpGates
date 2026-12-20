import test from 'node:test';
import assert from 'node:assert/strict';
import {speedLimitText} from './flight-vector.mjs';

// Owner 2026-12-03: a limping ship's speed line says why its limit is halved.
test('the speed line names the cause', () => {
  assert.equal(speedLimitText({speedLimit:300,hull:100,maxHull:100}),'Limit 300 m/s');
  assert.match(speedLimitText({speedLimit:150,hull:100,maxHull:100,driveDamaged:true}),/drive damaged/);
  assert.match(speedLimitText({speedLimit:150,hull:20,maxHull:100}),/hull critical/);
});
