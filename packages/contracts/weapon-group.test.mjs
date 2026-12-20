import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weaponGroupToIndex,indexToWeaponGroup} from './weapon-group.mjs';

test('maps all groups and null in both directions',()=>{
  assert.equal(weaponGroupToIndex(null),null);
  assert.equal(indexToWeaponGroup(null),null);
  for(let group=1;group<=4;group++) {
    assert.equal(weaponGroupToIndex(group),group-1);
    assert.equal(indexToWeaponGroup(group-1),group);
  }
});
test('rejects invalid values without coercion or implicit defaults',()=>{
  for(const bad of [undefined,'1',true,NaN,Infinity,-1,0,5,1.5]) assert.throws(()=>weaponGroupToIndex(bad),RangeError);
  for(const bad of [undefined,'0',false,NaN,Infinity,-1,4,0.5]) assert.throws(()=>indexToWeaponGroup(bad),RangeError);
});
