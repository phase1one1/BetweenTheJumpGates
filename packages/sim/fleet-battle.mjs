// Mortal fleet battle measure (chapter 4.3, plan docs/plans/chapters/ch4-civil-war.md engine item 1).
// A node may carry `battle:{allies:[groups],enemies:[groups]}`. Each side's strength is the sum over its living ships of
// weight x (hull + shield fraction), divided by the sum of the weights of every ship the side has had. Weights follow the hull class:
// capital 4, medium 2, light (fighter) 1. The predicate `{battleBelow:{side,fraction}}` is true while a side is under that fraction,
// for `failWhen` and event `when`. The numbers are read from the run's group outcomes (mission-scenarios.mjs rememberMissionEntities),
// so the predicate needs no region and a destroyed ship stays counted in the denominator.
import {isCapitalHull} from './capital-hulls.mjs';
import {fighterHulls} from './formations.mjs';
import {shroudLockProblem} from './mission-shroud.mjs';

export const MAX_BATTLE_GROUPS=10;
export const BATTLE_SIDES=['allies','enemies'];
export const fleetWeight=hullId=>isCapitalHull(hullId)?4:fighterHulls.has(hullId)?1:2;
const DEFAULT_WEIGHT=2;// an outcome saved before weights existed: a medium hull

const readable=value=>typeof value==='string'&&value.length>0&&value.length<=64&&value===value.trim();
// Problem text for a node's `battle` field, or null. `groups` is the set of spawned group names in the definition.
export function battleProblem(battle,groups){
  if(!battle||typeof battle!=='object'||Array.isArray(battle))return 'battle must be an object';
  for(const key of Object.keys(battle))if(!BATTLE_SIDES.includes(key))return 'unknown battle field '+key;
  for(const side of BATTLE_SIDES){
    const list=battle[side];
    if(!Array.isArray(list)||!list.length||list.length>MAX_BATTLE_GROUPS)return 'battle.'+side+' needs 1 to '+MAX_BATTLE_GROUPS+' groups';
    for(const group of list)if(!readable(group)||!groups.has(group))return 'battle names an unknown group '+group;
  }
  const all=[...battle.allies,...battle.enemies];
  if(new Set(all).size!==all.length)return 'a group cannot be on both sides of a battle';
  return null;
}
export function battlePredicateProblem(test){
  if(!test||typeof test!=='object'||Object.keys(test).some(key=>!['side','fraction'].includes(key)))return 'invalid battleBelow predicate';
  if(!BATTLE_SIDES.includes(test.side))return "battleBelow side must be 'allies' or 'enemies'";
  if(!Number.isFinite(test.fraction)||test.fraction<=0||test.fraction>1)return 'battleBelow fraction must be above 0 and at most 1';
  return null;
}

export const battleSpec=run=>run?.definitionSnapshot?.nodes?.[run.node]?.battle??null;

// One ship's remaining share (0 to 1) from its saved outcome, or from a live ship.
function remaining(entry){
  if(!entry)return 1;// not yet recorded: it has just been spawned
  if(entry.destroyed||entry.disabled||!(entry.hull>0))return 0;
  const max=(entry.maxHull??0)+(entry.maxShield??0);
  if(!(max>0))return 1;
  return Math.max(0,Math.min(1,((entry.hull??0)+(entry.shield??0))/max));
}
// {now,total} for one side. Groups not spawned yet are skipped.
export function sideStrength(run,groups){
  let now=0,total=0;
  for(const group of groups){
    const record=run.groups?.[group];
    if(!record)continue;
    for(const id of record.ids){
      const entry=record.outcomes?.[id],weight=Number.isFinite(entry?.weight)&&entry.weight>0?entry.weight:DEFAULT_WEIGHT;
      total+=weight;now+=weight*remaining(entry);
    }
  }
  return {now,total};
}
export function battleFraction(run,side){
  const spec=battleSpec(run);
  if(!spec)return null;
  const {now,total}=sideStrength(run,spec[side]);
  return total>0?now/total:null;
}
export function battleBelow(run,test){
  const fraction=battleFraction(run,test.side);
  return fraction!==null&&fraction<test.fraction;
}
// Only a condition that can fail the node on its own belongs on the bar.
// Of multiple alternatives, the highest limit is crossed first.
function allyFailBelow(test){
  if(test?.battleBelow?.side==='allies')return test.battleBelow.fraction;
  let limit=0;
  for(const part of test?.any??[])limit=Math.max(limit,allyFailBelow(part));
  return limit;
}

// Preserve precision across a failure boundary. For example, 29.9% fails a
// 30% minimum even though the ordinary whole-percent snapshot reads 30%.
export function battleRow(run){
  const allies=battleFraction(run,'allies'),enemies=battleFraction(run,'enemies');
  if(allies===null&&enemies===null)return null;
  const round=value=>value===null?0:Math.round(value*100)/100;
  const limit=allies===null?0:allyFailBelow(run.definitionSnapshot.nodes[run.node].failWhen);
  const crosses=limit>0&&(allies<limit)!==(round(allies)<limit);
  return {allies:crosses?allies:round(allies),enemies:round(enemies),...(limit>0&&{allyFailBelow:limit})};
}

// ---- Designation field and the viewer's snapshot rows (kept here, a leaf module, so regional.mjs can import them without a cycle) ----
export const MAX_SNAPSHOT_DESIGNATIONS=4;
// Problem text for a node's `designation` field, or null. `hostileGroups` is the set of hostile spawned group names.
export function designationProblem(spec,groups){
  if(!spec||typeof spec!=='object'||Array.isArray(spec))return 'designation must be an object';
  for(const key of Object.keys(spec))if(!['groups','lockSeconds','holdSeconds','multiplier','range','shroudLock'].includes(key))return 'unknown designation field '+key;
  if(!Array.isArray(spec.groups)||!spec.groups.length||spec.groups.length>MAX_BATTLE_GROUPS)return 'designation needs 1 to '+MAX_BATTLE_GROUPS+' groups';
  for(const group of spec.groups)if(!readable(group)||!groups.has(group))return 'designation names an unknown group '+group;
  const within=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;
  if(!within(spec.lockSeconds,1,30))return 'designation lockSeconds must be 1–30';
  if(!within(spec.holdSeconds,5,120))return 'designation holdSeconds must be 5–120';
  if(!within(spec.multiplier,1,3))return 'designation multiplier must be 1–3';
  if(spec.range!==undefined&&!within(spec.range,200,6000))return 'designation range must be 200–6000';
  return shroudLockProblem(spec.shroudLock);
}

export const designationSpec=run=>run?.definitionSnapshot?.nodes?.[run.node]?.designation??null;
// The viewer's rows, spread into their snapshot: `battle` (strength bar), `designated` (marked ships) and `designationLock` (own lock ring).
// Nothing unless the viewer is in an active run whose current node has these and the run's ships are in the viewer's system.
export function battleView(region,world,pilot){
  const graph=region.missionGraph;
  if(!graph)return null;
  const key=pilot.legalId||pilot.id,out={};
  for(const run of graph.runs??[]){
    if(run.stage!=='active'||!run.members?.some(member=>member.id===key))continue;
    const spec=battleSpec(run);
    if(spec&&!out.battle&&[...spec.allies,...spec.enemies].some(group=>run.groups?.[group]?.systemId===world.systemId)){
      const row=battleRow(run);if(row)out.battle=row;
    }
    const marks=(run.designations??[]).filter(entry=>entry.systemId===world.systemId).slice(0,MAX_SNAPSHOT_DESIGNATIONS);
    if(marks.length){
      const rows=marks.map(entry=>{const ship=world.traffic.find(item=>item.id===entry.id);return ship?.designatedSeconds>0?{id:ship.id,until:Math.ceil(ship.designatedSeconds)}:null;}).filter(Boolean);
      if(rows.length)out.designated=[...(out.designated??[]),...rows].slice(0,MAX_SNAPSHOT_DESIGNATIONS);
    }
    const lock=run.designationLocks?.[key],spec2=designationSpec(run);
    if(lock&&spec2)out.designationLock={id:lock.id,progress:Math.round(Math.min(1,lock.seconds/(lock.need>0?lock.need:spec2.lockSeconds))*100)/100};
  }
  return Object.keys(out).length?out:null;
}
