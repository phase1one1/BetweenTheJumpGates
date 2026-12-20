import {shipBoxes} from './ship-boxes.mjs';
import {hullBound} from './compound-sweep.mjs';

const shuttleReach=hullBound(shipBoxes({hullId:'meridian'}));
export function hullHandlingScale(ship,loadedMassKg){
  const reach=hullBound(shipBoxes(ship));
  // Traffic hulls without fitted mass use a same-density displacement estimate.
  const size=reach/shuttleReach;
  const mass=loadedMassKg ?? 100000*size**3;
  return Math.max(.38,Math.min(1.4,(100000/mass)**.5/size**.25));
}

// Route scripts can request a new heading instantly. Slew the hull while it
// follows the route, including when a defending escort acquires an attacker.
export function limitTrafficAttitude(craft,start,dt){
  if(!start || craft.inTransit || craft.withdrawal==='transit' ||
     !Number.isFinite(start.yaw) || !Number.isFinite(craft.yaw))return;
  const oldPitch=start.pitch ?? 0;
  const yaw=Math.atan2(Math.sin(craft.yaw-start.yaw),Math.cos(craft.yaw-start.yaw));
  const pitch=(craft.pitch ?? 0)-oldPitch;
  const angle=Math.hypot(yaw*Math.cos((oldPitch+(craft.pitch ?? 0))/2),pitch);
  const maxTurn=hullHandlingScale(craft,craft.loadedMassKg)*dt;
  if(angle>maxTurn){
    craft.yaw=start.yaw+yaw*maxTurn/angle;
    craft.pitch=oldPitch+pitch*maxTurn/angle;
  }
}

