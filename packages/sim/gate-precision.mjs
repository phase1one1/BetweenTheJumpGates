import {gateMouthScale,gateRailEnvelope,gateRailStretch,gateTilt} from './jump-timing.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {approachVelocity,automaticHelm,helmForward,helmVelocity} from './automatic-helm.mjs';

export const gateAxis={x:0,y:0,z:1};
const precisionRange=1500;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

// Conservative envelope for the four rails, expanded for the fitted hull.
// The clear front bore is treated separately so a ship can reverse out of it.
function clearsRails(from,to,gate,halfLength,radius,bore) {
  const x=from.x-gate.x,y=from.y-gate.y,z=from.z-gate.z;
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  if(Math.max(z,z+dz)<-halfLength || Math.min(z,z+dz)>halfLength)return true;
  if(Math.max(z,z+dz)<=0 && Math.max(Math.hypot(x,y),Math.hypot(x+dx,y+dy))<bore)return true;
  const a=dz?clamp((-halfLength-z)/dz,0,1):0,b=dz?clamp((halfLength-z)/dz,0,1):1;
  if(Math.max(z,z+dz)<=0&&Math.max(Math.hypot(x+a*dx,y+a*dy),Math.hypot(x+b*dx,y+b*dy))<bore)return true;
  const closest=clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),Math.min(a,b),Math.max(a,b));
  return Math.hypot(x+dx*closest,y+dy*closest)>=radius;
}

// Plan against the current heading and momentum, in the aligned gate frame.
// The established, wider approach remains available when the short route has
// no safe corridor or the pilot is outside the precision envelope.
export function precisionPlan(pilot,target,gate,path) {
  const dx=target.x-pilot.x,dy=target.y-pilot.y,dz=target.z-pilot.z;
  const lateral=Math.hypot(dx,dy),distance=Math.hypot(lateral,dz);
  if(distance>precisionRange)return null;
  if(!path?.precision) {
    if(path&&!path.direct&&!path.precisionRetry)return null;
    const reverse=dz<-35;
    const across=distance<700 && lateral>70 && lateral>2*Math.abs(dz);
    // A ship still alongside can square up while using any of its jets.
    // Capture an ordinary forward approach only once the nose is in line.
    if(!reverse && !(across && helmForward(pilot).z>=.85))return null;
  }
  const hull=hullBound(shipBoxes(pilot));
  const halfLength=59*gateRailStretch+hull+22;
  const radius=gateRailEnvelope+hull+30,bore=46*gateMouthScale-hull-40;
  const clear=(from,to)=>clearsRails(from,to,gate,halfLength,radius,bore);
  const acceleration=Math.max(10,pilot.ratedAcceleration || 60);
  const velocity=helmVelocity(pilot);
  const speed=Math.hypot(velocity.x,velocity.y,velocity.z);
  const reaction=speed/(2*acceleration*.75)+.10;
  const stopped={x:pilot.x+velocity.x*reaction,y:pilot.y+velocity.y*reaction,z:pilot.z+velocity.z*reaction};
  const direct=clear(pilot,target);
  // The enlarged rails end close to the original staging ring. For a
  // large hull, translate beyond the tips until it can enter the bore.
  const pastTips=pilot.z<gate.z-halfLength;
  const goal=direct&&clear(stopped,target)?target:{
    x:pastTips?target.x:pilot.x,y:pastTips?target.y:pilot.y,z:Math.min(target.z,gate.z-halfLength-28),
  };
  let openReverse=false;
  if(goal!==target && !clear(pilot,goal)){
    // Drift can put the pilot inside the bounding cylinder while braking.
    // A straight reverse in the gap between two diagonal pylons is still
    // safe, even at the narrow end. Allow for the full swept fin width.
    const gap=(46*gateMouthScale-59*gateRailStretch*gateTilt-14*gateMouthScale)/Math.SQRT2-hull-10;
    openReverse=!pastTips&&['x','y'].some(axis=>Math.max(Math.abs(pilot[axis]-gate[axis]),Math.abs(stopped[axis]-gate[axis]))<gap);
    if(!openReverse)return direct?{goal:target,brake:true,acceleration}:null;
  }
  // A drift toward a rail requires a full stop. Releasing the brake as soon
  // as the estimate clears can divert thrust away from arresting the drift.
  const brake=speed>1 && (path?.braking || (!openReverse&&!clear(pilot,stopped)));
  return {goal,brake,acceleration};
}

export function precisionHelm(pilot,{goal,brake,acceleration}) {
  const velocity=approachVelocity(pilot,goal,{
    cruise:(pilot.speedLimit || 200)*.55,deceleration:acceleration*.7,response:1.6,
  });
  return automaticHelm(pilot,{velocity,facing:gateAxis,brake});
}
