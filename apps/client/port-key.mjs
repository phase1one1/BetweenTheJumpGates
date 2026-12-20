// What the port desk compares to decide "redraw?". tickPilotSides (npc-engagement.mjs) counts these account fields down on every
// tick after a fight, and the desk never shows the countdown, so leaving them in the key rebuilt the whole port screen (every
// Outfitter tile image, with its listeners) 15 times a second (soak 2026-11-28). A redraw between mousedown and mouseup also
// swallows the click on "Repair ship" and "Pay local fine" (owner 2026-11-29). Only the countdown is hidden: a side or an
// attacked faction appearing or ending still changes the key.
const HIDDEN=['grudge'];
const SIDES=['contractSide','missionSide'];
const timerless=side=>side&&typeof side==='object' ? Object.fromEntries(Object.entries(side).filter(([key])=>key!=='seconds')) : side;
export function portAccountView(account){
  if(!account||typeof account!=='object')return account;
  const timed=SIDES.some(key=>account[key]&&typeof account[key]==='object')||(account.attackedFactions&&typeof account.attackedFactions==='object');
  if(!timed&&!HIDDEN.some(key=>key in account))return account;
  const view={};
  for(const key in account){
    if(HIDDEN.includes(key))continue;
    view[key]=SIDES.includes(key) ? timerless(account[key]) :
      key==='attackedFactions'&&account[key]&&typeof account[key]==='object' ? Object.keys(account[key]).sort() : account[key];
  }
  return view;
}

// The mission view carries per-second counters while a run is active, in `active` and again in its `activeRuns` row: the time limit, objective
// progress text such as "12 / 60 s" (hold and scan objectives, mission-system.mjs objectiveResult) and the customs scan meter in `detection`. The desk never shows them (the mission
// UI has its own key), so they stay out of the desk key; a status change, a new offer or a new run still changes it.
const withoutCounters=run=>{
  if(!run||typeof run!=='object')return run;
  const {timeLeft,detection,scans,objectives,...rest}=run;
  return {...rest,...(Array.isArray(objectives)&&{objectives:objectives.map(({progress,...row})=>row)})};
};
export function portMissionView(mission){
  if(!mission?.active&&!mission?.activeRuns?.length)return mission;
  return {...mission,active:withoutCounters(mission.active),...(mission.activeRuns&&{activeRuns:mission.activeRuns.map(withoutCounters)})};
}

// The change keys of the other screens, as pure functions so redraw-churn.test.mjs can call them on real state. Each returns the list
// of values the screen compares (hash it with stateKey). Anything that changes every tick must stay out of these lists.
/** The port desk: what its render() redraws on (port-desk.js). */
export function portDeskParts({visibleReceipt,p,m,state,psi,zoneIds,selected}){
  const market=selected==='market';
  // Passing freighters change the commodity stock shown in the Trading post.
  return [visibleReceipt,portAccountView(p.account),p.training?.ranks,p.loadoutId,p.armor,p.hull,p.shield,p.ammo,p.mountAmmo,m.choice,state.landingNews,state.rareConsignments??state.rareConsignment,market?state.marketStock:undefined,market?state.marketPrices:undefined,market?state.warEconomy:undefined,psi,state.missionStock,portMissionView(state.missionSystem),state.missionSystem?.year,state.socialArt,zoneIds,market?[state.tradeRequest,state.tradeRestricted,state.exchange&&[state.exchange.kind,state.exchange.id,!!state.exchange.merchant],(state.pilots??[]).map(o=>[o.id,o.name,o.docked,o.jump,o.portId])]:null];
}
/** Bonded Storage (bonded-storage.js render). */
export function bondedStorageParts({ready,modelVersion,pilot,search,pending,refusalText}){
  return [ready,modelVersion,pilot?.account?.items,pilot?.account?.hardwareMounts,pilot?.account?.installedItemId,pilot?.training?.ranks,pilot?.loadoutId,search,!!pending,refusalText];
}
/** The mission system UI: journal, scenes, offers (mission-system-ui.js update). */
// The time-limit countdown ticks every second and is drawn straight into its own line, so it never forces the mission screen to rebuild.
// The flight scan rows (`scans`) change every tick and are drawn straight into the flight readout, so they stay out of it too.
const withoutClock=row=>row&&(row.timeLeft!==undefined||row.scans!==undefined)?{...row,timeLeft:undefined,scans:undefined}:row;
const modelWithoutClock=model=>model&&(model.active?.timeLeft!==undefined||model.active?.scans!==undefined||model.activeRuns?.some(row=>row.timeLeft!==undefined||row.scans!==undefined))?
  {...model,...(model.active&&{active:withoutClock(model.active)}),...(model.activeRuns&&{activeRuns:model.activeRuns.map(withoutClock)})}:model;
export function missionUiParts({model,state,pilot,rangerReady}){
  return [modelWithoutClock(model),!pilot?.docked,Boolean(pilot?.jump),Boolean(pilot?.disabled),Boolean(pilot?.trainingRecoverySeconds),pilot?.portId,state.systemId,pilot?.flightAssist!==false,Boolean(state.fullMomentum),Boolean(rangerReady),pilot?.account?.missionReceipts,pilot?.account?.missionResults,pilot?.account?.patrons?.haven,pilot?.account?.patrons?.compact];
}
/** One tile of the boarding loot screen (boarding-loot.js): the tile is rebuilt when this changes. */
export function lootTileSignature(item,pilot){
  return JSON.stringify([item,pilot.loadoutId,pilot.account.installedItemId,pilot.account.hardwareMounts]);
}
