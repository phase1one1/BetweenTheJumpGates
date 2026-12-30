// Own jump points for scripted ships (chapter 4-5 contract items 3 and 4). A mission ship that opens its own jump point needs no gate:
//   - an arrival opens behind the authored spawn and flies forward to it through a fixed aperture.
//     The vortex then collapses for VORTEX_TAIL_SECONDS while the ship flies on;
//   - route flag `jumpOut:true` (with `independent`): at the end of its route the ship opens a jump point ahead of it, flies into it
//     and is removed after VORTEX_HOLD_SECONDS through the same removal as a `departs` route (`markMissionDeparted` below).
// A mouth wider than LARGE_VORTEX_RADIUS, opened by one ship for itself, takes longer the wider it is and eases that ship through it.
// Its timing is stored on the vortex (`ease`); a vortex without one, including every saved by earlier code, keeps the constants below.
// The sim only marks the ship (`missionVortex`) and the snapshot carries `vortex` for the client (apps/client/vortex-fx.js).
import {shipBoxes} from './ship-boxes.mjs';
import {hullExtents} from './compound-sweep.mjs';
import {FADING_HULLS} from './mission-transit.mjs';

export const VORTEX_HOLD_SECONDS=3;
export const VORTEX_TAIL_SECONDS=1;
export const OPEN_SECONDS=1.2;
// Every ordinary warship is below the first radius; the second takes the longest timing (both planet-killers lie above the first).
export const LARGE_VORTEX_RADIUS=250;
const FULL_RADIUS=1900,LARGE_OPEN=3,LARGE_CROSSING=10,LARGE_TAIL=2;
const finite=value=>Number.isFinite(value)?value:0;
const plainTiming=Object.freeze({open:OPEN_SECONDS,hold:VORTEX_HOLD_SECONDS,tail:VORTEX_TAIL_SECONDS});
// The timing of a vortex or of its wire row: seconds until the mouth is open, until the ship is through, and to close.
export const vortexTiming=fx=>fx?.ease??plainTiming;
function largeTiming(radius){
  if(!(radius>LARGE_VORTEX_RADIUS))return null;
  const x=Math.min(1,(radius-LARGE_VORTEX_RADIUS)/(FULL_RADIUS-LARGE_VORTEX_RADIUS)),grow=x*x*(3-2*x);
  const blend=(from,to)=>Math.round((from+(to-from)*grow)*100)/100;
  const open=blend(OPEN_SECONDS,LARGE_OPEN),crossing=blend(VORTEX_HOLD_SECONDS-OPEN_SECONDS,LARGE_CROSSING);
  return {open,hold:Math.round((open+crossing)*100)/100,tail:blend(VORTEX_TAIL_SECONDS,LARGE_TAIL)};
}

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
  const ease=largeTiming(radius);
  ship.missionVortex={kind:'arrive',age:0,radius,anchor:aheadOf(ship,-distance),...(ease&&{ease})};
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
  // A ship that only fades from sight (FADING_HULLS) shows no mouth to be drawn into, so nothing about it takes longer.
  const timing=FADING_HULLS.has(ship.hullId)?null:largeTiming(radius);
  let ahead=clearance(radius),ease;
  if(timing){
    // It keeps the way it has on while the mouth opens, so the mouth forms that much farther off. Capped at the crossing's mean speed,
    // above which it would have to slow down inside.
    const [dx,dy,dz]=forward(ship),along=finite(ship.vx*dx+ship.vy*dy+ship.vz*dz);
    const speed=Math.max(0,Math.min(2*ahead/(timing.hold-timing.open),along));
    ahead+=speed*timing.open;
    ease={...timing,speed};
  }
  ship.missionVortex={kind:'depart',age:0,radius,anchor:aheadOf(ship,ahead),...(ease&&{ease})};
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

// Where a ship with an eased crossing is at this age, measured from the mouth along its heading. It depends on the age alone, so a
// save or a long tick in the middle changes nothing. Leaving, it gathers speed from what it had; arriving, it comes through fast and
// settles to rest.
function placeEased(ship,fx,arriving){
  const {open,hold}=fx.ease,speed=finite(fx.ease.speed),span=hold-open,distance=clearance(fx.radius),length=2*distance;
  const age=Math.min(hold,fx.age),u=Math.max(0,age-open)/span;
  let along,rate;
  if(arriving){
    along=-distance+length*u*(2-u);
    rate=age>open?2*length*(1-u)/span:0;
  }else if(age<=open){
    along=-distance-speed*(open-age);
    rate=speed;
  }else{
    const gain=length-speed*span;
    along=-distance+speed*(age-open)+gain*u*u;
    rate=speed+2*gain*u/span;
  }
  const [dx,dy,dz]=forward(ship),[x,y,z]=fx.anchor;
  ship.x=x+dx*along;ship.y=y+dy*along;ship.z=z+dz*along;
  ship.vx=dx*rate;ship.vy=dy*rate;ship.vz=dz*rate;ship.speed=rate;
}

// Advance the ship's own jump point. Returns true when it owns this tick (the ship does nothing else), false when it carries on.
export function stepMissionVortex(ship,dt){
  const fx=ship.missionVortex;
  if(!fx)return false;
  if(!(fx.age>=0)||!Number.isFinite(fx.radius)||!Array.isArray(fx.anchor)||fx.anchor.length!==3||fx.anchor.some(value=>!Number.isFinite(value))){
    if(fx.kind==='arrive')delete ship.inTransit;
    delete ship.missionVortex;return false;
  }
  if(fx.ease!==undefined&&!(fx.ease?.open>0&&fx.ease.hold>fx.ease.open&&fx.ease.tail>0&&Number.isFinite(fx.ease.hold)&&Number.isFinite(fx.ease.tail)))delete fx.ease;
  const {open,hold,tail}=vortexTiming(fx);
  const previous=fx.age,arriving=fx.kind==='arrive';
  fx.age=Math.min(60,fx.age+dt);
  if(arriving&&previous>=hold){
    if(fx.age>=hold+tail)delete ship.missionVortex;
    return false;
  }
  const [x,y,z]=fx.anchor;
  ship.status=arriving?'Emerging from a jump point':fx.age<=open?'Opening a jump point':'Entering the jump point';
  ship.aggressor=null;ship.npcTarget=null;
  // Legacy arrivals waited at their authored spawn without entering transit.
  const held=arriving&&!ship.inTransit;
  const startAt=fx.shared?.start??open,endAt=fx.shared?.end??hold;
  if(fx.ease&&!fx.shared)placeEased(ship,fx,arriving);
  else if(fx.age<=startAt||held||previous>=endAt)ship.speed=ship.vx=ship.vy=ship.vz=0;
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
  if(fx.age>=(arriving?hold:endAt)){
    if(!arriving)markMissionDeparted(ship,'jump');
    else{
      delete ship.inTransit;
      ship.speed=ship.vx=ship.vy=ship.vz=0;
      if(fx.age>=hold+tail)delete ship.missionVortex;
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
    ...(fx.ease&&{ease:{open:fx.ease.open,hold:fx.ease.hold,tail:fx.ease.tail}}),
    ...(fx.shared&&{shared:fx.shared.id,yaw:fx.shared.yaw,pitch:fx.shared.pitch})};
}
