// How dangerous one ship is: what it can take times what it can give, square-rooted. A group is the sum. The crew tier scales both factors.
// It sits below the fleet code, so battles can weigh a ship without importing the contract ladder (combat-rank-scaling.mjs re-exports it).
import {fleetFits,fleetWeapons} from './fleet-roster.mjs';
import {captainTiers} from './npc-captains.mjs';

/** Pay grows with this power of the threat met. */
export const PAY_EXPONENT=.5;
// Measured against the typical ship in flown contracts (2026-11-28): the guided Dag'Kar missiles and the Vorchan's blast plasma cannot be out-turned
// the way a beam can, so a frigate of either killed the pilot at a threat where a Thentus of the same number was won 9 times in 10.
export const HULL_LETHALITY=Object.freeze({dagkar:1.4,vorchan:1.4});
export const shipThreat=(hullId,tier='standard')=>{
  const fit=fleetFits[hullId],weapon=fleetWeapons[fit.weapon]??{damage:0,cooldown:1},crew=captainTiers[tier];
  return (HULL_LETHALITY[hullId]??1)*Math.sqrt(((fit.hull+fit.armor)*crew.structure+fit.shield*crew.shield)*Math.max(1,fit.battery.length)*weapon.damage*crew.weaponDamage/Math.max(.2,weapon.cooldown));
};
