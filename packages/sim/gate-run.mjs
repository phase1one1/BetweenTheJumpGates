// The point every jump run aims at (owner 2026-12-04: "your ship should move at an angle to the exact middle funnel point of the vortex").
// The funnel narrows to the dark throat disc `gateFunnelDepth` metres along the gate axis (local, before the rail stretch), and the client draws
// it there from the same constant. A run from a staging slot is a straight line to that point; an arrival is the same line the other way, from
// the point out to the ship's lane. Pilots and mission wards use these helpers. NPC fleet waves (faction-fleet.mjs routePose) keep parallel
// lanes down the gate axis: their roster spacing is the hull spacing, and lines that all meet at the funnel point squeeze it until hulls overlap.
import {gateExitDistance,gateFunnelDepth,gateRailStretch} from './jump-timing.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';

export const gateFunnelPoint=gate=>gatePoint(gate,0,0,gateFunnelDepth*gateRailStretch);

// Yaw and pitch of the straight line from `from` to `to`.
export function runHeading(from,to) {
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  return {yaw:Math.atan2(dx,dz),pitch:Math.atan2(dy,Math.hypot(dx,dz))};
}

const lerp=(a,b,f)=>({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f});

// Position on the straight run from `from` to the funnel point; `fraction` 0..1 of the way.
export const runPoint=(from,gate,fraction)=>lerp(from,gateFunnelPoint(gate),fraction);

// Arrival: out of the funnel point to the lane end (the slot offset, gateExitDistance down the axis). `fraction` 0..1. The ship leaves the
// vortex pointing along the line and settles onto the gate axis heading (yaw PI) over the second half, so the release at the end has no snap.
export function arrivalPose(gate,x,y,fraction,distance=gateExitDistance) {
  const funnel=gateFunnelPoint(gate),end=gatePoint(gate,x,y,-distance);
  const f=Math.max(0,Math.min(1,fraction)),aim=runHeading(funnel,end);
  const settle=Math.max(0,Math.min(1,(f-.5)*2)),ease=settle*settle*(3-2*settle);
  const facing=gateYaw(gate,Math.PI),turn=Math.atan2(Math.sin(facing-aim.yaw),Math.cos(facing-aim.yaw));
  return {...lerp(funnel,end,f),yaw:settle>=1?facing:aim.yaw+turn*ease,pitch:aim.pitch*(1-ease)};
}
