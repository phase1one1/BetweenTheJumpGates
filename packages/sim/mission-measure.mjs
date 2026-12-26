// Faster mission measurements (test and balance tools only; the live game never calls this module).
//  - measureNode plays a mission ONCE to the entry of one flown node, copies the region there, and flies each seed from its own copy
//    (cloneRegion), with only the per-seed randomness reseeded: the pilot model's hand, Math.random and the sim streams (simRandom) of
//    every world, worlds made later included.
//  - focus:true sets the region's measurement focus (regional.mjs focusSystems): systems nobody is in, heading for or fighting a
//    mission in keep only their clock.
import {registerRegionalWorld,tickRegion} from './regional.mjs';
import {advanceMissionSystem} from './mission-system.mjs';
import {worldsOf,combatWorlds} from './hyperspace.mjs';
import {worldRegions} from './world-region.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {AIMERS,createHumanPilot,rng} from './aim-assist-eval.mjs';
import {describePilotFit} from './flight-content.mjs';
import {pilotModel as createPilotModel} from './pilot-model.mjs';
import {measurePressure,observedStatus} from './mission-pressure.mjs';
import {missionEdges} from './mission-edges.mjs';
import {playFlown,flyNode,flownNode,createCharge,median,seededWorldHook,isSeededWorldHook,STARTER_LOADOUT,HUMAN_AIMER} from './mission-combat-flight.mjs';

export const NODE_ROW_CAVEAT='node rows: the fight given the pilot reached it, with one capture run\'s carried damage; not comparable with replay rows';

// Functions a mission region may hold, all verified to close over nothing a copy must not share (anything else is refused):
//  - world.purchaseContainer, sealLoot, claimLoot (apps/server/reward-ledger.mjs:93, 120, 151): close over their world, so the copy runs the
//    ledger's hook again to rebind them; the hook itself (attachWorld, reward-ledger.mjs:92) closes only over the immutable `secret` and
//    the optional `checkpoint` callback (absent on measurement regions, mission-autoplay-support.mjs:120).
//  - region.missionRewardAdapter.seed, nonce, draw (apps/server/mission-reward-adapter.mjs:7-9): read only their arguments.
//  - the seeded world hook of a measurement run (mission-combat-flight.mjs seededWorldHook): replaced per seed on the copy.
const REBOUND=new Set(['purchaseContainer','sealLoot','grantChapterUniques','claimLoot']),ADAPTER=new Set(['seed','nonce','draw','drawPool']);
const ledgerHook=hook=>hook.name==='attachWorld';

// Frozen content is shared only when it is frozen all the way down (definitions, profiles), so identity checks against module content hold
// and nothing mutable is reachable from a shared object.
function deepFrozen(value,verdicts){
  if(value===null||typeof value!=='object')return true;
  if(verdicts.has(value))return verdicts.get(value);
  if(!Object.isFrozen(value)||value instanceof Map||value instanceof Set||ArrayBuffer.isView(value)){verdicts.set(value,false);return false;}
  verdicts.set(value,true);// a cycle back to this object does not make it mutable
  const frozen=Object.keys(value).every(key=>deepFrozen(value[key],verdicts));
  verdicts.set(value,frozen);
  return frozen;
}
// A structural deep copy that keeps shared references shared (one copy per original object). Anything that is not plain data (a class
// instance, an accessor, a function not on the list above) is refused rather than copied wrongly.
function deepCopy(value,state,key,parent){
  if(typeof value==='function'){
    if(REBOUND.has(key)||(ADAPTER.has(key)&&parent==='missionRewardAdapter')||state.hooks.has(value))return value;
    throw new Error('cloneRegion: cannot copy the function '+(parent?parent+'.':'')+key+' (it may close over the original region)');
  }
  if(value===null||typeof value!=='object')return value;
  const known=state.memo.get(value);
  if(known!==undefined)return known;
  if(deepFrozen(value,state.verdicts)){state.memo.set(value,value);return value;}
  let copy;
  if(value instanceof Map){copy=new Map();state.memo.set(value,copy);for(const [mapKey,item] of value)copy.set(deepCopy(mapKey,state,'key',key),deepCopy(item,state,typeof mapKey==='string'?mapKey:'entry',key));}
  else if(value instanceof Set){copy=new Set();state.memo.set(value,copy);for(const item of value)copy.add(deepCopy(item,state,'item',key));}
  else if(ArrayBuffer.isView(value)){copy=value.slice();state.memo.set(value,copy);return copy;}
  else if(value instanceof Date){copy=new Date(value.getTime());state.memo.set(value,copy);return copy;}
  else if(Array.isArray(value))copy=new Array(value.length);
  else{
    const proto=Object.getPrototypeOf(value);
    if(proto!==Object.prototype&&proto!==null)throw new Error('cloneRegion: cannot copy a '+(proto?.constructor?.name??'non-plain object')+' at '+key);
    copy=Object.create(proto);
  }
  state.memo.set(value,copy);
  for(const own of Object.keys(value)){
    const descriptor=Object.getOwnPropertyDescriptor(value,own);
    if(descriptor.get||descriptor.set)throw new Error('cloneRegion: cannot copy the accessor '+own);
    const item=deepCopy(descriptor.value,state,own,key);
    if(own==='__proto__')Object.defineProperty(copy,own,{value:item,writable:true,enumerable:true,configurable:true});else copy[own]=item;
  }
  return copy;
}

/**
 * An independent copy of a mission region: no mutable object is shared with the original. Refused: a region with live hyperspace combat
 * worlds (their flyPilot and randomPrize close over the original instance: hyperspace-ambush.mjs:206, 234), a world hook other than the
 * reward ledger's or a measurement seed hook, and any function off the list above. Runtime caches the sim keys by object identity (WeakMaps
 * such as collision memory, fleet pose times, gunner aim) start empty on the copy, as after a host restart; the region's registrations are
 * redone (registerRegionalWorld, worldRegions) and the ledger hook rebinds each world's adapters.
 */
export function cloneRegion(region,extra={}){
  if(combatWorlds(region).length)throw new Error('cloneRegion: the region has live hyperspace combat worlds, which cannot be copied');
  const hooks=region.worldHooks??[],unknown=hooks.filter(hook=>!ledgerHook(hook)&&!isSeededWorldHook(hook));
  if(unknown.length)throw new Error('cloneRegion: unknown world hooks ('+unknown.map(hook=>hook.name||'anonymous').join(', ')+') would act on the original');
  const state={memo:new Map(),verdicts:new Map(),hooks:new Set(hooks)};
  const copy=deepCopy(region,state,'region'),carried=deepCopy(extra,state,'extra');
  if(copy.worldHooks)copy.worldHooks=copy.worldHooks.filter(ledgerHook);
  for(const world of copy.values())registerRegionalWorld(copy,world);
  for(const world of worldsOf(copy)){
    worldRegions.set(world,copy);
    for(const hook of copy.worldHooks??[])hook(world);
  }
  return {region:copy,extra:carried};
}

const seedOf=seed=>seed*7919+29;// the per-seed stream of playFlown
const CAPTURE_TRIES=5;
// Can `target` be reached from `from` by any edge (success, failure, branch or choice)?
function reachable(definition,from,target,seen=new Set()){
  if(from===target)return true;
  const node=definition.nodes[from];
  if(!node||seen.has(from))return false;
  seen.add(from);
  return missionEdges(node).some(next=>reachable(definition,next,target,seen));
}

/**
 * Difficulty of one flown node: the mission is played once (captureSeed, the same pilot; the choices steered toward the node) to the entry
 * of nodeId, then each of `seeds` runs flies the node from its own copy. Node rows: the fight given the pilot reached it, with one capture
 * run's carried damage; not comparable with replay rows. Options as measureDifficulty plus pilot ({skill, calibration}: the player model),
 * focus, captureSeed. Returns {method:'node', focus, nodeId, runs, win, left, ttk, fought, lefts, captureSeed, captureTries, flights} or
 * {method, focus, nodeId, error}. chargeTravel (default on with a player model): the plain legs before the node (and the node's own) advance the mission clock by the trip time, and the row carries the capture run's chargedSeconds and legs; each flight carries its own.
 * details includes pressure and seed per flight, plus all-seed summaries. Legacy ttk is the first observed gap in live hostiles on wins.
 */
export function measureNode(definition,nodeId,{loadout=STARTER_LOADOUT,seeds=20,aimer=HUMAN_AIMER,assist=true,definitions,rank=0,fromGate=false,pilot:modelOptions,focus=false,captureSeed=1,chargeTravel=!!modelOptions,details=false}={}){
  const label={method:'node',focus:!!focus,nodeId};
  if(!flownNode(definition.nodes[nodeId]??{}))return {...label,error:'not a flown node'};
  if(!reachable(definition,definition.start,nodeId))return {...label,error:'node '+nodeId+' is not reachable from the start'};
  // A capture run that loses an earlier fight never reaches the node: the next capture seeds are tried (at most CAPTURE_TRIES).
  let start,tries=0;
  while(tries<CAPTURE_TRIES&&!start?.stopped){
    const seed=captureSeed+tries++,who=modelOptions?{pilot:{...modelOptions,seed}}:{human:{aimer,seed,assist}};
    start=Object.assign(playFlown(definition,{fromGate,loadout,...who,...(definitions&&{definitions}),rank,focus,stopAt:nodeId,chargeTravel}),{captureSeed:seed});
  }
  if(!start.stopped)return {...label,captureTries:tries,error:'node not reached in '+tries+' capture runs: '+(start.error??'the run ended first')};
  const pilotId=start.pilot.id,fit=describePilotFit(start.pilot),flights=[];
  for(let seed=1;seed<=seeds;seed++){
    const {region,extra}=cloneRegion(start.region,{previous:start.previous,carried:start.carried});
    const random=rng(seedOf(seed)),realRandom=Math.random;
    Math.random=random;
    try{
      for(const world of worldsOf(region))seedSimRandom(world,seedOf(seed));
      (region.worldHooks??=[]).push(seededWorldHook(seedOf(seed)));
      const pilot=worldsOf(region).find(world=>world.pilots.has(pilotId)).pilots.get(pilotId);
      const run=()=>region.missionGraph.runs.at(-1),log=[];
      const human=modelOptions?null:createHumanPilot({aimer:AIMERS[aimer],assist:assist!==false,random,mount:fit.primary,trigger:'fire'});
      const model=modelOptions?createPilotModel({...modelOptions,seed,random}):null;
      const fly=observer=>flyNode(region,pilot,run,start.systemId,extra.previous,log,{definitions:start.definitions,human,model,carried:extra.carried,charge:chargeTravel?createCharge(start.definitions):null,observer});
      if(!details){flights.push(fly());continue;}
      const flight=measurePressure(pilot,run(),fly);
      if(model&&flight.lost)observeAfterLoss(region,run,flight,start.definitions);
      Object.assign(flight.pressure,observedOutcome(run(),flight));
      flights.push({seed,...flight});
    }finally{Math.random=realRandom;}
  }
  const wins=flights.filter(flight=>flight.won);
  return {...label,...(details&&pressureSummary(flights)),runs:flights.length,win:wins.length/flights.length,left:median(wins.map(flight=>flight.fraction)),
    ttk:median(wins.filter(flight=>flight.killedAt!==null).map(flight=>flight.killedAt)),fought:flights.some(flight=>flight.engaged),
    lefts:wins.map(flight=>flight.fraction),captureSeed:start.captureSeed,captureTries:tries,...(chargeTravel&&{chargedSeconds:start.chargedSeconds??0,legs:start.legs??[]}),flights};
}

// Pressure and flight results stop at destruction. For detailed model rows,
// keep the unpiloted simulation running to see how the objective resolves.
// No respawn confirmation, repairs, actions, time skips or replacement ship.
export const LOSS_WATCH_SECONDS=240;
function observeAfterLoss(region,run,flight,definitions){
  const before=observedOutcome(run(),flight);
  if(before.nodeOutcome!=='pending')return;
  let ticks=0;
  while(ticks<LOSS_WATCH_SECONDS*30&&run().stage==='active'&&run().node===flight.nodeId){
    advanceMissionSystem(region,1/30,definitions);
    tickRegion(region,1/30);
    ticks++;
  }
  flight.pressure.afterLoss={seconds:+(ticks/30).toFixed(3),stage:run().stage,node:run().node,...observedStatus(run(),flight.nodeId)};
}

export function observedOutcome(run,flight){
  const completed=run.history?.findLast(event=>event.node===flight.nodeId)?.completed;
  return {pilotLost:!!flight.lost,missionStage:run.stage,
    nodeOutcome:completed?.outcome??(run.stage==='active'&&run.node===flight.nodeId?'pending':'unknown'),
    ...(completed?.cause&&{cause:completed.cause})};
}
function pressureSummary(flights){
  const outcomes={},rows=flights.map(flight=>flight.pressure);
  for(const flight of flights){
    const reason=flight.won?'won':flight.lost??(flight.end.node===flight.nodeId&&flight.end.stage==='active'?'flight limit':flight.end.stage+' at '+flight.end.node);
    outcomes[reason]=(outcomes[reason]??0)+1;
  }
  const fields=['end','targetedSeconds','directed','contacts','misses','pending','damageReceived','otherDamage','longestFireGap','inZoneSeconds','qualifyingDamage'];
  const nodeOutcomes={};
  for(const row of rows)nodeOutcomes[row.nodeOutcome]=(nodeOutcomes[row.nodeOutcome]??0)+1;
  const afterLoss=rows.filter(row=>row.afterLoss);
  return {outcomes,nodeOutcomes,pilotLosses:rows.filter(row=>row.pilotLost).length,
    ...(afterLoss.length&&{afterLoss:{watched:afterLoss.length,resolved:afterLoss.filter(row=>['success','failure'].includes(row.nodeOutcome)).length}}),
    pressureMedians:Object.fromEntries(fields.filter(key=>rows[0]?.[key]!==undefined).map(key=>[key,median(rows.map(row=>row[key]))])),
    ceasefireViolations:rows.reduce((sum,row)=>sum+row.ceasefireViolations,0)};
}
