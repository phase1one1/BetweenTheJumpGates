// The lane origin (owner 2026-12-04, weapons fix). On a hyperspace lane the sim flies the ship in lane metres (z is the distance along the
// beam), but the client draws the ship at lane z 0 and slides the lane geometry under it (hyperspace-lane-math.mjs). Everything else that
// lives in the same frame as the ship (shots, beams, muzzle effects, and later loot ships and beacons) must be drawn the same way: its z
// minus the local ship's lane z. Outside a lane the offset is 0 and every function here returns its input unchanged.
export const laneOriginOf=pose=>pose?.laneFlight===true && Number.isFinite(pose.z)?pose.z:0;

// The radar's reach (metres) given the lane view: shorter the further the ship is from the beam (hyper.zone.radarRange, owner 2026-12-04).
export const radarRangeOf=(hyper,base=6000)=>Number.isFinite(hyper?.zone?.radarRange) && hyper.zone.radarRange>0?base*hyper.zone.radarRange:base;

// How far a ship can be selected and locked (5 km in clear space, the same rule for the sim, guards and the HUD; the
// sim's side is hyperspace-pull.mjs hyperLockRangeM). Scaled by the zone's radar factor, so it shrinks in the fringe and storms. A server value
// (hyper.lockRangeM) wins when the view carries one. Without a hyperspace view there is no cap (normal space).
export const HYPER_LOCK_RANGE_M=5000;
export const selectableRangeOf=hyper=>{
  if(!hyper)return Infinity;
  if(Number.isFinite(hyper.lockRangeM) && hyper.lockRangeM>0)return hyper.lockRangeM;
  return HYPER_LOCK_RANGE_M*(Number.isFinite(hyper.zone?.radarRange) && hyper.zone.radarRange>0?hyper.zone.radarRange:1);
};

// The ships (any entities with x, y, z) of `list` a pilot at `pilot` can select: all of them in normal space, those inside the reach in hyperspace.
export function selectableShips(list,pilot,hyper) {
  const reach=selectableRangeOf(hyper);
  return reach===Infinity||!pilot?list:list.filter(entity=>Math.hypot(entity.x-pilot.x,entity.y-pilot.y,entity.z-pilot.z)<=reach);
}

// A copy of `point` in the lane-relative frame (`point` itself when the origin is 0).
export const toLaneFrame=(point,originZ)=>originZ && point && Number.isFinite(point.z)?{...point,z:point.z-originZ}:point;

// The snapshot with its impacts (hits, blasts, ship detonations) in the lane-relative frame, for the effects drawn at those points (owner 2026-12-05:
// a shot ship "respawned instead of exploding": its blast was drawn at raw lane z, thousands of metres from the hull). `state` itself when the
// origin is 0. The sim's own impacts stay in lane metres: hidden-hull and critical-hull logic and the audio read them as they are.
export function impactsInLaneFrame(state,localId) {
  const origin=laneOriginOf(state?.pilots?.find(pilot=>pilot.id===localId));
  if(!origin || !state.impacts?.length)return state;
  return {...state,impacts:state.impacts.map(hit=>Number.isFinite(hit.z)?{...hit,z:hit.z-origin}:hit)};
}

// Screen point of a lane-frame entity for a ship at `pose` (yaw, pitch; +Z forward, +X right): pinhole with vertical fov `fov` (radians).
// Returns {x,y,behind} like the flight camera projection; null with no pose.
export function projectLaneContact(entity,pose,fov,width,height) {
  if(!pose || ![entity.x,entity.y,entity.z,pose.x,pose.y,pose.z].every(Number.isFinite))return null;
  const dx=entity.x-pose.x,dy=entity.y-pose.y,dz=entity.z-pose.z,yaw=pose.yaw ?? 0,pitch=pose.pitch ?? 0;
  const along=dx*Math.sin(yaw)+dz*Math.cos(yaw),right=dx*Math.cos(yaw)-dz*Math.sin(yaw);
  const up=dy*Math.cos(pitch)-along*Math.sin(pitch),forward=along*Math.cos(pitch)+dy*Math.sin(pitch);
  const focal=(height/2)/Math.tan(fov/2);
  if(forward<=1e-3)return {x:width/2+Math.sign(right||1)*width*4,y:height/2-Math.sign(up||0)*height*4,behind:true};
  return {x:width/2+focal*right/forward,y:height/2-focal*up/forward,behind:false};
}
