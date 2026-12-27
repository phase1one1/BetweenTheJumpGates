// NPC flight performance (owner decision 2026-11-29). An NPC's top speed, acceleration and turn rates come from its hull, exactly as
// a player's do: driveCapability (outfit-performance.mjs) at the NPC default allocation, on
//   - the player drive of the hull when it is also a player hull (Sentri, Frazi, Nial, White Star, Kestrel ...), or the player hull
//     named by `like` in content/systems/npc-hull-performance.json (the Starfury flies like the Kestrel), or
//   - the hull's own drive data in that file (every NPC-only hull, and any hull listed there explicitly, which wins over a player
//     drive of the same id: the Shadow fighter), in the same format as a player drive.
// No global speed number exists for NPCs. Balance lives in the AI control layer: each behaviour asks for a throttle FRACTION of the
// ship's maximum (npc-tactics.json "throttle") and the crew tier scales it (npc-captains.json "throttle" and "turn").
// The movers here are kinematic, not the full player physics: velocity changes no faster than the rated acceleration, speed never
// passes the limit, and the nose slews at the yaw and pitch limits.
import {driveCapability} from './outfit-performance.mjs';
import {eliteThrustFactor} from './elite-weapon-runtime.mjs';
import {planetDetour} from './planet-flight.mjs';
import {fleetWaypoint} from './fleet-clearance.mjs';
import {NPC_ALLOCATION,npcDrive} from './npc-energy.mjs';
import {flightLoadouts} from './flight-content.mjs';
import {captainTiers} from './npc-captains.mjs';
import {engineFactor} from './capital-parts.mjs';
import hullData from '../../content/systems/npc-hull-performance.json' with {type:'json'};
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};

const cache=new Map();
let playerDrives;
// A newly commandable hull must keep its original drive source on NPCs.
const playerDrive=hullId=>(playerDrives??=new Map(flightLoadouts.filter(fit=>!fit.fleetFit).map(fit=>[fit.hullId,fit.drive]).reverse())).get(hullId);

/** {speedLimit,ratedAcceleration,yawLimit,pitchLimit,rollLimit,source} for a hull id, at the NPC allocation. Unknown hulls fly like the Meridian. */
export function hullPerformance(hullId){
  let found=cache.get(hullId);
  if(found)return found;
  const own=hullData.hulls[hullId],like=hullData.like[hullId];
  const player=playerDrive(hullId);
  // An explicit NPC entry wins over a player drive of the same hull id: the NPC Shadow fighter keeps its tuned numbers after a player
  // Shadow fighter was added (2026-12-11; the player version is tuned to match the Vorlon fighter). Same function, the NPC's own numbers.
  const drive=own?{...npcDrive(hullId),...own}:player ?? playerDrive(like) ?? playerDrive('meridian');
  const capability=driveCapability(NPC_ALLOCATION,drive);
  found=Object.freeze({hullId,speedLimit:capability.speedLimit,ratedAcceleration:capability.ratedAcceleration,yawLimit:capability.yawLimit,
    pitchLimit:capability.pitchLimit,rollLimit:capability.rollLimit,loadedMassKg:drive.loadedMassKg,source:own?'npc hull data':player?'player hull':like?'like '+like:'meridian fallback'});
  cache.set(hullId,found);
  return found;
}

/** Crew factors from the captain tier (throttle and turn scale what the ship uses, cooldown scales its gun cycle). Unrated crews count as standard. */
export function crewFactors(craft){
  const tier=captainTiers[craft?.captainTier] ?? captainTiers.standard;
  return {throttle:tier.throttle ?? 1,turn:tier.turn ?? 1,cooldown:tier.cooldown ?? 1};
}

/** The throttle fraction (of the ship's maximum) an AI behaviour asks for: cruise, route, closing, chase, standoff, attackRun, breakOff. */
export const behaviourThrottle=name=>npcTactics.throttle[name];

/** What this ship can do right now: hull limits with the crew's turn factor, and the crew's throttle ceiling (use throttle*crewThrottle*speedLimit). */
export function npcLimits(craft){
  const performance=hullPerformance(craft.hullId),crew=crewFactors(craft);
  const engines=engineFactor(craft);// a capital ship with its engines shot out (capital-parts.mjs)
  return {speedLimit:performance.speedLimit*engines,accel:performance.ratedAcceleration*eliteThrustFactor(craft)*engines,yaw:performance.yawLimit*crew.turn*engines,pitch:performance.pitchLimit*crew.turn*engines,crewThrottle:crew.throttle};
}
/** Speed (m/s) a behaviour asks for: its throttle fraction x the crew throttle x the ship's speed limit. */
export const behaviourSpeed=(craft,name)=>{const limits=npcLimits(craft);return limits.speedLimit*Math.min(1,limits.crewThrottle*behaviourThrottle(name));};

/** The fastest speed from which a ship with this acceleration can still stop within the distance (with a little margin). */
export const brakingSpeed=(accel,distance)=>Math.sqrt(2*accel*.8*Math.max(0,distance));
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

/** Moves the craft one tick toward a desired velocity {x,y,z} (m/s): the velocity changes by at most the ship's acceleration and its speed never passes the speed limit. */
export function steerVelocity(craft,desired,dt,limits=npcLimits(craft)){
  const have={x:Number.isFinite(craft.vx)?craft.vx:0,y:Number.isFinite(craft.vy)?craft.vy:0,z:Number.isFinite(craft.vz)?craft.vz:0};
  const change=[desired.x-have.x,desired.y-have.y,desired.z-have.z],size=Math.hypot(...change),room=limits.accel*dt,k=size>room&&size>0?room/size:1;
  let vx=have.x+change[0]*k,vy=have.y+change[1]*k,vz=have.z+change[2]*k;
  const speed=Math.hypot(vx,vy,vz);
  if(speed>limits.speedLimit){const f=limits.speedLimit/speed;vx*=f;vy*=f;vz*=f;}
  craft.x+=vx*dt;craft.y+=vy*dt;craft.z+=vz*dt;
  craft.vx=vx;craft.vy=vy;craft.vz=vz;craft.speed=Math.hypot(vx,vy,vz);
  return craft.speed;
}

/** Turns the nose toward the direction (gx,gy,gz) at no more than the ship's yaw and pitch limits. A ship with no heading yet takes it at once. */
export function slewFacing(craft,gx,gy,gz,dt,limits=npcLimits(craft)){
  const flat=Math.hypot(gx,gz),goalYaw=Math.atan2(gx,gz),goalPitch=Math.atan2(gy,flat);
  if(!Number.isFinite(craft.yaw)||!Number.isFinite(craft.pitch)){craft.yaw=goalYaw;craft.pitch=goalPitch;return;}
  const yawStep=limits.yaw*dt,pitchStep=limits.pitch*dt;
  if(flat>1e-6)craft.yaw=wrap(craft.yaw+clamp(wrap(goalYaw-craft.yaw),-yawStep,yawStep));
  craft.pitch+=clamp(goalPitch-craft.pitch,-pitchStep,pitchStep);
}

/** A standing ship keeps its bow on the nearest of these pilots, within `range` metres (the spawn field `watches`). */
export function watchNearest(craft,pilots,dt,range=2500){
  let best=null,near=range;
  for(const pilot of pilots){const away=Math.hypot(pilot.x-craft.x,pilot.y-craft.y,pilot.z-craft.z);if(away>1&&away<=near){near=away;best=pilot;}}
  if(best)slewFacing(craft,best.x-craft.x,best.y-craft.y,best.z-craft.z,dt);
}

/** Scripted movement toward a point at a requested speed, still bounded by the ship (speed limit, acceleration; `accel` lowers it). Returns the distance to the point before the move. */
export function flyToward(craft,destination,requestedSpeed,dt,{face=true,avoidPlanet=false,world,collisionTarget,formationAnchor,accel=Infinity}={}){
  const own=npcLimits(craft),limits=accel<own.accel?{...own,accel}:own,dx=destination[0]-craft.x,dy=destination[1]-craft.y,dz=destination[2]-craft.z,distance=Math.hypot(dx,dy,dz);
  if(!(dt>0)||!(distance>0)&&!formationAnchor)return distance;
  // A line through the planet is flown round it: head for the tangent waypoint, braking for the real destination (planets are solid).
  const goal={x:destination[0],y:destination[1],z:destination[2]};
  const aroundPlanet=avoidPlanet?planetDetour(craft,goal,160,Array.isArray(avoidPlanet)?avoidPlanet:undefined):null;
  const detour=fleetWaypoint(world,craft,aroundPlanet??goal,collisionTarget);
  if(detour!==goal){
    const ex=detour.x-craft.x,ey=detour.y-craft.y,ez=detour.z-craft.z,leg=Math.hypot(ex,ey,ez)||1;
    const speed=Math.min(Math.max(0,requestedSpeed),limits.speedLimit),reach=Math.min(speed,brakingSpeed(limits.accel,detour.hold?leg:distance));
    steerVelocity(craft,{x:ex*reach/leg,y:ey*reach/leg,z:ez*reach/leg},dt,limits);
    if(face)slewFacing(craft,ex,ey,ez,dt,limits);
    return distance;
  }
  if(formationAnchor){
    // Brake relative to the moving slot. Ease out the correction as we settle
    // alongside, retaining the anchor's velocity even at zero separation.
    const k=distance>0?Math.min(1,1/dt,brakingSpeed(limits.accel,distance)/distance):0;
    const x=(formationAnchor.vx??0)+dx*k,y=(formationAnchor.vy??0)+dy*k,z=(formationAnchor.vz??0)+dz*k;
    const magnitude=Math.hypot(x,y,z),scale=Math.min(1,requestedSpeed/Math.max(1,magnitude));
    steerVelocity(craft,{x:x*scale,y:y*scale,z:z*scale},dt,limits);
    if(face&&magnitude>1)slewFacing(craft,x,y,z,dt,limits);
    return distance;
  }
  // Brake in time: the speed from which the ship's own deceleration stops it on the point (v2 = 2 a d), so it arrives instead of overshooting.
  const speed=Math.min(Math.max(0,requestedSpeed),limits.speedLimit),reach=Math.min(speed,distance/dt,brakingSpeed(limits.accel,distance)),
    k=reach/distance;
  steerVelocity(craft,{x:dx*k,y:dy*k,z:dz*k},dt,limits);
  // Never pass the point: a ship about to arrive stops on it.
  const along=dx*(destination[0]-craft.x)+dy*(destination[1]-craft.y)+dz*(destination[2]-craft.z);
  if(along<0){craft.x=destination[0];craft.y=destination[1];craft.z=destination[2];}
  if(face)slewFacing(craft,dx,dy,dz,dt,limits);
  return distance;
}
