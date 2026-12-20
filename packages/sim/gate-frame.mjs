// The one gate frame (gate-facing work, owner 2026-12-05). A gate sits at {x,y,z} and faces `yaw` (radians, the ship convention: yaw 0 looks along +z).
// Its axis runs through the gate; local z is distance along the axis (negative is the inner side, where ships queue and arrive from; positive is
// the outward side, beyond the throat), local x is to the right of the axis and local y is up. A gate with no yaw has today's pose, so old content,
// saves and fixtures keep working. Every place that used `gate.z - distance`, yaw 0 or PI, or the +z axis goes through these helpers.
//
// Two ways to use the frame:
//  - gatePoint / gateDir / gateYaw build a world pose from a local one (an offset down the axis, a slot, a lane end);
//  - gateLocal / gateLocalDir / gateLocalYaw read a world pose in the gate's frame (lateral offset, distance along the axis);
//  - intoGateFrame / outOfGateFrame move a whole pose into "aligned" coordinates (the gate's own origin, axis along +z) and back, so pure
//    helm code written against the +z axis runs unchanged on a rotated gate.
export const currentGateLayout='radial-2026-12-05';
export const gateYawOf=gate=>gate?.yaw??0;
const turn=yaw=>yaw?[Math.sin(yaw),Math.cos(yaw)]:[0,1];

/** Origin and basis of a gate (a world, a system's gate or a gate site). */
export function gateFrame(source) {
  const gate=source?.gate??source,yaw=gateYawOf(gate),[s,c]=turn(yaw);
  return {origin:{x:gate.x,y:gate.y,z:gate.z},yaw,forward:[s,0,c],right:[c,0,-s],up:[0,1,0]};
}

/** World direction of a local vector. */
export function gateDir(gate,x=0,y=0,z=0) {
  const yaw=gateYawOf(gate);
  if(!yaw)return {x,y,z};
  const [s,c]=turn(yaw);
  return {x:x*c+z*s,y,z:z*c-x*s};
}
/** Local vector of a world direction. */
export function gateLocalDir(gate,x=0,y=0,z=0) {
  const yaw=gateYawOf(gate);
  if(!yaw)return {x,y,z};
  const [s,c]=turn(yaw);
  return {x:x*c-z*s,y,z:x*s+z*c};
}
/** World point `x` right, `y` up, `z` along the axis from the gate. */
export function gatePoint(gate,x=0,y=0,z=0) {
  const d=gateDir(gate,x,y,z);
  return {x:gate.x+d.x,y:gate.y+d.y,z:gate.z+d.z};
}
/** A world point as local offsets from the gate. */
export function gateLocal(gate,p) {return gateLocalDir(gate,p.x-gate.x,p.y-gate.y,p.z-gate.z);}
export const gateYaw=(gate,localYaw)=>localYaw+gateYawOf(gate);
export const gateLocalYaw=(gate,worldYaw)=>worldYaw-gateYawOf(gate);

/** A pose (position, optional velocity and yaw) in the aligned frame: the same offsets from the gate origin, with the axis along +z. */
export function intoGateFrame(gate,pose) {
  if(!gateYawOf(gate))return pose;
  const p=gateLocal(gate,pose),out={...pose,x:gate.x+p.x,y:gate.y+p.y,z:gate.z+p.z};
  if(pose.vx!==undefined||pose.vz!==undefined){const v=gateLocalDir(gate,pose.vx??0,pose.vy??0,pose.vz??0);out.vx=v.x;out.vy=v.y;out.vz=v.z;}
  if(pose.yaw!==undefined)out.yaw=gateLocalYaw(gate,pose.yaw);
  return out;
}
/** The inverse of intoGateFrame. */
export function outOfGateFrame(gate,pose) {
  if(!gateYawOf(gate))return pose;
  const p=gatePoint(gate,pose.x-gate.x,pose.y-gate.y,pose.z-gate.z),out={...pose,x:p.x,y:p.y,z:p.z};
  if(pose.vx!==undefined||pose.vz!==undefined){const v=gateDir(gate,pose.vx??0,pose.vy??0,pose.vz??0);out.vx=v.x;out.vy=v.y;out.vz=v.z;}
  if(pose.yaw!==undefined)out.yaw=gateYaw(gate,pose.yaw);
  return out;
}
/** The gate itself in the aligned frame (same origin, yaw 0). */
export const alignedGate=gate=>gateYawOf(gate)?{...gate,yaw:0}:gate;
