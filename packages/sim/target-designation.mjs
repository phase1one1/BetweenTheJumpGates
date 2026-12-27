// Pilot target designation (chapter 4.3, plan docs/plans/chapters/ch4-civil-war.md engine item 2) and the battle snapshot rows.
// A node may carry `designation:{groups:[...],lockSeconds,holdSeconds,multiplier,range?}`. A pilot who keeps a hostile mission ship of those
// groups selected (the client's selected contact, `pilot.input.pdTarget`), inside `range` and in front of the nose, builds a lock for
// `lockSeconds`; the ship is then designated for `holdSeconds`: it takes `multiplier` x damage from every source (combat-strike.mjs applyHit)
// and friendly mission ships whose attackGroup holds it turn on it first (mission-scenarios.mjs). One designation per pilot, so
// co-op pilots mark different ships and multipliers never stack. Holding the lock refreshes the mark.
// Run state (additive, finite, capped): run.designations [{id,systemId,by}] at most MAX_DESIGNATIONS, run.designationLocks {pilotKey:{id,seconds}}.
// Ship state: designatedSeconds, designatedMultiplier, designatedBy.
import {missionPilotKey,missionPilots} from './mission-scenarios.mjs';
import {designationSpec} from './fleet-battle.mjs';
import {pilotSystemId} from './regional.mjs';
import {shroudLockFactor} from './mission-shroud.mjs';

export const MAX_DESIGNATIONS=8;
export const DESIGNATION_RANGE=2500;
export const FACING_COS=.5;// the lock needs the target within 60 degrees of the nose

const targetOf=pilot=>{const id=pilot.input?.pdTarget;return typeof id==='string'&&id.startsWith('traffic:')?id.slice(8):null;};
const live=ship=>!!ship&&!ship.destroyed&&!ship.disabled&&ship.hull>0;

function inFront(pilot,ship){
  const dx=ship.x-pilot.x,dy=ship.y-pilot.y,dz=ship.z-pilot.z,distance=Math.hypot(dx,dy,dz);
  if(!(distance>0))return true;
  const yaw=pilot.yaw??0,pitch=pilot.pitch??0;
  const cos=(dx*Math.sin(yaw)*Math.cos(pitch)+dy*Math.sin(pitch)+dz*Math.cos(yaw)*Math.cos(pitch))/distance;
  return cos>=FACING_COS;
}
function clearMark(ship){
  if(!ship)return;
  ship.designatedSeconds=0;delete ship.designatedMultiplier;delete ship.designatedBy;
}
function mark(region,run,ship,systemId,key,spec){
  const list=run.designations??=[];
  // One mark per pilot: the previous one lapses.
  for(const entry of list.filter(item=>item.by===key&&item.id!==ship.id))clearMark(region.get(entry.systemId)?.traffic.find(item=>item.id===entry.id));
  run.designations=list.filter(item=>!(item.by===key&&item.id!==ship.id));
  if(!run.designations.some(item=>item.id===ship.id))run.designations.push({id:ship.id,systemId,by:key});
  while(run.designations.length>MAX_DESIGNATIONS){const old=run.designations.shift();clearMark(region.get(old.systemId)?.traffic.find(item=>item.id===old.id));}
  Object.assign(ship,{designatedSeconds:spec.holdSeconds,designatedMultiplier:spec.multiplier,designatedBy:key});
  if(ship.shrouded)ship.shroudSeen=true;// stays on when the mark lapses: the checklist knows it was uncovered (mission-shroud.mjs)
}

// One mission tick: run down the marks, then build or hold each member's lock.
export function stepDesignation(region,run,dt){
  if(run.stage!=='active')return;
  // Run down every mark in the list (also after the node that made it is over).
  if(run.designations?.length){
    run.designations=run.designations.filter(entry=>{
      const world=region.get(entry.systemId),ship=world?.traffic.find(item=>item.id===entry.id);
      if(!live(ship)||!(ship.designatedSeconds>0)){clearMark(ship);return false;}
      ship.designatedSeconds=Math.max(0,ship.designatedSeconds-dt);
      if(ship.designatedSeconds<=0){clearMark(ship);return false;}
      return true;
    });
    if(!run.designations.length)delete run.designations;
  }
  const spec=designationSpec(run);
  if(!spec){if(run.designationLocks)delete run.designationLocks;return;}
  const range=spec.range??DESIGNATION_RANGE,locks={};
  for(const pilot of missionPilots(region,run)){
    if(pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds)continue;
    const systemId=pilotSystemId(region,pilot),id=targetOf(pilot);
    if(!systemId||!id)continue;
    const world=region.get(systemId),ship=world?.traffic.find(item=>item.id===id);
    if(!live(ship)||!ship.missionEntity||!ship.missionHostile||!spec.groups.includes(ship.missionGroup)||run.groups[ship.missionGroup]?.systemId!==systemId)continue;
    if(Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z)>range||!inFront(pilot,ship))continue;
    const key=missionPilotKey(pilot),before=run.designationLocks?.[key];
    const seconds=(before?.id===id?before.seconds:0)+dt;
    const need=spec.lockSeconds*shroudLockFactor(ship,spec);// a masked shrouded hull takes longer to resolve (mission-shroud.mjs)
    if(seconds>=need){mark(region,run,ship,systemId,key,spec);locks[key]={id,seconds:0,held:true};}
    else locks[key]={id,seconds,need};
  }
  if(Object.keys(locks).length)run.designationLocks=locks;else delete run.designationLocks;
}

