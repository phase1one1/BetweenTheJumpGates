import {veiled} from './combat-math.mjs';
import {moveAlertTraffic,protectedPilot,trafficWeapon,usableWeaponRange} from './flight-traffic.mjs';
import {chaseRange,sensorRange} from './npc-engagement.mjs';
import {groupAlert} from './npc-wing.mjs';
import {standingDown} from './mission-stance.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {behaviourSpeed,flyToward} from './npc-performance.mjs';
import {worldBodies} from './planet-flight.mjs';
import {hullRadius} from './formations.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const eligiblePilot=(world,pilot)=>world.pilots.get(pilot.id)===pilot&&pilot.hull>0&&!pilot.disabled&&!pilot.destroyed
  &&!protectedPilot(world,pilot)&&!veiled(pilot);
// A hold on a friendly ward orders it to stay put, e.g. waiting to
// descend. Attackers explicitly assigned to that ward can still threaten it.
export const eligibleShip=ship=>!!ship&&ship.hull>0&&!ship.destroyed&&!ship.disabled&&!standingDown(ship,!ship.missionHostile)&&!shroudMasked(ship);

// A firing post fixes the hull's position while ordinary aiming and attack
// orders still run. Anchored friendlies and hostiles use the same rule.
export function moveOrderedCombat(world,ship,dt,options){
  const post=ship.missionAnchored&&{x:ship.x,y:ship.y,z:ship.z};
  const moved=moveAlertTraffic(world,ship,dt,options);
  if(post)Object.assign(ship,post,{vx:0,vy:0,vz:0,speed:0});
  return moved;
}

// Resolve one roster per group and tick. An empty roster still binds the
// formation: it must never fall through to hunting the nearest pilot.
export function fleetTargets(run,record,byId){
  const order=record.config;
  if(run.stage!=='active'||!Array.isArray(order?.otherTargets))return null;
  const targets=[];
  for(const group of [order.attackGroup,...order.otherTargets]){
    const other=run.groups[group];
    if(other===record||other?.systemId!==record.systemId)continue;
    for(const id of other.ids){
      const ship=byId.get(id);
      if(eligibleShip(ship))targets.push(ship);
    }
  }
  return targets;
}

// `afterTargets:'circle'` on a friendly spawn: once every ship it was sent for is down (disabled or destroyed), it flies slow circles
// round the one it was sent for, so it neither freezes nor trails the pilot. The centre is remembered, as a wreck may be cleared away.
// `closesIn:{from,to,seconds}` starts those circles `from` metres out and tightens them to `to` over that time.
// `'stay'` does the same, and also circles, wider, a ship that is only hurt: one it leaves to the pilot (`spared`, mission-scenarios.mjs).
const CIRCLE_RADIUS=180,SPARED_RADIUS=420,CIRCLE_SPEED=45,CIRCLE_LEAD=.5;
function circle(world,ship,[x,y,z],radius,lift,dt,status){
  const angle=Math.atan2(ship.z-z,ship.x-x)+CIRCLE_LEAD;
  const speed=Math.hypot(ship.x-x,ship.y-y,ship.z-z)>radius*2?behaviourSpeed(ship,'closing'):Math.min(CIRCLE_SPEED,behaviourSpeed(ship,'closing'));// back to it first, then slowly round
  flyToward(ship,[x+Math.cos(angle)*radius,y+lift,z+Math.sin(angle)*radius],speed,dt,{world,avoidPlanet:worldBodies(world)});
  Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,speed:Math.hypot(ship.vx,ship.vy,ship.vz),status});
  return true;
}
// A ship with orders for a battle that has nobody left to fight keeps moving: slow circles where its last fight ended. A ship at a firing
// post, and one that never had a target, holds its position.
function keepWatch(world,ship,dt){
  if(!ship.missionFought||ship.missionAnchored)return false;
  if(!ship.missionWatch?.every?.(Number.isFinite)){
    const radius=Math.min(700,Math.max(CIRCLE_RADIUS,hullRadius(ship.hullId)*5)),yaw=(ship.yaw??0)+Math.PI/2;
    ship.missionWatch=[ship.x+Math.sin(yaw)*radius,ship.y,ship.z+Math.cos(yaw)*radius,radius];
  }
  const [x,y,z,radius]=ship.missionWatch;
  return circle(world,ship,[x,y,z],radius,0,dt,'Standing guard');
}
export function circleDowned(world,ship,run,record,byId,dt,spared){
  const order=record.config?.afterTargets;
  if(!['circle','stay'].includes(order)||run.stage!=='active'||ship.missionRetiring)return false;
  const sent=run.groups[record.config.attackGroup];
  if(!sent?.ids?.length||sent.systemId!==record.systemId)return false;
  const ships=sent.ids.map(id=>byId.get(id)).filter(Boolean);
  const flying=ships.filter(other=>!other.destroyed&&!other.disabled&&other.hull>0&&!other.missionDeparted);
  if(flying.length){
    const hurt=order==='stay'&&spared&&flying.every(spared)?flying[0]:null;
    return !!hurt&&circle(world,ship,[hurt.x,hurt.y,hurt.z],SPARED_RADIUS,60,dt,'Leaving it to you');
  }
  const down=ships.find(other=>!other.missionDeparted);
  if(down)ship.missionCircle=[down.x,down.y,down.z];
  if(!ship.missionCircle?.every(Number.isFinite))return false;
  const closing=record.config.closesIn;
  if(!closing)return circle(world,ship,ship.missionCircle,CIRCLE_RADIUS,30,dt,'Standing guard');
  ship.missionCircleSeconds=Math.min(closing.seconds,(ship.missionCircleSeconds??0)+dt);
  return circle(world,ship,ship.missionCircle,closing.from+(closing.to-closing.from)*ship.missionCircleSeconds/closing.seconds,30,dt,'Closing in');
}

// Two ships that hunt each other carry the battle away with every pass (a White Star and a Sun-Hawk went 24 km in two minutes), and the pilot
// has to fly after it. A ship under battle orders whose target is after it turns back towards the place where that fight began once it is
// DUEL_LEASH from it, until it is half as far. A target that is not after it (one on a route, a capital at its post) may lead it anywhere.
const DUEL_LEASH=3000,DUEL_BEGINS=1500;
function turnsBack(world,ship,target,dt){
  const away=place=>Math.hypot(ship.x-place[0],ship.y-place[1],ship.z-place[2]);
  if(ship.missionAnchored||target.npcTarget!==ship.id){delete ship.missionDuelBack;return false;}
  const at=ship.missionDuel,placed=Array.isArray(at)&&at.every(Number.isFinite);
  if(!placed||Math.hypot(target.x-at[0],target.y-at[1],target.z-at[2])>DUEL_LEASH*2){
    delete ship.missionDuelBack;
    if(distance(ship,target)<=DUEL_BEGINS)ship.missionDuel=[(ship.x+target.x)/2,(ship.y+target.y)/2,(ship.z+target.z)/2].map(Math.round);else delete ship.missionDuel;
    return false;
  }
  if(away(at)>DUEL_LEASH)ship.missionDuelBack=true;else if(away(at)<DUEL_LEASH/2)delete ship.missionDuelBack;
  if(!ship.missionDuelBack)return false;
  flyToward(ship,at,behaviourSpeed(ship,'closing'),dt,{world,avoidPlanet:worldBodies(world)});
  ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
  return true;
}

export function engageFleet(world,ship,targets,assignments,dt){
  const target=wingTarget(ship,targets,assignments);
  ship.aggressor=null;
  if(!target){
    if(keepWatch(world,ship,dt))return;
    Object.assign(ship,{npcTarget:null,alertSeconds:0,speed:0,vx:0,vy:0,vz:0,status:'Holding position'});
    return;
  }
  if(ship.kind==='freighter')ship.kind='escort';
  ship.missionFought=true;delete ship.missionWatch;
  ship.npcTarget=target.id;ship.alertSeconds=3600;ship.status='Engaging enemy fleet';
  if(turnsBack(world,ship,target,dt))return;
  // Opposing pursuit orders must not each add the other ship's velocity.
  moveOrderedCombat(world,ship,dt,{closeOnNpc:true,preferred:ship.missionCombatStandoff});
}

// A new decision uses this tick's eligible contacts only. Keep an incumbent
// through close ties. Split and intercept orders share coverage across pilots.
export function choosePilot(ship,pilots,range,previous,assignments){
  let best,load=Infinity,gap=Infinity;
  for(const pilot of pilots){
    const d=distance(ship,pilot);
    if(d>range)continue;
    const n=assignments?.get(pilot.id)??0,score=d-(pilot.id===previous?100:0);
    if(n<load||n===load&&(score<gap||score===gap&&pilot.id<best.id)){
      best=pilot;load=n;gap=score;
    }
  }
  return best;
}

// How far a mission hostile sees a pilot (npc-engagement.mjs): its sensor range, or its chase range once awake. `reach` is its longest usable weapon.
export function hostileSight(ship){
  const reach=usableWeaponRange(ship,trafficWeapon(ship));
  return {reach,wake:reach>0?(ship.missionAwake?chaseRange(reach):sensorRange(reach)):2500};
}
// A ship keeps its post, route, story hold or escape when its group is alerted: those orders come first.
const answersAlert=ship=>ship.missionHostile&&ship.hull>0&&!ship.destroyed&&!ship.disabled&&!ship.invulnerable&&!standingDown(ship)&&!ship.missionFleeing
  &&!ship.missionAnchored&&!ship.missionPost&&!ship.missionRoute&&(!ship.missionHoldFire||!!ship.missionEscortStaging);
// One spawn group (with its later wings, which join the same group) fights as a group: npc-wing.mjs groupAlert with the mission senses.
// `record.engaged` (saved, optional, absent means false) is the group's version of `missionEngaged`: it has traded fire with a pilot of the run.
// Returns null for a group with no hostile ship here, else:
//   contacts     pilots of the run the group knows about this tick
//   answers(ship) whether this ship may respond
//   pilotSlots   how many unprovoked ships of a split wave may go for a pilot: those already drawn off their ward count against the share
export function missionGroupAlert(record,{world,byId,pilots,hits}){
  const ships=record.ids.map(id=>byId.get(id)).filter(ship=>ship?.missionHostile&&!standingDown(ship));
  if(!ships.length)return null;
  const {hit,contacts}=groupAlert(ships,{hitBy:ship=>hits.get(ship.id)?.filter(pilot=>eligiblePilot(world,pilot)),sees:ship=>{
    const {reach,wake}=hostileSight(ship);
    return pilots.filter(pilot=>{
      const gap=distance(ship,pilot);
      if(gap<=reach)record.engaged=true;
      return gap<wake||gap<=reach;
    });
  }});
  if(hit.some(pilot=>pilots.includes(pilot))){
    record.engaged=true;
    // The shooting has started: the whole group stops holding its fire. A group that waits for a pilot (escortWaitSeconds) fights back at
    // once, but leaves the ward alone until a pilot is there to defend it: a shot at its tail must not cost the race.
    for(const ship of ships)if(ship.missionEscortStaging&&(ship.missionEscortStaging.wait===undefined||ship.missionEscortStaging.arrived)){
      if(ship.missionEscortStaging.legacy)ship.responseDelay=0;
      delete ship.missionEscortStaging;ship.missionHoldFire=false;
    }
  }
  // A pilot from outside the run who hits one of them draws the others too, on the terms reactToAttack gives the ship that was hit.
  const outsider=hit.find(pilot=>!pilots.includes(pilot));
  if(outsider)for(const ship of ships)if(answersAlert(ship)&&!ship.missionAttackGroup&&(!ship.aggressor||ship.aggressor===outsider.id))
    Object.assign(ship,{aggressor:outsider.id,provokedBy:outsider.id,alertSeconds:15});
  const available=pilot=>pilots.includes(pilot),bound=ships.filter(ship=>ship.missionAttackGroup&&ship.hull>0&&!ship.destroyed&&!ship.disabled);
  // A raider whose shooter has docked or left is back on its ward and takes no slot.
  const drawn=bound.filter(ship=>pilots.some(pilot=>pilot.id===ship.missionProvoked?.id)||hits.get(ship.id)?.some(available)).length;
  return {contacts:contacts.filter(pilot=>pilots.includes(pilot)),answers:answersAlert,pilotSlots:drawn?Math.max(0,Math.floor(bound.length/2)-drawn):Infinity};
}

export function assignTarget(assignments,target){
  if(target)assignments.set(target.id,(assignments.get(target.id)??0)+1);
  return target;
}

// Attack only within authorized groups. A designation or an immediate
// threat to a ward outranks coverage. A wing can split between nearby peers
// without sending a ship across the battle to chase an unclaimed contact.
export function wingTarget(ship,candidates,assignments){
  let best,priority=-1,gap=Infinity;
  for(const target of candidates){
    const current=ship.npcTarget===target.id;
    // When a wing gets its sector order, join the attack on the damaged
    // emplacement. Retain the pass thereafter unless a higher order intervenes.
    const focus=!ship.missionHostile&&!ship.npcTarget&&target.missionAnchored&&target.sectorGuard&&ship.missionAttackGroup===target.missionGroup&&
      (target.shield<target.maxShield||target.armor<target.maxArmor||target.hull<target.maxHull);
    const rank=(target.designatedSeconds>0?4:0)+(focus?1:0)+(ship.missionDefendGroup&&target.missionAttackGroup===ship.missionDefendGroup?2:0)
      +(current&&target.missionAnchored?1:0);
    if(rank<priority)continue;
    const load=assignments.get(target.id)??0;
    const score=distance(ship,target)+load*600-(current?350:0);
    if(rank>priority||score<gap){
      best=target;priority=rank;gap=score;
    }
  }
  return assignTarget(assignments,best);
}
