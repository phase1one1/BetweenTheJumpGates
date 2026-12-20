// Beam aim tolerance by angle (owner 2026-12-05; spec "Beam aim: tolerance by angle").
//
// A beam's hit width grows with range: radius = min(cap, base + distance * slope), so the aim tolerance is an angle,
// the same at 500 m and 3 km. Players and NPCs share the rule. A weapon names its class with `aimClass`; a weapon may
// also carry its own `aimBase`, `aimSlope` or `aimCap` to override the class. Beams that name no class are light.
export const BEAM_AIM_CAP=25; // metres
export const BEAM_AIM_CLASSES=Object.freeze({
  light:Object.freeze({base:1.5,slope:.002}),   // civilian beams, the starter Lumen
  medium:Object.freeze({base:2.5,slope:.005}),  // Vorlon fighter, Torotha
  heavy:Object.freeze({base:4,slope:.008}),     // White Star, Sharlin, Vorlon transport, Shadow slicer
});
export const DEFAULT_BEAM_AIM_CLASS='light';

// {base,slope,cap} for a beam weapon; undefined for anything else (projectiles keep their fixed radius).
// Point-defense turrets track their target exactly, so they have no aim tolerance: a wide cone would count a hull beside
// an incoming missile as blocking the shot.
export function beamCone(weapon){
  if(weapon?.primitive!=='beam' || weapon.pointDefense)return undefined;
  const cls=BEAM_AIM_CLASSES[weapon.aimClass ?? DEFAULT_BEAM_AIM_CLASS] ?? BEAM_AIM_CLASSES[DEFAULT_BEAM_AIM_CLASS];
  return {base:Math.max(weapon.aimBase ?? cls.base,weapon.radius ?? 0),slope:weapon.aimSlope ?? cls.slope,cap:weapon.aimCap ?? BEAM_AIM_CAP};
}
// Hit radius at `distance` metres from the muzzle.
export function beamRadiusAt(cone,distance){
  return Math.min(Math.max(cone.cap,cone.base),cone.base+Math.max(0,distance)*cone.slope);
}
