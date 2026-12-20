// Own jump points for scripted ships (chapter 4-5 contract items 3 and 4). A mission ship that opens its own jump point needs no gate:
//   - an arrival opens behind the authored spawn and flies forward to it through a fixed aperture.
//     The vortex then collapses for VORTEX_TAIL_SECONDS while the ship flies on;
//   - route flag `jumpOut:true` (with `independent`): at the end of its route the ship opens a jump point ahead of it, flies into it
//     and is removed after VORTEX_HOLD_SECONDS through the same removal as a `departs` route (`markMissionDeparted` below).
// The sim only marks the ship (`missionVortex`) and the snapshot carries `vortex` for the client (apps/client/vortex-fx.js).
import {shipBoxes} from './ship-boxes.mjs';
import {hullExtents} from './compound-sweep.mjs';

export const VORTEX_HOLD_SECONDS=3;
export const VORTEX_TAIL_SECONDS=1;
export const OPEN_SECONDS=1.2;
const finite=value=>Number.isFinite(value)?value:0;

// The client opens to 1.25 times this radius. Include angled fins and
// off-axis corners as well as the axial reach used for the crossing.
export function vortexRadius(ship){
  const {z,transverse}=hullExtents(shipBoxes(ship));
  const reach=Math.max(z,transverse);
  return Math.round(Math.max(30,Math.min(3000,reach*.8+10)));
}
const forward=ship=>[Math.sin(ship.yaw||0)*Math.cos(ship.pitch||0),Math.sin(ship.pitch||0),Math.cos(ship.yaw||0)*Math.cos(ship.pitch||0)];
// Invert the radius formula with room for rounding and the engine flare. Both
// ends of the crossing must clear the plane, even for long, narrow hulls.
const clearance=radius=>Math.min(3000,radius*1.25+10);
const aheadOf=(ship,offset)=>{
  const [dx,dy,dz]=forward(ship);
  return [ship.x+dx*offset,ship.y+dy*offset,ship.z+dz*offset];
};

export function beginVortexArrival(ship){
  const radius=vortexRadius(ship),distance=clearance(radius);
  ship.missionVortex={kind:'arrive',age:0,radius,anchor:aheadOf(ship,-distance)};
  [ship.x,ship.y,ship.z]=aheadOf(ship,-2*distance);
  ship.inTransit=true;
  ship.speed=ship.vx=ship.vy=ship.vz=0;
}

// A wing uses parallel lanes through one aperture. Keep its exit positions
// intact so the caller can check the entire crossing before admitting it.
export function beginWingVortexArrival(wing){
  const lead=wing[0],laneWidth=Math.max(...wing.map(ship=>
    Math.hypot(ship.x-lead.x,ship.y-lead.y,ship.z-lead.z)+vortexRadius(ship)));
  const radius=Math.ceil(laneWidth),distance=clearance(radius),anchor=aheadOf(lead,-distance);
  for(const ship of wing){
    const target=[ship.x,ship.y,ship.z];
    ship.missionVortex={kind:'arrive',age:0,radius,anchor,
      shared:{id:lead.id,yaw:lead.yaw,pitch:lead.pitch,target}};
    [ship.x,ship.y,ship.z]=aheadOf(ship,-2*distance);
    ship.inTransit=true;
    ship.speed=ship.vx=ship.vy=ship.vz=0;
  }
}
export function beginJumpOut(ship){
  if(ship.missionVortex?.kind==='depart'||ship.destroyed)return;
  if(ship.missionVortex?.kind==='arrive')delete ship.inTransit;
  const radius=vortexRadius(ship);
  ship.missionVortex={kind:'depart',age:0,radius,anchor:aheadOf(ship,clearance(radius))};
  ship.aggressor=null;ship.npcTarget=null;ship.alertSeconds=0;ship.missionHoldFire=true;
  ship.status='Opening a jump point';
}
// A ship that is leaving the system: its own jump point is opening, it has broken off (mission-withdraw.mjs) or it is gone. It no longer fights, so
// the experience tracker does not count it as contact and the combat bot does not chase it.
export const leaving=ship=>!!ship.missionForming||ship.missionVortex?.kind==='depart'||ship.missionWithdrawing===true||ship.missionDeparted===true;
// Preserve the legacy departure signal even on cleanup. Only a completed
// maneuver supplies physical exit evidence for the current leg.
export function markMissionDeparted(ship,kind='cleanup',target){
  ship.missionExit??={kind,...(target&&{target})};
  ship.missionDeparted=true;ship.destroyed=true;ship.despawned=true;
}

// Advance the ship's own jump point. Returns true when it owns this tick (the ship does nothing else), false when it carries on.
export function stepMissionVortex(ship,dt){
  const fx=ship.missionVortex;
  if(!fx)return false;
  if(!(fx.age>=0)||!Number.isFinite(fx.radius)||!Array.isArray(fx.anchor)||fx.anchor.length!==3||fx.anchor.some(value=>!Number.isFinite(value))){
    if(fx.kind==='arrive')delete ship.inTransit;
    delete ship.missionVortex;return false;
  }
  const previous=fx.age,arriving=fx.kind==='arrive';
  fx.age=Math.min(60,fx.age+dt);
  if(arriving&&previous>=VORTEX_HOLD_SECONDS){
    if(fx.age>=VORTEX_HOLD_SECONDS+VORTEX_TAIL_SECONDS)delete ship.missionVortex;
    return false;
  }
  const [x,y,z]=fx.anchor;
  ship.status=arriving?'Emerging from a jump point':fx.age<=OPEN_SECONDS?'Opening a jump point':'Entering the jump point';
  ship.aggressor=null;ship.npcTarget=null;
  // Legacy arrivals waited at their authored spawn without entering transit.
  const held=arriving&&!ship.inTransit;
  const startAt=fx.shared?.start??OPEN_SECONDS,endAt=fx.shared?.end??VORTEX_HOLD_SECONDS;
  if(fx.age<=startAt||held||previous>=endAt)ship.speed=ship.vx=ship.vy=ship.vz=0;
  else{
    // Resume from the saved position, including departures staged at an older
    // distance. Clamp movement to the crossing window even on a long tick.
    const start=Math.max(startAt,previous),remaining=endAt-start;
    if(remaining>0){
      const [dx,dy,dz]=forward(ship),distance=clearance(fx.radius);
      const [tx,ty,tz]=fx.shared?.target??[x+dx*distance,y+dy*distance,z+dz*distance];
      ship.vx=(tx-ship.x)/remaining;
      ship.vy=(ty-ship.y)/remaining;
      ship.vz=(tz-ship.z)/remaining;
      ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
      const delta=Math.min(remaining,fx.age-start);
      ship.x+=ship.vx*delta;ship.y+=ship.vy*delta;ship.z+=ship.vz*delta;
    }
  }
  if(arriving&&fx.shared&&fx.age>=endAt)ship.speed=ship.vx=ship.vy=ship.vz=0;
  if(fx.age>=(arriving?VORTEX_HOLD_SECONDS:endAt)){
    if(!arriving)markMissionDeparted(ship,'jump');
    else{
      delete ship.inTransit;
      ship.speed=ship.vx=ship.vy=ship.vz=0;
      if(fx.age>=VORTEX_HOLD_SECONDS+VORTEX_TAIL_SECONDS)delete ship.missionVortex;
      return false;// resume orders on the authored release tick, including in pinned runs
    }
  }
  return true;
}

// Every crossing hull carries the mouth so clipping still works if the opener is culled.
export function vortexView(ship){
  const fx=ship.missionVortex;
  if(!fx)return null;
  const [x,y,z]=fx.anchor;
  return {kind:fx.kind,age:Math.round(finite(fx.age)*100)/100,radius:fx.radius,x:Math.round(x),y:Math.round(y),z:Math.round(z),
    ...(fx.shared&&{shared:fx.shared.id,yaw:fx.shared.yaw,pitch:fx.shared.pitch})};
}
