import rules from '../../content/systems/shadow-passers.json' with {type:'json'};
import {fleetFits} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';

// The Shadow ships that a pilot meets outside the story: the vessel at a lane site, the one that flies over, the one that leads a lost pilot out, the
// scout that watches an ambush and the contact at the edge of scan (owner 2026-12-28: "they should be destructible. But you wouldn't want to mess
// with them because they will kill you"). They take damage like any ship. One that was only passing hunts the pilot who fires on it. Their
// loot is a prize like any other: disable the ship and board it (boarding.mjs). One that is destroyed gives nothing. Story ships are not made here: the missions decide what can harm them.
export const darkRules=rules;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const able=pilot=>!pilot.docked && !pilot.jump && !pilot.disabled && !pilot.trainingRecoverySeconds && pilot.hull>0;

/**
 * The strength, crew and prize of a dark ship. `kind`: 'scout' or 'vessel'. No crates that anybody could sell are aboard, a Unique is always of Shadow
 * make, and nobody takes one home as their own ship.
 */
export function darkHull(ship,kind) {
  const {hullId,odds}=rules[kind],fit=fleetFits[hullId];
  Object.assign(ship,{hullId,darkShip:kind,faction:'shadow',hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    cargoStock:0,salvageOwnUniques:true,...(odds && {salvageOdds:odds}),uniquePrize:true,disabled:false,destroyed:false,aggressor:null,alertSeconds:0});
  crewShip(ship,'shadow');
  commissionCaptain(ship,'unknown',undefined,rules.tier);
  return ship;
}

const hurt=ship=>ship.hull<ship.maxHull-1e-6 || ship.armor<ship.maxArmor-1e-6 || ship.shield<ship.maxShield-1e-6;
/** The pilot a passing dark ship turns on: the one who has hurt it most, or the nearest when nobody is on record. Undefined while it is unhurt. */
export function attackerOf(ship,pilots) {
  if(!hurt(ship) || ship.destroyed || ship.disabled)return undefined;
  const list=pilots.filter(able),by=ship.damageBy ?? {};
  return list.filter(pilot=>by[pilot.id]>0).sort((a,b)=>by[b.id]-by[a.id])[0] ?? list.sort((a,b)=>dist(ship,a)-dist(ship,b))[0];
}

/** It stops passing by and hunts `target` with the ordinary NPC mover (stepHunter). */
export function rouse(ship,target) {
  delete ship.darkContact;delete ship.laneGuide;delete ship.flyover;delete ship.missionVortex;delete ship.inTransit;
  return Object.assign(ship,{kind:'raider',roused:true,ambush:true,missionEngaged:true,aggressor:target.id,alertSeconds:3600,responseDelay:.8,huntAge:0,
    motivation:'Hunt in the dark',flightPlan:'Hunt the pilot',status:'Hunting the pilot'});
}

// Nobody outruns it: beyond chase.beyondM it closes in faster than its quarry flies, on the beam as well. The way out is out of hyperspace.
function runDown(ship,target,dt) {
  const range=dist(ship,target);
  if(range<=rules.chase.beyondM || !(dt>0))return;
  const speed=Math.min(rules.chase.topMps,Math.hypot(target.vx ?? 0,target.vy ?? 0,target.vz ?? 0)+rules.chase.gainMps);
  const step=Math.min(speed*dt,range-rules.chase.beyondM*.9);
  for(const axis of ['x','y','z']){const part=(target[axis]-ship[axis])/range;ship[axis]+=part*step;ship['v'+axis]=part*step/dt;}
  ship.yaw=Math.atan2(target.x-ship.x,target.z-ship.z);
}

/** One tick of the hunt. Returns false when it gives up: nobody left to hunt, everybody too far off, or its time is over. */
export function stepHunter(world,ship,pilots,dt,move) {
  const target=pilots.filter(able).reduce((best,pilot)=>!best || dist(ship,pilot)<dist(ship,best)?pilot:best,null);
  ship.huntAge=(ship.huntAge ?? 0)+dt;
  if(!target || dist(ship,target)>rules.loseM || ship.huntAge>rules.huntSeconds)return false;
  Object.assign(ship,{npcTarget:null,aggressor:target.id,alertSeconds:Math.max(ship.alertSeconds,15),missionEngaged:true});
  move(world,ship,dt);
  runDown(ship,target,dt);
  return true;
}

/** Hold `rangeM` from the pilot at a bearing that turns slowly, but back off no faster than watch.backOffMps: a pilot who gives chase gets there. */
export function keepWatch(ship,anchor,rangeM,dt) {
  const before={x:ship.x,y:ship.y,z:ship.z};
  ship.angle+=.012*dt;ship.age+=dt;
  const to={x:anchor.x+Math.sin(ship.angle)*rangeM,y:anchor.y+ship.lift,z:anchor.z+Math.cos(ship.angle)*rangeM},away=dist(ship,to);
  const step=dt>0?Math.min(1,rules.watch.backOffMps*dt/Math.max(1e-6,away)):1;
  for(const axis of ['x','y','z'])ship[axis]+=(to[axis]-ship[axis])*step;
  ship.yaw=ship.angle+Math.PI/2;ship.pitch=0;
  if(dt>0){ship.vx=(ship.x-before.x)/dt;ship.vy=(ship.y-before.y)/dt;ship.vz=(ship.z-before.z)/dt;}
  Object.assign(ship,{aggressor:null,alertSeconds:0,npcTarget:null});
}
