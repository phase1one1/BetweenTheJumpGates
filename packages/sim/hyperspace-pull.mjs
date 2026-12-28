import content from '../../content/systems/hyperspace.json' with {type:'json'};

// Hyperspace is flown like normal space. The beam adds two things to the ordinary flight step (owner 2026-12-04): inside the pull
// radius a lateral spring toward the beam line, and a carry along it toward the next orb that brings the ship to the route's beam
// cruise speed. Both are added to the ship after its own motion, so the pilot resists them: brake and the pull is off, thrust astern
// and the carry fades, thrust or strafe away faster than the spring and the ship leaves. Outside the radius there is no pull at all.
// The sim and the client prediction both call applyBeamPull, so they cannot drift apart.

export const pullContent=content.lane.pull;
export const zonesContent=content.zones;
const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));

// The pull radius is the same for every ship (owner 2026-12-05: "use a flat 150 m"): a better drive or a storm no longer widens or narrows it.
// The lock range argument is kept so callers need not change.
export function pullRadiusOf(_lockRange) {
  return pullContent.radiusM;
}

/**
 * Move `ship` ({x,y,z,vz}, lane metres) by one tick of beam pull. `input` is the pilot's controls; `endM` is the along-beam distance
 * of the exit this ship is flying to (the beam stops there); `forced` is a run with no pilot (the hop skip): full pull, `cruiseMult` speed.
 * Returns the carry speed added (m/s).
 */
export function applyBeamPull(ship,input,dt,{radiusM,cruiseMps,endM,forced=false,cruiseMult=1}) {
  const beyond=ship.z-clamp(ship.z,0,endM);
  const off=Math.hypot(ship.x,ship.y,beyond);
  if(!forced && !(off<radiusM))return 0;
  // A ship that thrusts with its nose off the beam's line is leaving it, or flying back along it: the beam lets go at once.
  if(!forced && input?.thrust>0 && Math.cos(ship.yaw ?? 0)*Math.cos(ship.pitch ?? 0)<pullContent.letGoCos)return 0;
  const near=forced?1:1-off/radiusM;
  const thrust=input?.thrust ?? 0;
  const resist=forced?1:input?.brake===true?0:clamp(1+Math.min(0,thrust),0,1);
  if(!(resist>0))return 0;
  const side=Math.hypot(ship.x,ship.y);
  if(side>1e-6) {
    const speed=Math.min(pullContent.lateralMaxMps*near,pullContent.lateralGainPerS*side)*resist;
    const move=Math.min(side,speed*dt);
    ship.x-=ship.x/side*move;ship.y-=ship.y/side*move;
  }
  if(ship.z>=endM && !forced)return 0;
  const weight=clamp(near/pullContent.carryRampFraction,0,1)*resist;
  const carry=Math.max(0,cruiseMps*cruiseMult*weight-(ship.vz ?? 0));
  ship.z+=carry*dt;
  return carry;
}

// --- Flying with a wingmate (hyperspace-wing.mjs) ----------------------------------------------------------------------------

export const wingFlight=content.wing;
const turnTo=(from,to,most)=>{const d=Math.atan2(Math.sin(to-from),Math.cos(to-from));return from+clamp(d,-most,most);};
/**
 * Carry `ship` (lane metres) one tick toward `lead` ({x,y,z,vx,vy,vz,yaw,pitch,order}). A wingmate under way is flown beside, `besideM` off; one that
 * has stopped or works at a wreck is left `holdM` of room. The speed eases in and out, so the ship neither jumps nor overshoots.
 */
export function applyWingFlight(ship,lead,dt) {
  const w=wingFlight,pace=Math.hypot(lead.vx,lead.vy,lead.vz),moving=clamp((pace-w.slowMps[0])/(w.slowMps[1]-w.slowMps[0]),0,1);
  const angle=lead.order*2.4,dx=lead.x+Math.cos(angle)*w.besideM*moving-ship.x,dy=lead.y+Math.sin(angle)*w.besideM*moving-ship.y,dz=lead.z-ship.z;
  const away=Math.hypot(dx,dy,dz),speed=Math.min(w.maxMps,w.gainPerS*Math.max(0,away-w.holdM*(1-moving))),k=away>1e-6?speed/away:0,ease=Math.min(1,w.easePerS*dt);
  ship.vx+=(dx*k+lead.vx*moving-ship.vx)*ease;ship.vy+=(dy*k+lead.vy*moving-ship.vy)*ease;ship.vz+=(dz*k+lead.vz*moving-ship.vz)*ease;
  ship.x+=ship.vx*dt;ship.y+=ship.vy*dt;ship.z+=ship.vz*dt;ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
  // Far off the nose points where the ship is going; close by it turns the way the wingmate faces, or at a wingmate that is holding.
  const far=away>600 || !moving,yaw=far?Math.atan2(dx,dz):lead.yaw ?? 0,pitch=far?Math.atan2(dy,Math.hypot(dx,dz)):lead.pitch ?? 0,most=w.turnPerS*dt;
  ship.yaw=turnTo(ship.yaw ?? 0,yaw,most);ship.pitch=turnTo(ship.pitch ?? 0,pitch,most);ship.roll=turnTo(ship.roll ?? 0,0,most);
}
/** Back to a speed the ship can fly by itself, when the pilot takes the helm or a fight begins. */
export function settleShip(ship) {
  if(!ship)return;
  const speed=Math.hypot(ship.vx,ship.vy,ship.vz),k=speed>wingFlight.settleMps?wingFlight.settleMps/speed:1;
  ship.vx*=k;ship.vy*=k;ship.vz*=k;ship.speed=speed*k;
}

// --- Zones (distance from the nearest reference: the beam today, the pilot's own nav beacons in phase B) --------------------

export const zoneIds=['clear','fading','lost','edge'];
const zoneNames={clear:'Clear',fading:'Fading',lost:'Lost',edge:'Edge'};
const zoneBounds=[content.zones.clearM,content.zones.fadingM,content.zones.lostM,content.zones.edgeM];

// The outer limit past which the ship is thrown out. `scale` shrinks every radius (storms).
export const blindExitM=(scale=1)=>content.zones.edgeM*scale;

export function zoneOf(distanceM,scale=1) {
  const d=Number.isFinite(distanceM)?distanceM:0;
  let index=zoneBounds.findIndex(bound=>d<bound*scale);
  const beyond=index<0;
  if(beyond)index=zoneBounds.length-1;
  const id=zoneIds[index];
  return {id,name:zoneNames[id],index,beyond,distanceM:d,outerM:blindExitM(scale),
    radarRange:content.zones.radarRange[id],haze:content.zones.haze[id],
    bounds:zoneBounds.map(bound=>bound*scale)};
}

// The lock range in hyperspace (owner 2026-12-05: 3 km in clear space), one rule for players and NPCs: the clear range times the zone's
// radar factor. A member's zone id is `member.zone`. The sim puts the number on a ship as `hyperLockRangeM` (lock-cap.mjs) while it is
// flown on the lane, so findLock and the NPC launches limit a lock without knowing about zones; normal space has no such field.
export const hyperLockRangeM=member=>content.zones.lockM*(content.zones.radarRange[member?.zone ?? 'clear'] ?? 1)*(member?.eliteCourierMountId ? .9 : 1);
