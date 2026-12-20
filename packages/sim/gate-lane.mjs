import {capitalStageDistance,gateApproachDistance,gateScale,gateThroatRadius} from './jump-timing.mjs';
import {isEscortWard} from './escort-ward.mjs';
import {gateDir,gateLocal,gatePoint} from './gate-frame.mjs';

// The gate lane rule (owner report 2026-11-27: ships clogged the gate and blocked the jump).
//  - The throat is the cylinder along the gate axis, from just short of the pilot staging ring to the gate itself.
//  - Only ships actually transiting (inside the vortex script, or leaving through the gate) belong there.
//  - Anything else that stays more than gateLaneGrace seconds is moved out to the holding ring, beside the approach lane.
//    A pilot who is staging or flying the gate autopilot gets the lane at once, and the lane then reaches further out.
//  - A mission escort ward on its route is not a stray (until a pilot stages for the gate; mission-scenarios.mjs then sends it to the holding ring): its authored stop may sit on the gate axis (1.2 Mind War, 2026-12-03: the lane cleared the
//    ferry to the holding ring and its route pulled it back, for ever). The mission owns it, and it leaves by its own gate run (ward-gate.mjs).
//  - Inside the throat the vortex carries NPCs through each other and the pilot: NPC-to-NPC and NPC-to-pilot contacts are
//    skipped (flight-collisions.mjs), so nothing can wall off a jump.
// One system-wide rule applied to every NPC, whatever spawned it: no per-mission or per-fleet code.
export const throatRadius=gateThroatRadius;
export const throatDepth=capitalStageDistance+70;// keep capital staging inside the contact-free lane
export const throatTail=60;
export const approachDepth=gateApproachDistance+520;// the longer lane kept clear for a pilot who is on approach
export const holdingRadius=620;// the loose queue sits this far off the gate axis
export const holdingDepth=gateApproachDistance-40;// and this far short of the gate
export const gateLaneGrace=4;// seconds a stray may sit in the throat before it is moved
export const pilotYieldGrace=1;
const pushSpeed=110*gateScale;

export function inThroat(world,ship,depth=throatDepth){
  const g=world.gate;
  if(!g)return false;
  const l=gateLocal(g,ship);// the throat runs along the gate's own axis, whichever way it faces
  return Math.hypot(l.x,l.y)<=throatRadius && l.z>=-depth && l.z<=throatTail;
}
// A ship the gate script owns: it is in the vortex, leaving by the gate or retired to it.
// A withdrawing ship counts only once it is actually in the vortex ('transit'); one still approaching or waiting is a stray like any other
// (owner report 2026-11-27: a withdrawing raider sat stationary in the throat and blocked the jump).
const transiting=(ship,world)=>!!(ship.inTransit || ship.jump || ship.gateTransit || ship.retreating || ship.missionRetiring || ship.withdrawal==='transit' || ship.fleetFaction || (isEscortWard(ship) && !pilotOnApproach(world)));// fleet members fly the gate script themselves (one wave at a time, see faction-fleet.mjs)
// Only a ship attacking a pilot is excused the clear-out. One fighting another NPC (npcTarget) is not: a frontier skirmish
// used to hold a ship in the throat for ~11 s (review SIM-9), and the lane is never held.
const fighting=ship=>!!ship.aggressor;
// Under its own power and closing on the gate (a smuggler running for it): it is using the lane, not parked in it.
function headingThrough(world,ship){
  const g=world.gate,dx=g.x-ship.x,dy=g.y-ship.y,dz=g.z-ship.z,distance=Math.hypot(dx,dy,dz)||1;
  const speed=Math.hypot(ship.vx ?? 0,ship.vy ?? 0,ship.vz ?? 0),push=ship.gatePush;
  // A velocity left over from the lane's own push is not the ship's own power.
  if(push && push[0]===ship.vx && push[1]===ship.vy && push[2]===ship.vz)return false;
  return speed>=8 && ((ship.vx ?? 0)*dx+(ship.vy ?? 0)*dy+(ship.vz ?? 0)*dz)/distance>speed*.5;
}

// True for a ship that belongs in the throat right now.
export const usingLane=(world,ship)=>transiting(ship,world) || headingThrough(world,ship);

// Where a ship waits: on the holding ring, at the bearing it already has from the axis (a spread by id when it sits dead centre).
export function holdingSpot(world,ship){
  const g=world.gate;
  const l=gateLocal(g,ship);
  let dx=l.x,dy=l.y,r=Math.hypot(dx,dy);
  if(r<1){
    let h=0;for(const ch of String(ship.id))h=(h*31+ch.charCodeAt(0))>>>0;
    const a=(h%360)*Math.PI/180;dx=Math.cos(a);dy=Math.sin(a);r=1;
  }
  // Preserve authored horizontal stops. The old vertical radius (310 m)
  // would put a ship above or below the axis back inside the wider lane.
  return gatePoint(g,dx/r*holdingRadius,dy/r*Math.max(holdingRadius*.5,throatRadius+70),-holdingDepth);
}

export function pilotOnApproach(world){
  for(const pilot of world.pilots.values())if(pilot.gateStage && !pilot.jump)return true;
  return false;
}

// `ships` are the NPC contacts of the world. Run once per tick, before collisions.
export function stepGateLane(world,ships,dt,starts){
  if(!world.gate)return;
  const yielding=pilotOnApproach(world),depth=yielding?approachDepth:throatDepth,grace=yielding?pilotYieldGrace:gateLaneGrace;
  for(const ship of ships){
    if(ship.destroyed || ship.docked || transiting(ship,world) || !inThroat(world,ship,depth) || headingThrough(world,ship)){ship.throatSeconds=0;continue;}
    ship.throatSeconds=(ship.throatSeconds ?? 0)+dt;
    if(ship.throatSeconds<=grace || (fighting(ship) && !yielding))continue;
    // Clearance owns lateral movement for this tick. Otherwise a route or withdrawal pulling inward can cancel almost all
    // of the outward push, leaving the ship in the throat indefinitely. Preserve longitudinal progress and swept starts.
    const start=starts?.get(ship.id);
    if(start){const back=gateLocal(world.gate,start),here=gateLocal(world.gate,ship),held=gatePoint(world.gate,back.x,back.y,here.z);ship.x=held.x;ship.y=held.y;ship.z=held.z;}
    const spot=gateLocal(world.gate,holdingSpot(world,ship)),at=gateLocal(world.gate,ship),dx=spot.x-at.x,dy=spot.y-at.y,dz=spot.z-at.z,distance=Math.hypot(dx,dy,dz)||1;
    // Straight out sideways first; the depth follows once it is clear of the axis.
    const lateral=Math.hypot(at.x,at.y),step=Math.min(distance,pushSpeed*dt);
    const k=lateral<throatRadius+40?Math.hypot(dx,dy)||1:distance;
    const mx=lateral<throatRadius+40?dx/k:dx/distance,my=lateral<throatRadius+40?dy/k:dy/distance,mz=lateral<throatRadius+40?0:dz/distance;
    const before={x:ship.x,y:ship.y,z:ship.z};
    const move=gateDir(world.gate,mx*step,my*step,mz*step);
    ship.x+=move.x;ship.y+=move.y;ship.z+=move.z;
    if(dt>0){ship.vx=(ship.x-before.x)/dt;ship.vy=(ship.y-before.y)/dt;ship.vz=(ship.z-before.z)/dt;ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);ship.gatePush=[ship.vx,ship.vy,ship.vz];}
    ship.gateYielded=(ship.gateYielded ?? 0)+1;
  }
}
