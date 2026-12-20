// General damage falloff of unguided projectile weapons (owner, 2026-11-27): full damage up to 70 % of the maximum
// range, then a linear drop to 40 % at the maximum range. One rule for every player projectile gun, applied to the
// weapon profile where content is built (flight-content.mjs, item-affixes.mjs), so damageAtRange and the catalog
// cards read the same numbers. Beams, guided missiles and charged accelerators keep their own curves, point defense
// has its own ship-fire profile, and NPC fleet guns (faction-fleet.mjs) keep the tuning their fights were balanced on.
export const projectileFalloff=Object.freeze({fullFraction:.7,endDamage:.4});

export const hasProjectileFalloff=weapon=>weapon?.primitive==='projectile' && !weapon.pointDefense;

export function rateProjectile(weapon){
  if(!hasProjectileFalloff(weapon))return weapon;
  const {falloffRange,falloffDamage,...rest}=weapon;
  return {...rest,fullRange:Math.round(weapon.range*projectileFalloff.fullFraction),endDamage:projectileFalloff.endDamage};
}
