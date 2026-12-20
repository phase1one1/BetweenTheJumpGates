// Vector helpers, launch frame and escort facing shared by the combat modules (split from flight-combat.mjs, code moved unchanged).
import {activeMageTool} from './mage-tools.mjs';
import {traitVeiled} from './unique-traits.mjs';
// The Veil lattice mage tool, or a Unique trait with the same rule (Veil phase drive): hostiles lose the pilot, NPC guidance its lock.
export const veiled=pilot=>activeMageTool(pilot,'veil')||traitVeiled(pilot); // unique-traits hook

import {length,between,dot,unit,launchFrame,along} from './combat-vectors.mjs';
export {length,between,dot,unit,launchFrame,along};

export function faceEscortTarget(raider,target) {
  const delta=between(raider,target);
  raider.yaw=Math.atan2(delta.x,delta.z);
  raider.pitch=Math.atan2(delta.y,Math.hypot(delta.x,delta.z));
}
export function escortMuzzle(raider,target) {
  faceEscortTarget(raider,target);
  return along(raider,unit(between(raider,target)),15);
}
// weapon.cooldown is the full cycle from trigger to next trigger; only the recovery after the beam scales with power.
export function cycleSeconds(weapon,scale){
  return weapon.beamSeconds>0 ? weapon.beamSeconds+Math.max(0,weapon.cooldown-weapon.beamSeconds)/scale : weapon.cooldown/scale;
}
