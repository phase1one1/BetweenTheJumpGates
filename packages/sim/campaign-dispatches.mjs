import {activeBelligerents} from './faction-war.mjs';

// These reports describe the same war and occupation states the fleet planner uses.
const occupation={id:'narn-occupation',systemId:'narn',speaker:'Narn Relief Anchorage',headline:'Narn under occupation',
  text:'Narn has surrendered. Centauri patrols are on gate duty; the Narn Relief Anchorage remains open to civilian traffic.'};
const liberation={id:'narn-liberation',systemId:'narn',speaker:'Narn Relief Anchorage',headline:'Narn occupation ends',
  text:'Centauri occupation patrols have withdrawn and Narn patrols have resumed gate duty. The Narn Relief Anchorage remains open to civilian traffic.'};
const borderWar={id:'centauri-narn-war',systemId:'epsilon',speaker:'Epsilon Flight Control',headline:'Centauri and Narn at war',
  text:'With President Clark sworn in, there’s more news from the border. The Centauri and Narn are at war. Expect more warships near Ragesh and Quadrant 14. Supply crews are already taking longer routes to reach families on both sides.'};

const warActive=(state,id)=>activeBelligerents(state?.year??2258,state?.flags??{}).some(row=>row.id===id);
const centauriNarnWar=state=>warActive(state,'centauri-narn-war');
export const narnOccupied=state=>warActive(state,'centauri-narn-occupation');

// Historic dispatches are written only by an observed transition, never inferred on save load.
export function campaignDispatches(region){return (region.missionGraph?.campaignDispatches??[]).map(row=>({...row}));}

export function currentCampaignDispatch(region,systemId){
  const state=region.missionGraph;
  if(systemId==='epsilon'&&centauriNarnWar(state))return {...borderWar};
  if(systemId!=='narn')return null;
  if(narnOccupied(state))return {...occupation};
  return (state?.year??2258)>=2261?{...liberation}:null;
}

const rules=[{read:centauriNarnWar,entered:borderWar,
  allowEnter:(before,state)=>before.year===2258&&state.year===2259},
  {read:narnOccupied,entered:occupation,left:liberation,
  allowExit:(before,state)=>(state.year??2258)>=2261&&(state.year??2258)>before.year}];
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
