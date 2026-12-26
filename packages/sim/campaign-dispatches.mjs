import {activeBelligerents} from './faction-war.mjs';

// These reports describe the same war and occupation states the fleet planner uses.
const occupation={id:'narn-occupation',systemId:'narn',speaker:'Narn Relief Anchorage',headline:'Narn under occupation',
  text:'Narn has surrendered. Centauri patrols are on gate duty; the Narn Relief Anchorage remains open to civilian traffic.'};
const liberation={id:'narn-liberation',systemId:'narn',speaker:'Narn Relief Anchorage',headline:'Narn occupation ends',
  text:'Centauri occupation patrols have withdrawn and Narn patrols have resumed gate duty. The Narn Relief Anchorage remains open to civilian traffic.'};
const borderTension={id:'centauri-narn-border',systemId:'epsilon',speaker:'Epsilon Flight Control',headline:'Centauri and Narn close to war',
  text:'With President Clark sworn in, there’s more news from the border. Centauri and Narn warships are firing on each other near Ragesh and Quadrant 14. Neither government has declared war yet. Keep clear of the warships if you fly there.'};
const borderWar={id:'centauri-narn-war',systemId:'epsilon',speaker:'Epsilon Flight Control',headline:'Centauri and Narn at war',
  text:'The Narn Regime has declared war on the Centauri Republic. Expect more warships near Ragesh and Quadrant 14. Supply crews are already taking longer routes to reach families on both sides.'};

const warActive=(state,id)=>activeBelligerents(state?.year??2258,state?.flags??{}).some(row=>row.id===id);
// The fleets of the war row fight from the first day of 2259. The declaration comes later, as a story event.
const borderFighting=state=>warActive(state,'centauri-narn-war');
const centauriNarnWar=state=>borderFighting(state)&&state?.flags?.['canon.narnWarDeclared']===true;
// A save from before the declaration had its own flag has already been told about the war, or flown the relief run that followed it.
const toldOfWar=state=>!!state?.campaignDispatches?.some(row=>row.id===borderWar.id)||Object.hasOwn(state?.flags??{},'ch2.reliefSurvived');
export const narnOccupied=state=>warActive(state,'centauri-narn-occupation');

// Historic dispatches are written only by an observed transition, never inferred on save load.
// A save may have logged Narn's freedom at the turn of 2261, before the day it now comes: that report waits until it is true.
export function campaignDispatches(region){
  const state=region.missionGraph,early=narnOccupied(state);
  return (state?.campaignDispatches??[]).filter(row=>!early||row.id!==liberation.id).map(row=>({...row}));
}

export function currentCampaignDispatch(region,systemId){
  const state=region.missionGraph;
  if(systemId==='epsilon'&&borderFighting(state))return {...(centauriNarnWar(state)||toldOfWar(state)?borderWar:borderTension)};
  if(systemId!=='narn')return null;
  if(narnOccupied(state))return {...occupation};
  return (state?.year??2258)>=2261?{...liberation}:null;
}

const rules=[{read:borderFighting,entered:borderTension,
  allowEnter:(before,state)=>before.year===2258&&state.year===2259},
  {read:centauriNarnWar,entered:borderWar},
  {read:narnOccupied,entered:occupation,left:liberation,
  allowExit:(before,state)=>(state.year??2258)>=2261}];
export const captureCampaignDispatchState=state=>({year:state.year??2258,values:rules.map(rule=>rule.read(state))});

// Called around a live campaign effect, in the same transaction as its run.
export function recordCampaignDispatchTransitions(state,run,before){
  for(const [i,rule] of rules.entries()){
    const now=rule.read(state);if(now===before.values[i])continue;
    if(now&&rule.allowEnter&&!rule.allowEnter(before,state))continue;
    if(!now&&rule.allowExit&&!rule.allowExit(before,state))continue;
    const entry=now?rule.entered:rule.left;if(!entry)continue;
    const log=state.campaignDispatches??=[],own=run.dispatches??=[];
    if(!log.some(row=>row.id===entry.id))log.push({...entry});
    if(!own.some(row=>row.id===entry.id))own.push({...entry});
  }
}

// A v7 run may have passed surrender before this feature existed. Keep its
// debrief informative without inventing a historical transition in the log.
export function reconcileRunDispatch(state,run){
  if(run.definitionId==='ch2-twilight' && state.flags?.['canon.narnSurrender'] && narnOccupied(state) && !run.dispatches?.some(row=>row.id===occupation.id))
    (run.dispatches??=[]).push({...occupation});
}
