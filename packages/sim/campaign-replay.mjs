import {createRegion,pilotSystemId} from './regional.mjs';
import {initializeMissionSystem,missionOrder} from './mission-system.mjs';
import {missionPilotKey,missionTransaction} from './mission-scenarios.mjs';
import {offerOf} from './mission-offers.mjs';
import {chosenChoices} from './mission-result.mjs';
import {missionArtOutcome} from './mission-art.mjs';
import missionArt from '../../content/missions/mission-art.json' with {type:'json'};
import {applyAccessChanges} from './consequences.mjs';
import {testMissionPredicate} from './mission-predicates.mjs';
import {addPilot,interactionPoint} from './flight.mjs';
import {combatSystems} from './flight-combat.mjs';
import {clearNavyMark} from './npc-engagement.mjs';
import {resolvePilotLoadoutSafe,describeLoadout,defaultLoadoutId} from './flight-content.mjs';

// Replay records and rooms are separate from the official run and its reward receipt.
const copy=value=>structuredClone(value);
const chapter=definition=>definition?.kind==='campaign'&&Number.isInteger(definition.chapter);
const definitionFor=(run,definitions)=>definitions.find(d=>d.id===run.definitionId&&chapter(d));
const member=(run,key)=>run.members?.some(m=>m.id===key);
const worker=(run,key)=>member(run,key)&&(!run.rewardV2?.frozen||run.rewardV2.frozen.claims?.[key]?.worker===true);
const storyFlags={
  'ch1-firing-line':['ch1.report','ch1.reportCasting','ch1.raiderLog','ch1.bondReceipt'],
  'ch1-mind-war':['ch1.ionaRegistered','ch1.ionaFate'],
  'ch1-chrysalis':['ch1.mordenAnswer','ch1.mordenWant','ch1.mordenAsked','ch1.ruskHidden','ch1.ioScan','ch1.ruskRecord','ch1.ruskShift'],
  'ch2-geometry':['ch2.navLog','ch2.elricGift'],
  'ch2-coming-of-shadows':['ch2.berths','ch2.berthsShared','ch2.lane','ch2.reliefSurvived'],
  'ch2-twilight':['ch2.clinicCargo','ch2.clinicOpen','ch2.sanctuaryTender','ch2.sanctuaryBounty','ch2.sanctuaryDecoy','ch2.sanctuaryCruiser','ch2.narnWounded'],
  'ch3-severed-dreams':['ch3.cutter','ch3.lane'],
  'ch3-ship-of-tears':['ch3.manifest','ch3.manifestCut'],
  'ch3-shadow-dancing':['ch3.patronRoute','ch3.neshara','ch3.lirenn','ch3.mordenCase']
};
const chapterRuns=(state,definitions)=>state.runs.filter(run=>(run.definitionSnapshot??definitions.find(d=>d.id===run.definitionId))?.kind==='campaign');

function applyReason(state,original,key,definitions){
  if(!original||original.stage!=='success')return 'Failed or abandoned chapter outcomes are practice only.';
  if(!member(original,key))return 'You did not participate in this run; replay is unavailable.';
  if((original.members?.length??0)!==1||Object.keys(original.rewardV2?.slots??{}).length>1)return 'Shared missions can be replayed for practice only.';
  if(!worker(original,key))return 'Your participation was not reward-eligible; replay is practice only.';
  const runs=chapterRuns(state,definitions),index=runs.indexOf(original);
  if(index<0||runs.slice(index+1).length)return 'A later chapter mission has already been accepted.';
  return '';
}

function officialOutcome(run,replacement,definition){
  if(!run&&!replacement)return null;
  const choices=replacement?.choices??(run?chosenChoices(run.definitionSnapshot??definition,run.history):[]);
  const optional=replacement?.optional??(run?.history??[]).flatMap(event=>event.optional?[event.optional]:[]);
  // Legacy revisions have no choice IDs. Their art is unknown, even when the superseded run has a plate.
  const art=replacement?replacement.art:missionArtOutcome(missionArt,run?.definitionId,run);
  return {status:replacement?.status??run?.stage,choices:choices.map(({label,consequence})=>({label,consequence})),optional:optional.map(({label,status})=>({label,status})),epilogue:replacement?.epilogue??run?.epilogue??'',...(art&&{art})};
}

export function replayLibrary(region,pilot,definitions){
  const state=region?.missionGraph,key=pilot&&missionPilotKey(pilot);
  if(!state||!key)return [];
  const terminalByDefinition=new Map(),pilotRuns=new Map();
  for(const run of state.runs){
    if(!definitionFor(run,definitions)||!['success','failure','abandoned'].includes(run.stage))continue;
    terminalByDefinition.set(run.definitionId,run);
    if(member(run,key))pilotRuns.set(run.definitionId,run);
  }
  const visible=new Set([...(state.resolved??[]),...(state.completed??[])]);
  // Preserve a pilot's own archived terminal record even if an old save lacks its resolved index.
  for(const id of pilotRuns.keys())visible.add(id);
  return definitions.filter(definition=>chapter(definition)&&visible.has(definition.id)).map(definition=>{
    const id=definition.id;
    const personal=pilotRuns.get(id),run=personal??terminalByDefinition.get(id),replayable=!!personal&&!definition.retired;
    // A retired mission keeps its archived outcome but cannot be prepared again (missionOrder refuses it): its story moved on.
    const reason=definition.retired?'This mission was folded into a later chapter mission; replay that one instead.':run?(personal?applyReason(state,run,key,definitions):'This mission was resolved by another pilot; replay is unavailable.'):
      state.completed?.includes(id)?'Success is recorded; detailed mission history is unavailable.':'The mission is resolved, but its outcome is unavailable.';
    const revised=run&&state.replayOutcomes?.[run.id];
    const official=run?officialOutcome(run,revised,definition):state.completed?.includes(id)?{status:'success',choices:[],optional:[],epilogue:''}:null;
    return {missionId:id,title:definition.title,chapter:definition.chapter,...(run&&{runId:run.id}),replayable,canApply:replayable&&!reason,reason,official,...(revised&&{revised:true})};
  });
}

// Every mission that only opens after this one, directly or through others. A pilot who flew this mission again has them earlier in the list of
// runs, and their facts would close the mission: 4.1 is offered only while the Vorlons and the Shadows are here, and 4.2 sends them away.
function missionsAfter(id,definitions,runs){
  const known=[...definitions,...runs.map(run=>run.definitionSnapshot).filter(Boolean)],after=new Set();
  for(let size=-1;size!==after.size;){
    size=after.size;
    for(const row of known)if(row.id!==id&&[...(row.requirements?.resolved??[]),...(row.requirements?.completed??[])].some(before=>before===id||after.has(before)))after.add(row.id);
  }
  return after;
}
// Recover historical world flags from the actual archived path, never from the current era.
function flagsBefore(runs,overrides){
  const flags={};
  for(const run of runs){
    const definition=run.definitionSnapshot;let node;
    for(const event of run.history??[]){
      let effects=[];
      if(event.node){const branch=node?.branches?.find(b=>b.next===event.node);node=definition?.nodes?.[event.node];effects=[...(branch?.effects??[]),...(node?.enter??[])];}
      else if(event.choice)effects=node?.choices?.find(c=>c.id===event.choice)?.effects??[];
      for(const effect of effects)if(effect.type==='flag')flags[effect.key]=copy(effect.value);
    }
    for(const key of overrides?.[run.id]?.flagsUnset??[])delete flags[key];
    Object.assign(flags,copy(overrides?.[run.id]?.flags??{}));
  }
  return flags;
}

const cargoRequired=definition=>Math.max(0,...Object.values(definition.nodes).flatMap(node=>[...(node.enter??[]),...(node.choices??[]).flatMap(choice=>choice.effects??[]),...(node.branches??[]).flatMap(branch=>branch.effects??[])]).filter(effect=>effect.type==='cargo'&&!effect.register).map(effect=>effect.quantity??1));
// A replay flies the pilot's real ship (owner 2026-12-05): if it cannot carry the mission cargo the replay does not start, and the ship is never swapped.
export function replayCargoReason(livePilot,definition){
  const fit=resolvePilotLoadoutSafe(livePilot);
  if(!fit)return 'Your ship could not be read, so the replay cannot start.';
  const required=cargoRequired(definition);
  return fit.hull.cargoCrates<required?'This mission needs a bigger hold than your ship has ('+required+' crates). Fly a ship with a larger hold to replay it.':'';
}
export function replayStartReason(region,livePilot,runId,definitions){
  const run=region?.missionGraph?.runs.find(r=>r.id===runId),definition=run&&definitionFor(run,definitions);
  return definition?replayCargoReason(livePilot,definition):'';
}
// One replay pilot, built from a live pilot's real ship and an account copy. Only mission state is rewound: the live account is never
// touched while the copy flies, and replayCarryBack() returns the real changes (damage, ammunition, credits spent, fines paid) on the way out.
export function buildReplayPilot(world,site,offer,definition,livePilot,key,id){
  addPilot(world,id,livePilot.name);
  const pilot=world.pilots.get(id),fit=resolvePilotLoadoutSafe(livePilot)??describeLoadout(defaultLoadoutId);
  Object.assign(pilot,combatSystems(fit,livePilot.account));pilot.account=copy(livePilot.account);pilot.legalId=key;
  // The real ship's condition and magazines, not a fresh hull.
  for(const field of ['shield','armor','hull','ammo','capacitor'])if(Number.isFinite(livePilot[field]))pilot[field]=Math.min(livePilot[field],pilot['max'+field[0].toUpperCase()+field.slice(1)]??livePilot[field]);
  if(livePilot.mountAmmo&&typeof livePilot.mountAmmo==='object')pilot.mountAmmo=copy(livePilot.mountAmmo);
  // The copy flies with an empty hold so the mission cargo fits; the real hold stays untouched on the parked pilot and is never copied back.
  Object.assign(pilot.account,{crates:0,ore:0,commodityCargo:{},tradeEscrow:null,missionCargo:null});
  delete pilot.account.encounterTransit;
  const point=interactionPoint(site);Object.assign(pilot,{docked:true,portId:offer.portId,x:point.x,y:point.y,z:point.z});
  if(definition.requirements?.access)applyAccessChanges(pilot.account,[{kind:'access',...definition.requirements.access,grant:true}]);
  pilot.replayBaseline={credits:pilot.account.credits,shipGeneration:pilot.account.shipGeneration??0};
  return pilot;
}

// Copy back what a replay really changed on the real ship: damage, ammunition (never more than it had), credits spent (never gained),
// local fines paid with them, retrofit progress. Mission cargo, story items, permits, reputation, pull and loot stay in the replay copy. A ship lost in the replay is
// reported as lost; the caller runs the normal loss path on the live pilot. Returns {lost}.
export function replayCarryBack(livePilot,replayPilot,liveWorld){
  const base=replayPilot?.replayBaseline;
  if(!livePilot||!replayPilot?.account||!base)return {lost:false,skipped:true};
  if((replayPilot.account.shipGeneration??0)>base.shipGeneration||replayPilot.destroyed||!(replayPilot.hull>0))return {lost:true};
  const before={shield:livePilot.shield,armor:livePilot.armor,hull:livePilot.hull,ammo:livePilot.ammo,mountAmmo:copy(livePilot.mountAmmo??{}),credits:livePilot.account.credits,localHeat:copy(livePilot.account.localHeat??null),retrofit:copy(livePilot.account.activeRetrofit??null)};
  try{
    for(const field of ['shield','armor','hull']){
      const max=livePilot['max'+field[0].toUpperCase()+field.slice(1)];
      if(Number.isFinite(replayPilot[field]))livePilot[field]=Math.max(0,Math.min(replayPilot[field],Number.isFinite(max)?max:replayPilot[field]));
    }
    if(Number.isFinite(replayPilot.ammo))livePilot.ammo=Math.max(0,Math.min(replayPilot.ammo,livePilot.maxAmmo??replayPilot.ammo));
    for(const [mount,rounds] of Object.entries(replayPilot.mountAmmo??{}))if(Number.isFinite(rounds)&&mount in (livePilot.mountAmmo??{}))livePilot.mountAmmo[mount]=Math.max(0,rounds);
    const spent=Math.max(0,base.credits-replayPilot.account.credits);
    if(Number.isFinite(spent)&&spent>0)livePilot.account.credits=Math.max(0,livePilot.account.credits-spent);
    for(const systemId of base.finesPaid??[]){
      if(livePilot.account.localHeat?.[systemId])livePilot.account.localHeat[systemId]=0;
      clearNavyMark(liveWorld,livePilot.account,systemId);
    }
    if(livePilot.account.activeRetrofit&&replayPilot.account.activeRetrofit)livePilot.account.activeRetrofit=copy(replayPilot.account.activeRetrofit);
  }catch(error){
    // One failure stays local: the live ship keeps what it had.
    Object.assign(livePilot,{shield:before.shield,armor:before.armor,hull:before.hull,ammo:before.ammo,mountAmmo:before.mountAmmo});
    livePilot.account.credits=before.credits;if(before.localHeat)livePilot.account.localHeat=before.localHeat;if(before.retrofit)livePilot.account.activeRetrofit=before.retrofit;
    return {lost:false,error};
  }
  return {lost:false};
}

// A pilot who follows the starter into the same replay (co-op, owner 2026-12-05). They need not have flown the original run: they get a
// practice copy of their own account in the replay region, and the live world never hears about them.
export function addReplayFollower(replay,livePilot,definitions,{sessionId}={}){
  const region=replay?.region,key=livePilot&&missionPilotKey(livePilot),definition=definitions.find(d=>d.id===replay?.checkpoint?.missionId&&(chapter(d)||d.apart));
  if(!region||!key||!definition||!sessionId)return {ok:false,reason:'The replay is unavailable.'};
  const offer=offerOf(definition),world=region.get(offer.systemId),site=world?.sites.find(s=>s.id===offer.portId);
  if(!site)return {ok:false,reason:'The mission berth is unavailable.'};
  if(world.pilots.has(sessionId)||region.missionOnline.has(key))return {ok:false,reason:'You are already in this replay.'};
  const cargoReason=replayCargoReason(livePilot,definition);if(cargoReason)return {ok:false,reason:cargoReason};
  const pilot=buildReplayPilot(world,site,offer,definition,livePilot,key,sessionId);
  // Same compact as the starter, so the replayed branch reads the same for everyone.
  if(definition.id==='ch3-shadow-dancing')pilot.account.patrons={...(pilot.account.patrons??{}),compact:replay.pilot?.account?.patrons?.compact??null};
  region.missionOnline.add(key);
  return {ok:true,pilot};
}

export function prepareCampaignReplay(liveRegion,livePilot,runId,definitions,{sessionId}={}){
  const state=liveRegion?.missionGraph,key=livePilot&&missionPilotKey(livePilot),original=state?.runs.find(run=>run.id===runId);
  const definition=original&&definitionFor(original,definitions),systemId=liveRegion&&pilotSystemId(liveRegion,livePilot);
  if(!definition||!['success','failure','abandoned'].includes(original.stage)||!member(original,key))return {ok:false,reason:'Only a terminal chapter run you participated in can be replayed.'};
  if(!systemId||!livePilot.docked||!livePilot.portId)return {ok:false,reason:'Dock before starting a replay.'};
  const region=createRegion(),offer=offerOf(definition),world=region.get(offer.systemId);
  region.trainingReplay=true; // Transient region flag also covers newly registered hyperspace worlds.
  if(!world)return {ok:false,reason:'The mission berth is unavailable.'};
  const site=world.sites.find(s=>s.id===offer.portId);
  if(!site)return {ok:false,reason:'The mission berth is unavailable.'};
  const cargoReason=replayCargoReason(livePilot,definition);if(cargoReason)return {ok:false,reason:cargoReason};
  const id=sessionId??livePilot.id;
  const pilot=buildReplayPilot(world,site,offer,definition,livePilot,key,id);
  region.missionOnline=new Set([key]);
  // Inert isolated adapter makes the standard mission engine usable without generating rewards.
  region.missionRewardAdapter={seed:()=> 'replay',nonce:()=> 'replay',draw:()=>null};
  const replayState=initializeMissionSystem(region,definitions),later=missionsAfter(definition.id,definitions,state.runs),
    before=state.runs.slice(0,state.runs.indexOf(original)).filter(run=>!later.has(run.definitionId));
  replayState.resolved=[...(definition.requirements?.resolved??[])];
  replayState.completed=[...(definition.requirements?.completed??[])];
  replayState.flags=flagsBefore(before,state.replayOutcomes);
  // The first year in which the mission is offered: 5.1 opens in 2262, or in 2261 to a pilot who has flown 5.0.
  const {minYear,maxYear,when}=definition.requirements??{};
  replayState.year=minYear??(2257+definition.chapter);
  while(when&&replayState.year<(maxYear??0)&&!testMissionPredicate(when,replayState))replayState.year++;
  // The old run's branch is evidence of its compact even if the account later changed.
  if(definition.id==='ch3-shadow-dancing'){
    const nodes=new Set((original.history??[]).map(event=>event.node));
    const compact=nodes.has('quill')?'vorlon':nodes.has('shadowBrief')?'shadow':null;
    pilot.account.patrons={...(pilot.account.patrons??{}),compact};
  }
  const accepted=missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:replayState.worldRevision},definitions);
  if(!accepted)return {ok:false,reason:replayState.notice||'The archived mission could not be prepared.'};
  return {ok:true,region,pilot,run:replayState.runs.at(-1),checkpoint:{key,runId:original.id,sessionRunId:replayState.runs.at(-1).id,missionId:definition.id,replayId:crypto.randomUUID(),baselineReplayId:state.replayOutcomes?.[original.id]?.replayId??null,berth:{systemId,portId:livePilot.portId}}};
}

export function projectCampaignReplay(liveRegion,livePilot,replay,definitions){
  const state=liveRegion?.missionGraph,key=livePilot&&missionPilotKey(livePilot),checkpoint=replay?.checkpoint;
  if(!checkpoint||!key||checkpoint.key!==key||!replay.pilot||missionPilotKey(replay.pilot)!==key)return {ok:false,canApply:false,reason:'Replay identity does not match.'};
  const original=state?.runs.find(run=>run.id===checkpoint.runId),run=replay.region?.missionGraph?.runs.find(r=>r.id===checkpoint.sessionRunId);
  if(!original||original.definitionId!==checkpoint.missionId||!run||run.definitionId!==checkpoint.missionId)return {ok:false,canApply:false,reason:'Replay checkpoint is unavailable.'};
  const terminal=run.stage==='success'||run.stage==='failure';
  const reason=!terminal?'Finish the replay to settle its outcome.':(state.replayOutcomes?.[original.id]?.replayId??null)!==checkpoint.baselineReplayId?'The official outcome changed since this replay began.':applyReason(state,original,key,definitions);
  const flags={};
  const flagsUnset=[];
  for(const flag of storyFlags[run.definitionId]??[])if(Object.hasOwn(replay.region.missionGraph.flags,flag))flags[flag]=copy(replay.region.missionGraph.flags[flag]);else if(run.stage==='failure')flagsUnset.push(flag);
  const prior=officialOutcome(original,state.replayOutcomes?.[original.id],definitionFor(original,definitions));
  const art=missionArtOutcome(missionArt,run.definitionId,run);
  const changedFlags=[...Object.entries(flags).filter(([name,value])=>!Object.is(state.flags[name],value)).map(([name,value])=>({name,before:state.flags[name]??null,after:value})),...flagsUnset.filter(name=>Object.hasOwn(state.flags,name)).map(name=>({name,before:state.flags[name],after:null}))];
  return {ok:true,canApply:!reason,reason,applied:!!replay.applied,missionId:run.definitionId,status:terminal?run.stage:null,prior,choices:chosenChoices(run.definitionSnapshot,run.history),optional:(run.history??[]).filter(e=>e.optional).map(e=>copy(e.optional)),epilogue:run.epilogue??'',...(art&&{art}),flags,flagsUnset,changedFlags};
}

export function applyCampaignReplay(liveRegion,livePilot,replay,definitions,commit){
  const preview=projectCampaignReplay(liveRegion,livePilot,replay,definitions);
  const state=liveRegion?.missionGraph,checkpoint=replay?.checkpoint;
  if(preview.ok&&replay.applied)return {ok:true,applied:false,reason:'Already applied.',preview};
  if(!preview.ok||!preview.canApply)return {ok:false,applied:false,reason:preview.reason,preview};
  return missionTransaction(liveRegion,()=>{
    Object.assign(state.flags,copy(preview.flags));
    for(const flag of preview.flagsUnset)delete state.flags[flag];
    (state.replayOutcomes??={})[checkpoint.runId]={replayId:checkpoint.replayId,missionId:checkpoint.missionId,status:preview.status,choices:copy(preview.choices),optional:copy(preview.optional),epilogue:preview.epilogue,...(preview.art&&{art:preview.art}),flags:copy(preview.flags),flagsUnset:copy(preview.flagsUnset)};
    state.revision++;state.worldRevision++;
    return {ok:true,applied:true,reason:'',preview};
  },()=>{commit?.();replay.applied=true;});
}
