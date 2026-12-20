// No engaged NPC drops a pilot that is still inside its longest weapon range (owner feedback 2026-11-28: Earth rail guns stopped early).
import test from 'node:test';
import assert from 'node:assert/strict';
import {combatPursuitRange,trafficWeapon} from './flight-traffic.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {chaseRange,sensorRange} from './npc-engagement.mjs';

test('for every armed fleet hull the pursuit range covers the longest weapon and twice the sensor range',()=>{
  let checked=0;
  for(const [hullId,fit] of Object.entries(fleetFits)){
    if(!fit.weapon)continue;
    const craft={id:'t',hullId,kind:'escort',hull:100,maxHull:100},weapon=trafficWeapon(craft);
    if(!weapon)continue;
    const rack=fit.secondaryRack&&fleetWeapons[fit.secondaryRack.weapon],longest=Math.max(weapon.range,rack?.range??0),range=combatPursuitRange(craft,weapon);
    assert.ok(range>=longest,hullId+' pursuit '+range+' < weapon '+longest);
    assert.ok(range>=chaseRange(weapon.range),hullId+' pursuit below 2x sensor '+sensorRange(weapon.range));
    checked++;
  }
  assert.ok(checked>5);
});
