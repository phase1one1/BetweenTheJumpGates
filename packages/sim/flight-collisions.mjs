import {shipBoxes} from './ship-boxes.mjs';
import {stationBodies} from './station-bodies.mjs';
import {hullBound} from './compound-sweep.mjs';
import {contact,collisionStrength,isRock} from './collision-contact.mjs';
import {brokenField,debrisBodies} from './broken-planet.mjs';
import {MAX_ASTEROID_SPEED,combatAsteroids} from './outer-asteroids.mjs';
import {rockBroken} from './asteroid-fracture.mjs';
import {admittedTargets} from './space-law.mjs';
import {sweptContact} from './swept-contact.mjs';
import {inThroat} from './gate-lane.mjs';
import {gateChargeSweep} from './jump-timing.mjs';
export {sweptContact,contact,collisionStrength};

const active=ship=>!ship.docked && !ship.jump && !ship.inTransit && !ship.destroyed && !ship.trainingRecoverySeconds && ship.hp!==0 && ship.hull!==0;
const openWithdrawal=ship=>ship.withdrawal==='transit' && ship.gateTime>=gateChargeSweep;
const axes=['x','y','z'];
const SIZE_YIELD=2.5; // an NPC whose hull reach is this many times smaller yields fully in NPC-NPC contact
const GIANT_HULL=1000; // metres from centre to furthest corner
const SHOVE=120; // m/s: a slab of a breaking planet starts out at up to a kilometre a second. It carries a ship before it, but throws it no harder than this
const WEDGE_STEP=20; // m a step
// The two numbers of every contact. closing: how fast the two came together along the normal. correction: how far the end pose lies behind the entry
// plane. `moved`: how far each came in the step.
const approach=(velocity,normal)=>velocity.reduce((sum,value,i)=>sum+value*normal[i],0);
const behindPlane=(hit,movedA,movedB)=>Math.max(0,hit.depth+.015-approach(movedA.map((v,i)=>v-movedB[i]),hit.normal)*(1-hit.time));
// One contact hurts once, for pilots and NPCs alike. A ship held against a hull of many boxes touches it again and again, a fraction of a
// second apart (owner playtest 2026-12-25: a Meridian leaning on a Sharlin drained to nothing in 12 s). Touches of the same two bodies
// belong to one contact until they have been clear of each other this long, and a harder touch adds only what it has over the hardest so far.
export const CONTACT_CLEAR_SECONDS=2;
// What a bump means to the ship is judged by the visit: a pilot who bounces along a destroyer has not come back to ram her. `bumped` stays until he has
// flown clear of her: ALONGSIDE metres between the reach of the two hulls.
const contactMemory=new WeakMap(); // world -> {clock, pairs: Map(pair key -> {until, strength, lost, visit?, bumped?})}; a loaded save starts with none
const ALONGSIDE=100;
const alongside=([pilot,ship],starts)=>starts.has(pilot.id) && starts.has(ship.id) && active(pilot) && active(ship) &&
  Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=hullBound(shipBoxes(pilot))+hullBound(shipBoxes(ship))+ALONGSIDE;
function contactsOf(world,dt,starts) {
  let memory=contactMemory.get(world);
  if(!memory)contactMemory.set(world,memory={clock:0,pairs:new Map()});
  memory.clock+=dt;
  for(const [key,held] of memory.pairs){
    if(held.until>=memory.clock)continue;
    if(held.bumped && alongside(held.visit,starts)){held.strength=0;held.lost={};}
    else memory.pairs.delete(key);
  }
  return memory;
}
function touch(memory,a,b) {
  const key=JSON.stringify([a.id,b.id].sort());
  let held=memory.pairs.get(key);
  if(!held)memory.pairs.set(key,held={strength:0,lost:{}});
  held.until=memory.clock+CONTACT_CLEAR_SECONDS;
  return held;
}
export function captureShipStarts(world,traffic) {
  return new Map([...world.pilots.values(),...world.targets,...traffic].filter(active)
    .map(({id,x,y,z,yaw,pitch,roll})=>[id,{x,y,z,yaw,pitch,roll}]));
}

// A capital hull is a compound of boxes with concave pockets. Pushing a ship out of one box along that pair's shallowest
// axis can leave it inside the next box; the next tick pushes it back, and a ship that keeps thrusting into the hull sits
// wedged there taking impact damage (owner report 2026-11-29). So after the first push, keep separating along the current
// shallowest axis until the end poses are clear, and fall back to a straight push away from the other hull's centre.
export function settleOverlap(a,b,moveBoth,share) {
  const aShare=share,bShare=moveBoth ? 1-share : 0;
  if (!aShare && !bShare) return;
  const move=(normal,distance)=>{
    for (const [i,k] of axes.entries()) {
      a[k]+=normal[i]*distance*aShare;
      if (bShare) b[k]-=normal[i]*distance*bShare;
    }
  };
  const bleed=normal=>{ // drop any speed still driving a into b along this normal
    const into=-axes.reduce((sum,k,i)=>sum+(a['v'+k]-(moveBoth ? b['v'+k] : 0))*normal[i],0);
    if (into>0) for (const [i,k] of axes.entries()) a['v'+k]+=normal[i]*into*aShare;
  };
  for (let pass=0;pass<12;pass++) {
    const again=contact(a,a,b,b);
    if (!again) return;
    move(again.normal,again.depth+.05);
    bleed(again.normal);
  }
  const radial=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)||1;
  const away=axes.map(k=>(a[k]-b[k])/radial);
  if (radial<1e-6) away[1]=1;
  if (b.crust) { // wedged between two slabs: out from between them, a little every step
    if (contact(a,a,b,b)) {move(away,WEDGE_STEP);bleed(away);}
    return;
  }
  const reach=hullBound(shipBoxes(a))+hullBound(shipBoxes(b));
  for (let pass=0;pass<40 && contact(a,a,b,b);pass++) {
    move(away,Math.max(2,reach/40));
    bleed(away);
  }
}

// A mission ship moves before the tick's start poses are taken, so its distance this tick reads ~0: two of a size that touch side by side
// lose their speed every tick and crawl. Ships marked keepsWay (mission-lure.mjs) keep the way their own helms gave them.
const ownWay=ship=>ship.keepsWay && !ship.disabled && axes.every(k=>Number.isFinite(ship['v'+k])) ? axes.map(k=>ship['v'+k]) : null;

function resolvePair(world,a,b,starts,b0,dt,damage,npcContact,memory) {
  if (!active(a) || !active(b)) return;
  const a0=starts.get(a.id);
  if (!a0) return;
  const hit=contact(a0,a,b0,b);
  if(!hit) return;
  if(npcContact && isRock(b) && hullBound(shipBoxes(a))>GIANT_HULL)return; // the size rule below, for rocks: a belt stone does not stop a hull kilometres long
  const {normal}=hit;
  const peer=world.pilots.get(b.id)===b;
  const velocityA=axes.map(k=>npcContact ? (a[k]-a0[k])/dt : a['v'+k]);
  const movedB=hit.carry ?? axes.map(k=>b[k]-b0[k]); // the crust of a broken planet moves piece by piece
  const velocityB=axes.map((k,i)=>peer ? b['v'+k] : movedB[i]/dt);
  const approachA=-approach(velocityA,normal),approachB=Math.min(b.debris ? SHOVE : Infinity,approach(velocityB,normal));
  const closing=Math.max(0,approachA+approachB);
  // Project the end positions back onto the entry-side contact plane. Preserve
  // tangential motion. Pilots yield to scripted traffic and solid scenery.
  const correction=behindPlane(hit,axes.map(k=>a[k]-a0[k]),movedB);
  const moveBoth=peer || (npcContact && !isRock(b));
  let share=moveBoth ? .5 : 1;
  // A small ship never shoves a hull far larger than itself (owner playtest 2026-12-06, 2.3: a Starfury wedged on the Narn cruiser
  // dragged the ward's speed down to a crawl). The big hull keeps its course and speed; the small ship takes the whole push.
  if (moveBoth && npcContact) {
    const reachA=hullBound(shipBoxes(a)),reachB=hullBound(shipBoxes(b));
    if (reachB>=reachA*SIZE_YIELD) share=1;
    else if (reachA>=reachB*SIZE_YIELD) share=0;
  }
  // A disabled fighter still yields to a much larger hull. Honor its drift only between comparable ships.
  if (moveBoth && share===.5 && a.disabled!==b.disabled) share=a.disabled ? 0 : b.disabled ? 1 : share;
  const wayA=npcContact && share>0 && share<1 ? ownWay(a) : null,wayB=wayA && ownWay(b);
  for (const [i,k] of axes.entries()) {
    // A ship that does not yield keeps its own velocity. Scripted ships move before the tick's start poses are taken, so a
    // position-derived velocity would read ~0 and stall a ward (owner playtest 2026-12-06).
    a[k]+=normal[i]*correction*share;
    if (share>0 || !npcContact) a['v'+k]=velocityA[i]+normal[i]*closing*1.18*share;
    if (moveBoth) {
      b[k]-=normal[i]*correction*(1-share);
      if (share<1 || !npcContact) b['v'+k]=velocityB[i]-normal[i]*closing*1.18*(1-share);
    }
  }
  if (wayA && wayB) {
    // Only the part of each course that drives them together is lost.
    const into=Math.max(0,axes.reduce((sum,k,i)=>sum+(wayB[i]-wayA[i])*normal[i],0));
    for (const [i,k] of axes.entries()) {a['v'+k]=wayA[i]+normal[i]*into*share;b['v'+k]=wayB[i]-normal[i]*into*(1-share);}
  }
  // A rotation can put another component through the surface after the first touch. The hull then pushes the ship clear and the turn
  // stands: undoing the turn left a ship that thrust into a hollow of the station unable to steer out of it.
  settleOverlap(a,b,moveBoth,share);
  a.speed=Math.hypot(a.vx,a.vy,a.vz);
  if (moveBoth) b.speed=Math.hypot(b.vx,b.vy,b.vz);
  if (npcContact) {
    a.rejoiningAfterContact=true;
    if (moveBoth) b.rejoiningAfterContact=true;
  }
  const held=touch(memory,a,b);
  if (closing<2) return;
  const shipImpact=starts.has(b.id);
  const impact=collisionStrength(closing,shipImpact);
  const strength=Math.max(0,impact-held.strength);
  held.strength=Math.max(held.strength,impact);
  const hurt=(ship,other,mode,rammed)=>{
    const lost=damage(world,ship,strength,other,mode,rammed,held.lost[ship.id] ?? 0,!!held.bumped);
    held.lost[ship.id]=(held.lost[ship.id] ?? 0)+(lost || 0);
    return lost;
  };
  // Physical separation applies to every contact. Hull damage between pilots
  // requires a current duel and follows the same impact curve as NPC collisions.
  const modeA=peer && strength && admittedTargets(world,a)[b.id]?.mode;
  const modeB=peer && strength && admittedTargets(world,b)[a.id]?.mode;
  const damageToB=strength && (!peer || modeA) && Number.isFinite(b.armor) && Number.isFinite(b.shield) ? hurt(b,a,modeA,approachA>=approachB) : 0;
  const damageToA=strength && (!peer || modeB) ? hurt(a,b,modeB,approachB>=approachA) : 0;
  if(damageToB>0 && !peer && shipImpact && world.pilots.get(a.id)===a){held.bumped=true;held.visit=[a,b];}
  // What a bump took off a mission's ship: nobody fired on it (mission-outcomes.mjs).
  if(b.missionGroup&&damageToB>0)b.scraped=(b.scraped??0)+damageToB;
  a.lastCollision={tick:world.tick,name:b.name ?? 'Asteroid',closingSpeed:Math.round(closing),damage:damageToA};
  if (moveBoth) b.lastCollision={tick:world.tick,name:a.name,closingSpeed:Math.round(closing),damage:damageToB};
}

/** The same contact for a ship that a client flies ahead of the server (flight-motion.mjs): it stops at the debris of a broken planet. No harm is done here. */
export function holdAtDebris(view,ship,start) {
  if(!brokenField(view,ship.id))return;
  const moved=axes.map(k=>ship[k]-start[k]),mid={x:(ship.x+start.x)/2,y:(ship.y+start.y)/2,z:(ship.z+start.z)/2};
  for(const body of debrisBodies(view,ship.id,mid,Math.hypot(...moved)/2+hullBound(shipBoxes(ship)))) {
    const hit=contact(start,ship,body,body);
    if(!hit)continue;
    const {normal}=hit,closing=Math.max(0,-approach(axes.map(k=>ship['v'+k]),normal)),correction=behindPlane(hit,axes.map(k=>ship[k]-start[k]),[0,0,0]);
    for(const [i,k] of axes.entries()){ship[k]+=normal[i]*correction;ship['v'+k]+=normal[i]*closing*1.18;}
    settleOverlap(ship,body,false,1);
    ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
  }
}

// NPC ships move kinematically along their routes and pursuits. A giant asteroid is solid cover that none of those paths
// plan around, so a ship that would enter one is slid out along its surface and flies on round it: it never sticks or
// passes through, and it takes no collision damage from the giant.
function slideOffGiants(world,ship) {
  if(!Number.isFinite(ship.x))return;
  const clear=hullBound(shipBoxes(ship))+30;
  for(const giant of combatAsteroids(world,ship,clear,world.tick,true)) {
    if(rockBroken(world,giant))continue;
    const dx=ship.x-giant.x,dy=ship.y-giant.y,dz=ship.z-giant.z,distance=Math.hypot(dx,dy,dz),limit=giant.radius+clear;
    if(distance>=limit)continue;
    const k=distance>1e-6 ? limit/distance : 0;
    ship.x=giant.x+(k?dx*k:limit);ship.y=giant.y+dy*k;ship.z=giant.z+dz*k;
  }
}

// Sweep one axis of the whole tick, including both end poses. Sort
// each shortlist by original contact index to keep simultaneous impacts stable.
export function sweptNeighbours(contacts,starts,bounds,axis='x'){
  const intervals=contacts.map((ship,i)=>{
    const start=starts.get(ship.id),r=bounds[i]+1e-6;
    return {i,min:Math.min(start[axis],ship[axis])-r,max:Math.max(start[axis],ship[axis])+r};
  }).sort((a,b)=>a.min-b.min);
  const lists=new Array(contacts.length);
  for(let i=0;i<intervals.length;i++){
    const a=intervals[i];
    for(let j=i+1;j<intervals.length;j++){
      const b=intervals[j];
      if(b.min>a.max)break;
      (lists[Math.min(a.i,b.i)]??=[]).push(Math.max(a.i,b.i));
    }
  }
  for(const list of lists)if(list?.length>1)list.sort((a,b)=>a-b);
  return lists;
}

export function resolveShipCollisions(world,traffic,starts,dt,damage) {
  const pilots=[...world.pilots.values()].filter(p=>starts.has(p.id) && active(p));
  const contacts=[...world.targets,...traffic].filter(p=>starts.has(p.id) && active(p));
  for(const ship of contacts)slideOffGiants(world,ship);
  const pairs=[];
  const memory=contactsOf(world,dt,starts);
  const contactSet=new Set(contacts);
  const bounds=contacts.map(ship=>hullBound(shipBoxes(ship)));
  const boundOf=new Map(contacts.map((ship,index)=>[ship,bounds[index]])); // each hull's bound is worked out once per pass
  const hullReach=ship=>{let bound=boundOf.get(ship);if(bound===undefined){bound=hullBound(shipBoxes(ship));boundOf.set(ship,bound);}return bound;};
  function queueContact(a,b,b0,npcContact) {
    const hit=contact(starts.get(a.id),a,b0,b);
    if (!hit) return;
    pairs.push({a,b,b0,time:hit.time,npcContact});
  }
  const neighbours=contacts.length>=32?sweptNeighbours(contacts,starts,bounds):null;
  for (let i=0;i<contacts.length;i++) {
    const a=contacts[i],start=starts.get(a.id);
    const list=neighbours?.[i],count=neighbours?(list?.length??0):contacts.length-i-1;
    for (let k=0;k<count;k++) {
      const j=list?list[k]:i+k+1;
      const b=contacts[j],b0=starts.get(b.id);
      if (!Number.isFinite(sweptContact(start,a,b0,b,bounds[i]+bounds[j]))) continue;
      if(a.missionGateRun&&b.missionGateRun)continue;// a convoy runs into the gate together, from outside the throat to one point (ward-gate.mjs)
      const throatA=inThroat(world,a),throatB=inThroat(world,b);
      // Fleet formations remain solid on approach, but the open withdrawal vortex carries ships through contacts.
      if ((throatA && openWithdrawal(a)) || (throatB && openWithdrawal(b)) ||
          ((throatA || throatB) && !(a.fleetFaction && b.fleetFaction))) continue;
      queueContact(a,b,b0,true);
    }
  }
  const scenery=pilots.length ? stationBodies(world) : [];
  for (const [i,a] of pilots.entries()) {
    for (const b of [...pilots.slice(i+1),...contacts,...scenery]) {
      if (contactSet.has(b) && inThroat(world,b)) continue; // NPC inside the throat never touches a pilot
      queueContact(a,b,starts.get(b.id) ?? b,false);
    }
  }
  for (const a of [...pilots,...contacts]) {
    const start=starts.get(a.id);
    const mid={x:(a.x+start.x)/2,y:(a.y+start.y)/2,z:(a.z+start.z)/2};
    const reach=Math.hypot(mid.x-start.x,mid.y-start.y,mid.z-start.z)+hullReach(a)+MAX_ASTEROID_SPEED*dt;
    for (const b of debrisBodies(world,world.pilots.has(a.id) ? a.id : undefined,mid,reach))queueContact(a,b,b.crust ? b.crust.field.before ? {x:b.x,y:b.y,z:b.z} : b : b.before ?? b,!world.pilots.has(a.id));
    for (const b of combatAsteroids(world,mid,reach)) {
      if(rockBroken(world,b))continue;
      const b0=b.vx!==undefined ? {x:b.x-b.vx*dt,y:b.y-b.vy*dt,z:b.z-b.vz*dt} : b;
      queueContact(a,b,b0,!world.pilots.has(a.id));
    }
  }
  pairs.sort((first,second)=>first.time-second.time);
  for (const {a,b,b0,npcContact} of pairs) resolvePair(world,a,b,starts,b0,dt,damage,npcContact,memory);
}
