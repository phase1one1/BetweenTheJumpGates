import {activeSecondaryWeapons} from '../../packages/sim/secondary-select.mjs';
import {givesLead,projectileLead} from '../../packages/sim/projectile-lead.mjs';
import {fixedSightFrame,swivels} from '../../packages/sim/fixed-weapon-sight.mjs';

// The lead pip belongs to unguided projectile weapons: a slug or bolt flies straight, so where the target will be is
// worth showing. Beams hit at once, guided rounds steer themselves, point defense aims on its own.
export {givesLead,leadPrimitives} from '../../packages/sim/projectile-lead.mjs';

// Which fitted weapon the lead pip is drawn for: a secondary that is winding up, else the primary, else the active secondary
// type's first projectile mount. A mixed-grade group still uses one mount's actual speed for the shared marker.
export function leadWeapon(fit,pilot,winding){
  if(!fit)return undefined;
  if(givesLead(winding))return winding;
  // A primary trigger may mix a beam with a projectile gun; the projectile gets the pip either way.
  // The small side guns of a laser warship don't count: leading for them would pull the main beams off the target.
  const beamLed=fit.primary?.trackingTurret
    ? fit.weaponGroups.primary.some(w=>w.primitive==='beam'&&!w.trackingTurret&&!w.supportGun&&!w.pointDefense)
    : fit.primary?.primitive==='beam';
  // A plain gun that swivels toward the hull under the beam's sight has no lead marker (owner 2026-12-19).
  const primaryLead=[fit.primary,...(fit.weaponGroups?.primary??[])].find(weapon=>givesLead(weapon) && !(beamLed && weapon.supportGun) && !swivels(fit,pilot,weapon));
  if(primaryLead)return primaryLead;
  return activeSecondaryWeapons(pilot,fit).find(weapon=>givesLead(weapon) && !swivels(fit,pilot,weapon));
}

// The lead pip and its steering correction share a single rendered pose and sight origin.
export function projectileAim(fit,pilot,weapon,target,velocity){
  if(!target)return;
  const from=fixedSightFrame(fit,pilot,weapon);
  const aim=projectileLead(from,pilot,target,velocity,weapon);
  if(aim)return {pilot,from,aim,weapon};
}
