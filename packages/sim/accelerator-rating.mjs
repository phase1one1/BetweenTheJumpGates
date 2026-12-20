import {SYSTEM_RADIUS} from './outer-asteroids.mjs';

export const acceleratorDamagePerCapacitor=4;
export const acceleratorHoldFraction=.10;
export const acceleratorRange=5000;
// The Tungsten railgun family reaches farther than the stock accelerator. A weapon that declares a longer
// range keeps it; slugs are clamped to the longest reach any accelerator can have.
export const railgunRange=11250;

export function rateAccelerator(weapon){
  // A fleet gun whose damage was raised at unchanged energy names the damage its energy is rated on.
  const energyCost=(weapon.ratedDamage??weapon.damage)/acceleratorDamagePerCapacitor;
  const reach=Math.max(acceleratorRange,weapon.range??0);
  return {...weapon,range:reach,fullRange:reach,endDamage:1,
    energyCost,holdEnergyPerSecond:energyCost*acceleratorHoldFraction};
}

// Unguided rounds stay in the system where they were fired. Clamp their
// travel to the first forward intersection of the ray with the system rim.
export function windAccelerator(ship,weapon,efficiency,reserve,dt,control=ship){
  const cost=weapon.energyCost*efficiency,needed=Math.max(0,1-(control.chargeProgress || 0));
  const funded=Math.min(needed,dt/weapon.chargeSeconds,Math.max(0,ship.capacitor-reserve)/cost);
  ship.capacitor=Math.max(0,ship.capacitor-funded*cost);
  if(funded>0)control.chargeProgress=needed-funded<1e-9 ? 1 : 1-needed+funded;
  return funded*weapon.chargeSeconds;
}

export function slugTravelLimit(from,direction){
  const projection=from.x*direction.x+from.y*direction.y+from.z*direction.z;
  const radialSquared=from.x*from.x+from.y*from.y+from.z*from.z;
  const discriminant=projection*projection+SYSTEM_RADIUS*SYSTEM_RADIUS-radialSquared;
  return discriminant<=0 ? 0 : Math.max(0,Math.min(railgunRange,Math.sqrt(discriminant)-projection));
}
