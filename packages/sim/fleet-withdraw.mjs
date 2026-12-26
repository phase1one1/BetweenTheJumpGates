// How a fleet leaves a system: one that lost its battle, a raid that has struck, a fleet whose work is done, a patrol whose navy lost the system.
// It draws away from the enemy first. A warship with jump engines then opens a jump point where it is and takes its escorts through; a fleet
// without one uses the jumpgate, and stays away while enemy warships are there. Until it is gone it is still the enemy of whoever is
// in reach: they may fire on it, and it answers (fleet-rivals.mjs, `coversRetreat`).
//
// `wave.exit` is plain saved data: `age` (seconds since the order), `queue` (waits its turn at the gate, gate-withdrawal.mjs, instead of flying to
// the mouth) and `quiet` (a battle called off: nobody fires any more). A ship on its way out has `withdrawal`: 'jump' (its own point or its
// leader's), 'run' (not yet on its way to the gate), 'approach' and 'transit' (the gate queue); or `retreating` (flying to the gate mouth).
import {shipSpeedScale} from './ship-speed.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {fleetWaypoint} from './fleet-clearance.mjs';
import {activeFleetContacts,fleetFits} from './fleet-roster.mjs';
import {opposingFactions} from './faction-war.mjs';
import {behaviourSpeed,flyToward} from './npc-performance.mjs';
import {inProtectedSpace} from './navy-carriers.mjs';
import {opensJumpPoint} from './mission-transit.mjs';
import {departureSlots,openSharedDeparture} from './mission-shared-point.mjs';
import {OPEN_SECONDS,stepMissionVortex} from './jump-fx.mjs';
import {clearBay} from './carrier-deck.mjs';

export const clearOfEnemy=1500;      // m: a warship opens its jump point once no enemy warship is closer
export const breakSeconds=6;         // the least time a fleet flies away before it opens a point or turns for the gate
export const jumpPatience=25;        // s: a warship that cannot shake its pursuers jumps anyway
const shelterPatience=45;            // s: the same inside port or gate protection, which it tries to leave first
export const gateGuard=3000;         // m: enemy warships this close to the gate keep a leaving fleet away from it
export const gatePatience=90;        // s: after which it goes to the gate all the same
const standoff=3500;                 // m: waiting for the gate, it keeps this far from any enemy warship
const escortReach=2500,boardReach=200,lastCall=400,maxEscorts=8;
const answerSeconds=8;                // s: how long a leaving ship keeps after a pilot who hit it

const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const afloat=craft=>!craft.destroyed&&!craft.disabled&&!craft.departed&&!(craft.hull<=0);

// A retreat keeps clear of port and station protection: when the straight leg to the gate crosses a site's
// protection sphere, the ship aims at a waypoint just outside it, on the side it is already on. Stateless, so it
// is re-planned every tick and stays deterministic.
export const retreatClearance=170,retreatDetour=230;
export function retreatAim(world,from,goal){
  let aim=goal,best=Infinity;
  const dx=goal.x-from.x,dy=goal.y-from.y,dz=goal.z-from.z,len2=dx*dx+dy*dy+dz*dz;
  if(!(len2>1))return goal;
  for(const site of world.sites ?? []){
    if(site.kind!=='port' && site.kind!=='station')continue;
    const guard=(site.radius??0)+retreatClearance;
    const t=Math.max(0,Math.min(1,((site.x-from.x)*dx+(site.y-from.y)*dy+(site.z-from.z)*dz)/len2));
    let ox=from.x+dx*t-site.x,oy=from.y+dy*t-site.y,oz=from.z+dz*t-site.z;
    const gap=Math.hypot(ox,oy,oz);
    if(gap>=guard)continue;
    const near=Math.hypot(from.x-site.x,from.y-site.y,from.z-site.z);
    if(near>=best)continue;
    if(gap<1){ox=-dz;oy=0;oz=dx;}
    const m=Math.hypot(ox,oy,oz)||1,r=(site.radius??0)+retreatDetour;
    best=near;aim={x:site.x+ox/m*r,y:site.y+oy/m*r,z:site.z+oz/m*r,yaw:goal.yaw,pitch:goal.pitch};
  }
  return aim;
}

// A pilot who hits a leaving ship gets an answer for a few seconds, then it thinks of the way out again.
function answerPilot(craft,dt,quiet=false){
  if(!craft.aggressor)return;
  craft.alertSeconds=Math.min(answerSeconds,craft.alertSeconds||0)-dt;
  if(quiet||craft.alertSeconds<=0)Object.assign(craft,{aggressor:null,alertSeconds:0,defendingWing:null});
}

// Fly a ship to the gate mouth and report whether it has arrived (it is then removed from the world).
export function retreat(world,craft,dt,followRoute){
  const before={x:craft.x,y:craft.y,z:craft.z},gate={...gatePoint(world.gate,0,0,-340),yaw:gateYaw(world.gate,0),pitch:0};
  const waypoint=fleetWaypoint(world,craft,retreatAim(world,before,gate));
  const target=waypoint.avoiding?{x:waypoint.x,y:waypoint.y,z:waypoint.z,yaw:craft.yaw,pitch:craft.pitch}:waypoint;
  craft.returningToRoute=true;
  if(craft.coversRetreat)answerPilot(craft,dt);
  else Object.assign(craft,{npcTarget:null,aggressor:null,alertSeconds:0});
  followRoute(craft,target,dt,105*shipSpeedScale);
  if(dt>0)Object.assign(craft,{vx:(craft.x-before.x)/dt,vy:(craft.y-before.y)/dt,vz:(craft.z-before.z)/dt});
  // Reaching a detour waypoint is not leaving: the next tick re-plans from there.
  if(target!==gate && !craft.returningToRoute){craft.returningToRoute=true;return false;}
  return !craft.returningToRoute;
}

/** On its way out, but still in the fight: pursuers may fire on it and it answers. */
export const fightingRetreat=craft=>Boolean(craft.coversRetreat&&(craft.withdrawal||craft.retreating)&&craft.withdrawal!=='transit');

/** Order a whole wave out of the system. Ordering it twice changes nothing, except that a battle called off goes quiet. */
export function beginWaveExit(world,wave,{queue=false,quiet=false}={}){
  if(wave.exit){
    if(quiet&&!wave.exit.quiet){wave.exit.quiet=true;for(const craft of wave.members)delete craft.coversRetreat;}
    return;
  }
  wave.exit={age:0,...(queue&&{queue:true}),...(quiet&&{quiet:true})};
  const jumps=wave.members.some(craft=>afloat(craft)&&opensJumpPoint(craft.hullId));
  for(const craft of wave.members){
    if(!afloat(craft)||craft.withdrawal==='transit')continue;
    Object.assign(craft,{aggressor:null,npcTarget:null,assistTarget:null,defendingWing:null,alertSeconds:0});
    if(!craft.missionVortex)delete craft.status;
    // A transport was already running for the gate, and nobody hunts it once the battle is decided.
    if(craft.kind==='freighter'){craft.retreating=true;continue;}
    delete craft.retreating;
    craft.withdrawal=jumps?'jump':'run';
    if(!quiet)craft.coversRetreat=true;
  }
}

// Every armed ship here that is at war with this wave: the other side of its battle, and any other ship of a navy it is fighting.
export function enemyWarships(world,wave){
  const waveOf=new Map((world.fleetWaves??[]).flatMap(other=>other.members.map(craft=>[craft,other])));
  const sides=wave.clashId!==undefined&&world.clash?.sides?.includes(wave.faction)?world.clash.sides:[];
  return [...activeFleetContacts(world),...(world.traffic??[]).filter(craft=>!craft.missionEntity&&!craft.account)].filter(craft=>{
    const other=waveOf.get(craft),faction=other?.faction??craft.fleetFaction??craft.faction;
    if(other===wave||!faction||!afloat(craft)||craft.inTransit||craft.cloaked||craft.kind==='freighter'||!fleetFits[craft.hullId]?.weapon)return false;
    return other&&other.clashId!==undefined&&other.clashId===wave.clashId&&sides.includes(faction)&&faction!==wave.faction||
      opposingFactions(world,wave.faction,faction);
  });
}

// One too badly hurt to fight, on its own way to the gate, blocks no way out.
const fit=enemy=>!(enemy.brokeOff&&enemy.retreating);

// Away from the enemy, and out of the protected space round a port or gate. Straight on when there is nothing to leave behind.
function wayOut(world,craft,enemies){
  let x=0,y=0,z=0;
  const push=(from,reach)=>{
    const gap=Math.max(1,sep(craft,from));
    if(gap>=reach)return;
    const k=(1-gap/reach)/gap;
    x+=(craft.x-from.x)*k;y+=(craft.y-from.y)*k*.35;z+=(craft.z-from.z)*k;
  };
  for(const enemy of enemies)push(enemy,7000);
  for(const site of world.sites??[])if(site.kind==='port'||site.kind==='gate')push(site,site.radius+1500);
  const size=Math.hypot(x,y,z);
  return size>1e-3?[x/size,y/size,z/size]:[Math.sin(craft.yaw||0),0,Math.cos(craft.yaw||0)];
}
function run(world,craft,enemies,dt){
  const [x,y,z]=wayOut(world,craft,enemies);
  flyToward(craft,[craft.x+x*4000,craft.y+y*4000,craft.z+z*4000],behaviourSpeed(craft,'breakOff'),dt,{avoidPlanet:true,world});
  craft.returningToRoute=true;
}

// The escorts in the order of their places round the leader: each takes the nearest one still free, so none has to cross the leader's bow.
function inPlaces(escorts,slots){
  const pairs=escorts.flatMap(craft=>slots.map((slot,i)=>({craft,i,gap:sep(craft,slot)}))).sort((a,b)=>a.gap-b.gap),placed=[];
  for(const {craft,i} of pairs)if(!placed[i]&&!placed.includes(craft))placed[i]=craft;
  return placed;
}

function jumpWithEscorts(world,wave,leader,wing,enemies,dt){
  const {age}=wave.exit,slots=wing.length?departureSlots(leader,wing):[],escorts=inPlaces(wing,slots);
  run(world,leader,enemies,dt);
  const aboard=reach=>escorts.filter(craft=>sep(craft,leader)<=reach);
  for(const [i,craft] of escorts.entries()){
    const {x,y,z}=slots[i];
    flyToward(craft,[x,y,z],Infinity,dt,{avoidPlanet:true,world,formationAnchor:leader});
    craft.returningToRoute=true;
  }
  const sheltered=inProtectedSpace(world,leader),overdue=age>=(sheltered?shelterPatience:jumpPatience);
  const clear=!sheltered&&!enemies.some(enemy=>fit(enemy)&&sep(enemy,leader)<clearOfEnemy);
  if(overdue||age>=breakSeconds&&clear&&aboard(boardReach).length===escorts.length)openSharedDeparture(leader,aboard(overdue?lastCall:boardReach));
}

function leaveByGate(world,wave,craft,i,enemies,dt,followRoute,contested){
  const {age,queue}=wave.exit,patient=age<gatePatience;
  if(craft.kind==='freighter'||age>=breakSeconds&&!(contested&&patient)){
    if(queue&&patient){Object.assign(craft,{withdrawal:'approach',gateOffset:[0,50,-100,100][i]??0});return;}
    delete craft.withdrawal;
    craft.retreating=true;
    if(retreat(world,craft,dt,followRoute))Object.assign(craft,{destroyed:true,hull:0,departed:true});
    return;
  }
  delete craft.retreating;
  craft.withdrawal='run';
  // Far enough out it circles until the gate is free.
  if(age<breakSeconds||enemies.some(enemy=>sep(enemy,craft)<standoff)){run(world,craft,enemies,dt);return;}
  const turn=(craft.yaw||0)+.5;
  flyToward(craft,[craft.x+300*Math.sin(turn),craft.y,craft.z+300*Math.cos(turn)],behaviourSpeed(craft,'route')*.4,dt,{avoidPlanet:true,world});
}

/** One tick of a wave that is leaving. It owns the movement of every ship in it that is not in the gate queue. */
export function stepWaveExit(world,wave,dt,followRoute){
  const {exit}=wave,out=[];
  exit.age=Math.min(3600,(Number.isFinite(exit.age)?exit.age:0)+dt);
  const enemies=enemyWarships(world,wave);
  const contested=enemies.some(enemy=>fit(enemy)&&sep(enemy,world.gate)<gateGuard);
  for(const [i,craft] of wave.members.entries()){
    if(!afloat(craft)||craft.withdrawal==='transit')continue;
    craft.fleetFaction=wave.faction;
    clearBay(craft,dt);
    if(!craft.retreating)answerPilot(craft,dt,exit.quiet);
    const point=craft.missionVortex;
    // The ship that was opening the point is gone before it opened: this one finds another way.
    if(point?.kind==='depart'&&point.shared&&point.age<OPEN_SECONDS&&!wave.members.some(ship=>ship.id===point.shared.id&&afloat(ship)))delete craft.missionVortex;
    if(craft.missionVortex&&stepMissionVortex(craft,dt)){
      if(craft.missionDeparted)craft.departed=true;
      continue;
    }
    // A ship in the queue turns back when the enemy reaches the gate first.
    if(craft.withdrawal==='approach'&&!(contested&&exit.age<gatePatience))continue;
    out.push([i,craft]);
  }
  const leaders=out.map(([,craft])=>craft).filter(craft=>craft.kind!=='freighter'&&opensJumpPoint(craft.hullId));
  const escorts=new Map(leaders.map(leader=>[leader,[]]));
  for(const [i,craft] of out){
    if(escorts.has(craft))continue;
    const leader=craft.kind!=='freighter'&&leaders.filter(ship=>escorts.get(ship).length<maxEscorts&&sep(ship,craft)<escortReach)
      .sort((a,b)=>sep(a,craft)-sep(b,craft))[0];
    if(!leader){leaveByGate(world,wave,craft,i,enemies,dt,followRoute,contested);continue;}
    craft.withdrawal='jump';delete craft.retreating;
    escorts.get(leader).push(craft);
  }
  for(const [leader,wing] of escorts){
    leader.withdrawal='jump';delete leader.retreating;
    jumpWithEscorts(world,wave,leader,wing,enemies,dt);
  }
}

/** When every warship of one side has broken off, the side goes as one fleet instead of ship by ship to the gate the enemy also uses. */
export function leaveTogether(world,waves){
  if(waves.some(wave=>wave.exit))return;
  const beaten=waves.find(wave=>{
    const ships=wave.members.filter(craft=>afloat(craft)&&craft.kind!=='freighter');
    return ships.length&&ships.every(craft=>craft.retreating);
  });
  if(beaten)beginWaveExit(world,beaten);
}

// ---------- the side that holds the field ----------
export const fieldReach=2500;               // m: how far it follows a leaving enemy
const fieldClear=30,fieldLimit=150;         // s: it leaves this long after the last enemy; the battle is closed at the latest after the second

/**
 * The end of a battle, once a side is to leave. The side already leaving (a raid) or else the loser goes; the other holds the field
 * until the enemy is gone, and a while longer. Returns true when the battle's place in the system must be given up: every ship still
 * here is then on its way out.
 */
export function settleField(world,clash,waves,dt){
  const leaver=waves.find(wave=>wave.exit)??waves.find(wave=>wave.faction!==clash.winner),holder=waves.find(wave=>wave!==leaver);
  if(leaver)beginWaveExit(world,leaver);
  if(!clash.field){
    const ships=(holder?.members??[]).filter(afloat),middle=axis=>ships.reduce((sum,craft)=>sum+craft[axis],0)/ships.length;
    const at=ships.length?{x:middle('x'),y:middle('y'),z:middle('z')}:{...clash.center};
    // Not inside the space round a port or gate where nobody may fight.
    for(const site of world.sites??[])if(site.kind==='port'||site.kind==='gate'){
      const gap=sep(at,site),want=site.radius+gateGuard/2;
      if(gap<want){const k=want/Math.max(1,gap);Object.assign(at,{x:site.x+(at.x-site.x)*k+(gap<1?want:0),y:site.y+(at.y-site.y)*k,z:site.z+(at.z-site.z)*k});}
    }
    clash.field={x:at.x,y:at.y,z:at.z,seconds:0,clear:0};
    // Only a ship too badly hurt to fight goes home without the rest.
    for(const craft of holder?.members??[])if(craft.kind!=='freighter'&&!craft.brokeOff)delete craft.retreating;
  }
  const field=clash.field;
  field.seconds+=dt;
  if(!leaver?.members.some(craft=>afloat(craft)&&craft.kind!=='freighter'))field.clear+=dt;
  if(holder&&field.clear>=fieldClear)beginWaveExit(world,holder);
  if(field.seconds<fieldLimit||!waves.some(wave=>wave.members.some(afloat)))return false;
  for(const wave of waves){
    beginWaveExit(world,wave);
    delete wave.clashId;delete wave.clashRow;
    wave.retired=true;
  }
  return true;
}

/** What a leaving ship's status line says. */
export const exitStatus=craft=>craft.missionVortex?.kind==='depart'?craft.status:
  craft.withdrawal==='jump'?'Breaking off · preparing to jump':craft.withdrawal==='run'?'Breaking off':'Withdrawing to the jumpgate';
