// Test kit (owner 2026-11-29): the point-defense turrets now miss, lock slowly (laser) and the minigun keeps a missile reserve.
// Older engine tests check tracking order, saturation, energy and ammunition bookkeeping, not those odds, so they pin every
// point-defense weapon (base, Rare and Unique variants) to the previous behaviour: certain hits, the old lock time and the old
// cycle times. The new stats are tested in point-defense-differences.test.mjs.
// Call it at the top of a test file; each test file runs in its own process, so nothing leaks into other files.
import {weapons} from './flight-content.mjs';

export function pinReferencePointDefense({keepReserve=true,keepShipCooldown=false}={}){
  for(const weapon of Object.values(weapons)){
    if(!weapon.pointDefense)continue;
    Object.assign(weapon,{interceptChance:1,acquireSeconds:.12});
    if(weapon.ammo){weapon.interceptCooldown=.24;if(!keepShipCooldown)weapon.shipCooldown=weapon.cooldown;}
    else weapon.interceptCooldown=weapon.cooldown;
    if(!keepReserve)weapon.missileReserveRounds=0;
  }
}
