import test from 'node:test';
import assert from 'node:assert/strict';
import {baseDriveId} from './hyperspace.mjs';

test('rolled drive grades share their base drive id for lock range', () => {
  assert.equal(baseDriveId('courierDrive_r1'), 'courierDrive');
  assert.equal(baseDriveId('houseDrive_r3'), 'houseDrive');
  assert.equal(baseDriveId('courierDrive_u'), 'courierDrive');
  assert.equal(baseDriveId('courierDrive'), 'courierDrive');
  assert.equal(baseDriveId('meridianFactoryDrive'), 'meridianFactoryDrive');
});
