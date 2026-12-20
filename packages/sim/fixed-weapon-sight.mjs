import {activeSecondaryWeapons} from './secondary-select.mjs';
import {givesLead} from './projectile-lead.mjs';
import {launchFrame} from './combat-vectors.mjs';

const fixedWeapon=weapon=>!weapon.pointDefense && !weapon.trackingTurret && (weapon.primitive==='beam' || givesLead(weapon));
const center=[0,0,0];

// The mounts that fire on the same trigger as this weapon.
const firingGroup=(fit,pilot,weapon)=>{
  const primary=fit.weaponGroups.primary;
  return primary.some(mount=>mount.mountId===weapon.mountId) ? primary : activeSecondaryWeapons(pilot,fit);
};
// One sight serves all fixed guns that fire together. Single guns still sight down their own mount.
export function usesCenterSight(fit,pilot,weapon){
  if(!weapon || !fixedWeapon(weapon))return false;
  return firingGroup(fit,pilot,weapon).some(mount=>mount.mountId!==weapon.mountId && fixedWeapon(mount));
}
// Owner 2026-12-19: when a fixed plain projectile gun fires with a fixed beam (one trigger), the pilot aims the beam and the
// projectile gun swivels toward the intercept, up to this half-angle. Hulls and weapon ids are never named.
export const SWIVEL_CONE_DEGREES=18;
export function swivels(fit,pilot,weapon){
  if(!fit?.weaponGroups?.primary || !givesLead(weapon) || weapon.chargeSeconds || !usesCenterSight(fit,pilot,weapon))return false;
  return firingGroup(fit,pilot,weapon).some(mount=>mount.primitive==='beam' && fixedWeapon(mount));
}
export const centerSight=pilot=>launchFrame(pilot,center);
export const fixedSightFrame=(fit,pilot,weapon)=>usesCenterSight(fit,pilot,weapon) ? centerSight(pilot) : launchFrame(pilot,weapon.offset);
