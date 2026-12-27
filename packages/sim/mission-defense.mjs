import {worldRegions} from './world-region.mjs';
import {measuredPilots} from './pilot-observer.mjs';
import {announceMissionHail} from './mission-hail-post.mjs';
import {simNow} from './sim-random.mjs';

const objectivesByDefinition=new WeakMap();
export const defenseGroups=item=>item.groups??[item.group];

function defenseFor(definition,group){
  if(!definition)return undefined;
  let objectives=objectivesByDefinition.get(definition);
  if(!objectives){
    objectives=new Map(Object.values(definition.nodes).map(node=>node.objective)
      .filter(item=>item.type==='defend').flatMap(item=>defenseGroups(item).map(group=>[group,item])));
    objectivesByDefinition.set(definition,objectives);
  }
  return objectives.get(group);
}

const pilotKey=pilot=>pilot.legalId||pilot.id;
// Timed defense groups are unique to their objective. Store the shared grid on
// the first group, alongside (and independent of) the crew's combat totals.
const gridState=(run,item)=>run.defenseDamage?.[item.groups[0]];
const gridClosed=(run,item)=>Number.isFinite(run.eventTimes?.[run.node+':'+item.grid.until]);
// The node can stay open for dialogue and withdrawals after the defense ends.
// Conditional relief has no reliable countdown.
export function gridTimeLeft(node,run){
  const item=node.objective,event=node.events?.find(entry=>entry.id===item.grid.until);
  if(gridClosed(run,item)||event?.trigger?.kind!=='elapsed'||event.following&&(event.following!==node.clockFrom||run.clockStart===undefined)||event.when||event.stage||
     (gridState(run,item)?.gridLoss??0)>=item.grid.capacity)return;
  return Math.max(0,Math.ceil(event.after-(event.trigger.since==='flight'?run.flightElapsed??0:run.elapsed-(event.following?run.clockStart:0))));
}
// The defense grid of the current step has nothing left. Radio lines and orders that need a working grid ask this (condition `gridDown`).
export function gridDown(run){
  const item=run?.definitionSnapshot?.nodes?.[run.node]?.objective;
  return !!item?.grid&&(gridState(run,item)?.gridLoss??0)>=item.grid.capacity;
}
const contribution=(run,item)=>item.groups.reduce((sum,id)=>sum+(run.defenseDamage?.[id]?.total??0),0);
const gridEligible=(run,item)=>(gridState(run,item)?.gridLoss??0)<item.grid.capacity&&contribution(run,item)>=item.minDamage;

export function gridBonusCredits(run){
  let credits=0;
  for(const {objective} of Object.values(run.definitionSnapshot?.nodes??{})){
    if(objective?.grid)credits+=gridState(run,objective)?.gridBonus??0;
  }
  return credits;
}

// Called inside the event transaction, before a following node can clear its clock.
export function settleGridBonus(run,item,eventId){
  if(item.grid?.until!==eventId||!gridEligible(run,item))return;
  const record=(run.defenseDamage??={})[item.groups[0]]??={};
  record.gridBonus=item.grid.bonusCredits;
}

// One call per resolved station contact. Damage is monotonic, so crossing a
// threshold announces it once, including across a save and resume.
export function noteGridImpact(world,portId,attackerId,damage){
  if(!Number.isFinite(damage)||damage<=0)return;
  const attacker=world.traffic?.find(ship=>ship.id===attackerId);
  if(!attacker?.missionHostile||attacker.missionRetiring)return;
  const region=worldRegions.get(world);
  const run=region?.missionGraph?.runs.find(entry=>entry.stage==='active'&&entry.id===attacker.missionRun);
  const item=run?.definitionSnapshot?.nodes?.[run.node]?.objective;
  if(!item?.grid||item.systemId!==world.systemId||item.grid.portId!==portId||
    !item.groups.includes(attacker.missionGroup)||gridClosed(run,item))return;
  const record=(run.defenseDamage??={})[item.groups[0]]??={};
  // `unopposed`: attackers nobody troubles take better aim. It ends for good once the crew's contribution reaches minDamage.
  const {capacity,label,unopposed=1}=item.grid,before=capacity-(record.gridLoss??0);
  record.gridLoss=Math.min(capacity,(record.gridLoss??0)+damage*(contribution(run,item)>=item.minDamage?1:unopposed));
  const remaining=capacity-record.gridLoss;
  for(const percent of [50,25]){
    const threshold=capacity*percent/100;
    if(before<=threshold||remaining>threshold)continue;
    const crew=[...world.pilots.values()].filter(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&
      run.members.some(member=>member.id===pilotKey(pilot))&&(!region.missionOnline||region.missionOnline.has(pilotKey(pilot))));
    announceMissionHail(run,run.node+':grid:'+percent,label,'Integrity at '+percent+'%.',world.systemId,crew,simNow(region),undefined,{urgent:true});
  }
}

export const onDefenseLine=(pilot,item)=>pilot.hull>0&&!pilot.docked&&!pilot.jump&&!pilot.hyper?.instance&&!pilot.disabled&&!pilot.destroyed&&!pilot.trainingRecoverySeconds
  &&Math.hypot(pilot.x-item.position[0],pilot.y-item.position[1],pilot.z-item.position[2])<=item.radius;

// An extra threat can help the defense without becoming a mandatory kill.
// Test the actual target, not the attack plan: a raider may have switched away.
function protecting(world,run,item,target){
  if(!item.protectGroup||!target.npcTarget||target.aggressor)return false;
  const ward=run.groups?.[item.protectGroup];
  if(ward?.systemId!==world.systemId||!ward.ids.includes(target.npcTarget))return false;
  return world.traffic.some(ship=>ship.id===target.npcTarget&&ship.missionRun===run.id&&!ship.missionHostile&&
    !ship.destroyed&&!ship.missionDeparted&&!ship.inTransit&&ship.hull>0);
}

// A timed defense starts collecting with its battle. A single-group defense
// can collect damage on the approach, half the share at most: the rest is fought in the step itself, and its attackers stay for that
// (`heldForWing`). On the approach it counts from anywhere: the place to hold is given with the step. Supplemental credit is phase-local.
function contribute(world,target,pilot,damage,drawingFire){
  if(!pilot||!target.missionHostile||target.missionRetiring)return;
  const region=worldRegions.get(world);
  const run=region?.missionGraph?.runs.find(entry=>entry.stage==='active'&&entry.id===target.missionRun);
  const active=run?.definitionSnapshot?.nodes[run.node]?.objective;
  const regular=defenseFor(run?.definitionSnapshot,target.missionGroup);
  const extra=active?.type==='defend'&&(active.creditGroups?.includes(target.missionGroup)||protecting(world,run,active,target));
  const item=extra?active:regular;
  if(!item||world.systemId!==item.systemId||(active===item||item.groups)&&!onDefenseLine(pilot,item))return;
  if((drawingFire||item!==regular)&&(target.missionCeased||target.missionHold||target.missionHoldFire||target.inTransit))return;
  if((item.groups||drawingFire)&&active!==item)return;
  if(drawingFire)damage=item.drawFireCredit;
  if(!Number.isFinite(damage)||damage<=0)return;
  if(item.grid&&gridClosed(run,item))return;
  const key=pilotKey(pilot);
  if(!run.members.some(member=>member.id===key)||(region.missionOnline&&!region.missionOnline.has(key)))return;
  const group=item===regular?target.missionGroup:item.group??item.groups[0];
  const damageBy=(run.defenseDamage??={})[group]??={};
  if(!drawingFire)measuredPilots?.get(pilot)?.qualifying(target,damage);
  if(item.groups){
    const cap=item.grid?.drawFireCap??item.drawFireCap;
    if(drawingFire&&cap!==undefined){
      // Cap across the wing, so one idle tank cannot earn the entire bonus.
      const grid=run.defenseDamage[item.groups[0]]??={};
      const remaining=cap-(grid.drawn??0);
      if(remaining<=0)return;
      damage=Math.min(damage,remaining);
      grid.drawn=(grid.drawn??0)+damage;
    }
    damageBy.total=Math.min(item.minDamage,(damageBy.total??0)+damage);
    return;
  }
  for(const previous of Object.keys(damageBy))if(!run.members.some(member=>member.id===previous))delete damageBy[previous];
  if(drawingFire&&item.drawFireCap!==undefined){
    // One listed group counts each pilot alone, so the cap is each pilot's too: nobody earns the whole share without a hit.
    const drawn=(run.defenseDrawn??={})[group]??={},remaining=item.drawFireCap-(drawn[key]??0);
    if(remaining<=0)return;
    damage=Math.min(damage,remaining);
    drawn[key]=(drawn[key]??0)+damage;
  }
  const had=damageBy[key]??0;
  damageBy[key]=Math.max(had,Math.min(active===item?item.minDamage:item.minDamage/2,had+damage));
}

export function noteDefenseDamage(world,target,attackerId,damage){
  if(target.missionHostile)contribute(world,target,world?.pilots.get(attackerId),damage,false);
}

// Called once at discharge, including a miss. A lock, passive presence or
// successive ticks of a sustained beam are never additional contributions.
export function noteDefenseFire(world,craft,pilot,weapon){
  if(!craft.missionHostile||weapon.pointDefense||craft.aggressor!==pilot.id||world.pilots.get(pilot.id)!==pilot||
     craft.destroyed||craft.disabled||craft.hull<=0||craft.missionFleeing||craft.withdrawal||craft.retreating)return;
  contribute(world,craft,pilot,0,true);
}

// A ship that would leave by its own jump point (`jumpOutAt`) stays while a defense still asks a pilot for a share of the fight against its
// group: otherwise the fleet beside them drives it off before they arrive, and the step cannot be done any more. Nothing holds it once a pilot
// has done that much, nor against an explicit `jumpOut` effect.
export function heldForWing(world,ship){
  if(!(ship.jumpOutAt>0)||!ship.missionRun)return false;
  const run=worldRegions.get(world)?.missionGraph?.runs.find(entry=>entry.stage==='active'&&entry.id===ship.missionRun);
  const item=defenseFor(run?.definitionSnapshot,ship.missionGroup);
  return !!item&&!item.groups&&item.minDamage>0&&Math.max(0,...Object.values(run.defenseDamage?.[item.group]??{}))<item.minDamage;
}

export function defenseResult(run,item,local,group){
  if(item.groups){
    // Once an enrolled pilot lands a hit, that damage is part of the crew's
    // result even if the pilot later disconnects or leaves the operation.
    if(item.grid){
      const {label,capacity,bonusCredits}=item.grid;
      const remaining=capacity-(gridState(run,item)?.gridLoss??0);
      const percent=Math.max(0,Math.ceil(100*remaining/capacity));
      const bonusEarned=gridClosed(run,item)?!!gridState(run,item)?.gridBonus:gridEligible(run,item);
      const node=run.definitionSnapshot?.nodes?.[run.node];
      const elapsed=node?.clockFrom&&node.clockFrom!=='arrival'?run.elapsed-(run.clockStart??run.elapsed):run.elapsed;
      return {done:remaining>0&&gridClosed(run,item)&&elapsed>=item.seconds,failed:remaining<=0,
        progress:label+': '+percent+'%',showProgressOnHud:true,grid:{label,percent,bonusEarned,bonusCredits}};
    }
    const damage=contribution(run,item);
    const progress=Math.min(100,Math.floor(100*damage/item.minDamage));
    return {
      done:progress===100&&run.elapsed>=item.seconds,needsContribution:progress<100,
      progress:'Combat contribution: '+progress+'%',
      showProgressOnHud:true
    };
  }
  const damage=run.defenseDamage?.[item.group]??{};
  const present=local.filter(pilot=>onDefenseLine(pilot,item));
  const best=Math.max(0,...present.map(pilot=>damage[pilotKey(pilot)]??0));
  const dispatched=group.filter(ship=>ship.destroyed||ship.disabled||ship.hull<=0||ship.missionDeparted||ship.departed).length;
  const record=run.groups[item.group];
  const clear=record?.ids.length>0&&!record.pendingLaunch?.length&&dispatched===record.ids.length&&!run.waves?.some(wave=>wave.group===item.group);
  // A wing that stopped them all on the approach has nobody left to earn the other half from.
  const spent=clear&&!item.creditGroups&&!item.protectGroup,defending=best>=(spent?item.minDamage/2:item.minDamage);
  return {
    done:clear&&defending&&run.elapsed>=item.seconds,needsContribution:!defending,
    // Away from the battle, and before its ships are out, there is nothing to count: the step's own words say where to go.
    ...((item.creditGroups||item.protectGroup||item.drawFireCredit)&&local.length&&record?.ids.length&&{showProgressOnHud:true}),
    progress:!record?.ids.length?'Hold the marked area':dispatched+' / '+(record?.ids.length??0)+' threats stopped · '+(
      !present.length?'Return to the marked area':
      !defending?Math.floor(100*best/item.minDamage)+'% combat contribution':
      clear&&run.elapsed<item.seconds?'Defend the area for '+Math.ceil(item.seconds-run.elapsed)+' s':
      clear&&item.until?'Stay in the area until the fleet action ends':'Combat contribution confirmed')
  };
}
