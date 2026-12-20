// Identity-only review helper counterexamples; not a content compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewReferences} from '../validation/g1-fixture-review.mjs';

test('recognized ammo IDs reject missing-type, malformed and non-string values',()=>{
  for(const bad of [null,undefined,1,0,false,{},[],'ammo','AMMO.test.round','ammo.test.round\n']) {
    assert.throws(()=>reviewReferences([{id:'weapon.fixture.gun',ammo:{ammoId:bad}}]),/Invalid reference ammoId/);
  }
});
test('matching IDs alone hide target type confusion and invalid ammo metadata',()=>{
  const weapon={id:'weapon.fixture.gun',ammo:{ammoId:'ammo.fixture.round',roundsPerShot:1}};
  const wrong={id:'ammo.fixture.round',kind:'visual_asset'};
  assert.deepEqual(reviewReferences([weapon,wrong]),[]); // no category/schema check
});
test('unrecognized ammo-reference spelling is not part of reported closure',()=>{
  const weapon={id:'weapon.fixture.gun',ammunitionId:'ammo.fixture.missing'};
  assert.deepEqual(reviewReferences([weapon]),[]); // schema must reject/handle field separately
});
