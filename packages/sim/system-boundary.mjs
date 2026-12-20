import {SYSTEM_RADIUS} from './outer-asteroids.mjs';

// The flight computer cancels outward drift at the chart boundary. A ship
// already sliding along the edge can turn and accelerate home immediately.
export function constrainSystemFlight(ship) {
  const distance=Math.hypot(ship.x,ship.y,ship.z);
  if (!Number.isFinite(distance) || distance<SYSTEM_RADIUS) return;
  const x=ship.x/distance,y=ship.y/distance,z=ship.z/distance;
  ship.x=x*SYSTEM_RADIUS;
  ship.y=y*SYSTEM_RADIUS;
  ship.z=z*SYSTEM_RADIUS;
  const vx=ship.vx??0,vy=ship.vy??0,vz=ship.vz??0;
  const outward=Math.max(0,vx*x+vy*y+vz*z);
  ship.vx=vx-outward*x;
  ship.vy=vy-outward*y;
  ship.vz=vz-outward*z;
  ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
}
