// NPC aim error and deterministic scatter helpers (split from flight-combat.mjs, code moved unchanged).
import {unit} from './combat-math.mjs';
// Random aim error for NPC fire, seeded per shot id (deterministic). A disk of radius closeError(range) metres: errorScale*exp(-range/errorFalloff),
// at most errorMax. It is large inside about 1.5 km and negligible beyond 2 km, so a close shot is fallible and long-range rates stay as tuned.
// Guns and rails apply it to the aim point at the muzzle.
// gunScale (rails only) is .1, not .25 (2026-11-28): NPC rounds hit the precise hull boxes (a courier or Aurora is only about 6-7 m half-width), so a
// 15-22 m disk at 500-1000 m left a strafing Aurora hit by 4-10% of Artemis rails. At .1 the disk is 4-7 m: a steady target is hit, a strafe still dodges.
export const aimError={errorScale:731,errorFalloff:400,errorMax:90,gunScale:.05};// owner 2026-11-28: tighten toward ~50% vs a strafing Aurora at 1 km
export function closeError(range){return Math.min(aimError.errorMax,aimError.errorScale*Math.exp(-range/aimError.errorFalloff));}
export function seededUnits(id,count){
  let h=Math.imul((id|0)+0x9e3779b9,2654435761)>>>0;const out=[];
  for(let i=0;i<count;i++){h=(Math.imul(h^(h>>>15),2246822519)+1013904223)>>>0;out.push(h/4294967296);}
  return out;
}
// A seeded offset (metres) perpendicular to `axis`, uniform over the disk of radius `radius`.
export function diskOffset(id,axis,radius){
  const [a,b]=seededUnits(id,2),right=Math.abs(axis.y)<.99?unit({x:axis.z,y:0,z:-axis.x}):unit({x:0,y:axis.z,z:-axis.y});
  const up={x:axis.y*right.z-axis.z*right.y,y:axis.z*right.x-axis.x*right.z,z:axis.x*right.y-axis.y*right.x};
  const r=radius*Math.sqrt(a),angle=b*2*Math.PI;
  return {x:right.x*r*Math.cos(angle)+up.x*r*Math.sin(angle),y:right.y*r*Math.cos(angle)+up.y*r*Math.sin(angle),z:right.z*r*Math.cos(angle)+up.z*r*Math.sin(angle)};
}
