// Flights that stand apart from the campaign (spec 11.16). A definition with `apart:{year, after, closing}` is set outside the campaign's own years and
// is flown in a private copy of the world, in the same room type as a mission replay. It is never offered in a venue, never joins the shared
// mission list and never moves the campaign year. It opens for a pilot once the mission named in `after` is resolved, however long ago.
//
// The live campaign only lends its record: a copy of its flags, resolved and completed lists, so the flight can show what the pilot did.
// Nothing is written back except, on success, `account.apartFlights[missionId]` (times flown).
import {createRegion,pilotSystemId} from './regional.mjs';
import {initializeMissionSystem,missionOrder} from './mission-system.mjs';
import {missionPilotKey} from './mission-entities.mjs';
import {buildReplayPilot,replayCargoReason} from './campaign-replay.mjs';
import {offerOf} from './mission-offers.mjs';

export const isApart=definition=>!!definition?.apart;
const done=(state,id)=>!!(state?.resolved?.includes(id)||state?.completed?.includes(id));
const count=value=>Number.isSafeInteger(value)&&value>0?value:0;

// Why this pilot cannot fly it now, or ''.
export function apartReason(state,definition){
  return done(state,definition.apart.after)?'':'Finish the campaign to open this flight.';
}
// The Journal's rows: only flights the pilot may fly.
export function apartLibrary(region,pilot,definitions){
  const state=region?.missionGraph;
  if(!state||!pilot)return [];
  return definitions.filter(definition=>isApart(definition)&&!definition.retired&&!apartReason(state,definition))
    .map(definition=>({missionId:definition.id,title:definition.title,premise:definition.premise,year:definition.apart.year,flown:count(pilot.account?.apartFlights?.[definition.id])}));
}

// `apart.empty`: nobody but the mission's own ships is there.
export function emptySystem(world){
  for(const field of ['traffic','targets']){const list=world?.[field];if(Array.isArray(list))list.length=0;else list?.clear();}
}

export function prepareApartFlight(liveRegion,livePilot,missionId,definitions,{sessionId}={}){
  const live=liveRegion?.missionGraph,key=livePilot&&missionPilotKey(livePilot),definition=definitions.find(row=>row.id===missionId&&isApart(row));
  if(!live||!key||!definition)return {ok:false,reason:'This flight is unavailable.'};
  const closed=apartReason(live,definition);if(closed)return {ok:false,reason:closed};
  const systemId=pilotSystemId(liveRegion,livePilot);
  if(!systemId||!livePilot.docked||!livePilot.portId)return {ok:false,reason:'Dock before starting this flight.'};
  const cargo=replayCargoReason(livePilot,definition);if(cargo)return {ok:false,reason:cargo};
  const region=createRegion(),offer=offerOf(definition),world=region.get(offer.systemId),site=world?.sites.find(row=>row.id===offer.portId);
  if(definition.apart.empty)emptySystem(world);
  if(definition.apart.empty)region.emptyPorts=true;// the port view reads this: nobody trades, sells or talks here
  region.trainingReplay=true;// the same transient flag as a replay: no pay, loot, trade or word of mouth
  if(!site)return {ok:false,reason:'The mission berth is unavailable.'};
  const pilot=buildReplayPilot(world,site,offer,definition,livePilot,key,sessionId??livePilot.id);
  region.missionOnline=new Set([key]);
  region.missionRewardAdapter={seed:()=>'replay',nonce:()=>'replay',draw:()=>null};
  const state=initializeMissionSystem(region,definitions);
  Object.assign(state,{year:live.year,flags:structuredClone(live.flags??{}),resolved:[...(live.resolved??[])],completed:[...(live.completed??[])],apart:definition.id,shownYear:definition.apart.year});
  if(!missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:state.worldRevision},definitions))return {ok:false,reason:state.notice||'This flight could not be prepared.'};
  const run=state.runs.at(-1);
  return {ok:true,region,pilot,run,checkpoint:{key,apart:true,runId:null,sessionRunId:run.id,missionId:definition.id,replayId:crypto.randomUUID(),berth:{systemId,portId:livePilot.portId}}};
}

// The debrief of a finished flight. The first call after a success records it on the live account; `commit` saves.
// Every pilot who flew it, the starter or a follower, settles for themself.
export function settleApartFlight(livePilot,replay,commit){
  const key=livePilot&&missionPilotKey(livePilot),checkpoint=replay?.checkpoint,run=replay?.region?.missionGraph?.runs.find(row=>row.id===checkpoint?.sessionRunId);
  if(!checkpoint?.apart||!run||!livePilot?.account||!run.members?.some(member=>member.id===key))return {ok:false,canApply:false,reason:'This flight is unavailable.'};
  const status=['success','failure'].includes(run.stage)?run.stage:null,base={ok:true,apart:true,canApply:false,missionId:checkpoint.missionId,status,title:run.title,year:run.definitionSnapshot?.apart?.year,epilogue:run.definitionSnapshot?.apart?.closing??''};
  const settled=replay.settledKeys??=new Set();
  if(status!=='success'||settled.has(key))return {...base,applied:settled.has(key),reason:status?'':'Finish the flight first.'};
  const flights=livePilot.account.apartFlights??={},before=flights[checkpoint.missionId];
  flights[checkpoint.missionId]=Math.min(9999,count(before)+1);
  try{commit?.();}catch(error){
    if(before===undefined)delete flights[checkpoint.missionId];else flights[checkpoint.missionId]=before;
    throw error;
  }
  settled.add(key);
  return {...base,applied:true,reason:''};
}
