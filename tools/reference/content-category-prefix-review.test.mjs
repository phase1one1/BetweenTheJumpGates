// Hypothetical category policies; neither is an approved taxonomy.
import test from 'node:test';
import assert from 'node:assert/strict';
import {isContentId} from '../../packages/contracts/content-id.mjs';
import {createReferenceRegistry} from '../../packages/content-schema/reference-registry.mjs';
test('spec-style IDs and other syntactically valid names do not encode category authority',()=>{
  for(const id of ['ship.earth.starfury','outfit.earth.pulse_cannon','weapon.pulse.cannon_a','license.civilian_pilot','other.fixture'])assert.equal(isContentId(id),true,id);
  const registry=createReferenceRegistry([{id:'weapon.fixture',category:'asset'}],new Set(['asset','weapon']));
  assert.deepEqual(registry.resolve('weapon.fixture','weapon'),{ok:false,code:'WRONG_CATEGORY'});
  assert.deepEqual(registry.resolve('weapon.fixture','asset'),{ok:true,id:'weapon.fixture'});
});
test('a candidate prefix policy must compare a complete segment, not a string prefix',()=>{
  const deceptive='asset_archive.fixture';assert.equal(isContentId(deceptive),true);
  assert.equal(deceptive.startsWith('asset'),true); // broken prefix-only control
  assert.notEqual(deceptive.split('.')[0],'asset');
});
test('even a plausible prefix cannot resolve an absent or wrongly typed target',()=>{
  const registry=createReferenceRegistry([{id:'ammo.fixture.round',category:'asset'}],new Set(['ammo','asset']));
  assert.deepEqual(registry.resolve('ammo.fixture.round','ammo'),{ok:false,code:'WRONG_CATEGORY'});
  assert.deepEqual(registry.resolve('ammo.fixture.missing','ammo'),{ok:false,code:'MISSING_REFERENCE'});
});
