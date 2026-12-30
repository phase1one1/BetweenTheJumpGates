import {missionTransaction} from '../../packages/sim/mission-scenarios.mjs';
import {validateMissionDefinitions} from '../../packages/sim/mission-graph.mjs';
import {keptPagesView} from '../../packages/sim/kept-pages.mjs';
import {applyCampaignZones} from '../../packages/sim/campaign-era.mjs';
import {advanceMissionSystem,initializeMissionSystem,missionOrder,missionSystemView,autoJoinMissions} from '../../packages/sim/mission-system.mjs';
import {emergencySupplyOrders,missionContractBatches} from '../../packages/sim/mission-contracts.mjs';
import {districtRecords} from '../../packages/sim/ground-districts.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {canStore} from '../../packages/sim/outfit-storage.mjs';
import {influenceView,pilotContactsView,contactTrustGates,pilotAccessView} from '../../packages/sim/consequences.mjs';
import {contactOutfitIds,contactRelationshipView} from '../../packages/sim/contact-relationships.mjs';
import {psiView} from '../../packages/sim/psi-heat.mjs';
import {effectivePrices,effectiveMissionStock,warEconomyMap} from '../../packages/sim/war-economy.mjs';
import {systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {resolveSystemAuthority} from '../../packages/sim/system-authority.mjs';
import {commercialContext} from '../../packages/sim/commercial-terms.mjs';
import {systemStanceFor} from './chart-reports.mjs';
export {systemStanceFor};
import {missionPilotKey} from '../../packages/sim/mission-scenarios.mjs';
import {missionHailsFor} from '../../packages/sim/mission-hails.mjs';
import {missionParts,withoutSent} from '../../packages/sim/sent-on-change.mjs';
import {battleCueFor} from '../../packages/sim/clash-aid.mjs';
import {missionBeatsFor} from '../../packages/sim/mission-beats.mjs';
import {createCommsLog} from '../../packages/sim/comms-log.mjs';
import {campaignDispatches} from '../../packages/sim/campaign-dispatches.mjs';
import {validateCanonVoices} from '../../packages/sim/canon-speakers.mjs';
import {wordTick} from '../../packages/sim/venue-word-settle.mjs';
import {admitSharedRewards,collectSharedRewards,sharedClaimCollectible} from '../../packages/sim/mission-shared-rewards.mjs';

// Replicated chart data: {[systemId]:{top:[{faction,share}x3],controller:[...]}} from the canon envelope
// for the systems this pilot has discovered (a berth in portIntel, plus the current system). Lean is never included.
export function systemInfluenceFor(region,pilot,currentSystemId){
  const graph=region.missionGraph,out={};
  const ids=new Set(Object.values(pilot.account.portIntel??{}).map(entry=>entry.systemId));
  if(currentSystemId)ids.add(currentSystemId);
  for(const id of [...ids].sort()){
    if(!region.has(id))continue;
    const authority=resolveSystemAuthority(id,{year:graph?.year,flags:graph?.flags});
    // The surrender flag persists beyond the occupation. Select the chart envelope
    // from live control without changing the saved flag or other consequences.
    const narnRegion=authority.nativeCulture==='narn';
    const chartGraph=narnRegion ? {...graph,flags:{...graph?.flags,'canon.narnSurrender':!!authority.occupation}} : graph;
    const row=influenceView(chartGraph,id);
    if(row){
      const controlling=narnRegion || authority.occupation ? [authority.authorityFaction] : row.controller;
      out[id]={...row,controller:controlling.filter(Boolean)};
    }else if(authority.authorityFaction)out[id]={top:[],controller:[authority.authorityFaction]};
  }
  return out;
}

// Replicated war chip data: {[systemId]:{war:1|2|3,label,shortage:[{id,name,pct}]}} for the current system and every berth in
// portIntel; quiet systems are omitted. No run ids, actors or relief numbers.
export function warEconomyFor(region,pilot,currentSystemId){
  const ids=new Set(Object.values(pilot.account.portIntel??{}).map(entry=>entry.systemId));
  if(currentSystemId)ids.add(currentSystemId);
  return warEconomyMap(region.missionGraph,[...ids].filter(id=>region.has(id)));
}

// Replicated pilot-screen list, this pilot only: {unresolved:n, list:[{id,name,band,debt:-1|0|1,home:{systemId,portId,label},available}]}.
// Only contacts the pilot has actually met. No numeric trust, flags, run ids or other pilots' records.
export function pilotContactsFor(region,pilot,definitions){
  const homeLabel=({systemId,portId})=>{
    const berth=region.get(systemId)?.sites.find(site=>site.id===portId)?.name?.split(' · ')[0],place=systemNames[systemId]??systemId;
    return !berth||berth===place?place:berth+', '+place;
  };
  const existing=pilotContactsView(pilot.account,region.missionGraph?.year??2258,homeLabel,region.missionGraph,definitions?contactTrustGates(definitions):null);
  return {...existing,list:existing.list.map(row=>{
    const relationship=contactRelationshipView(pilot.account,row.id,region.missionGraph);
    if(!relationship)return row;
    for(const offer of relationship.opportunities)offer.destination=homeLabel(offer);
    return {...row,relationship};
  })};
}

// Replicated pilot-screen list of station access zones, this pilot only:
// {stations:[{stationId,label,zones:[{id,label,status:'granted'|'available'|'locked'|'closed',held,default?,reason?,needs?}]}]}.
// Stations are those the pilot knows (a berth in portIntel, the current system) plus any where it holds a grant.
export function pilotAccessFor(region,pilot,currentSystemId){
  const known=new Set(Object.values(pilot.account.portIntel??{}).map(entry=>entry.systemId));
  if(currentSystemId)known.add(currentSystemId);
  return pilotAccessView(pilot.account,region.missionGraph,known);
}

// Replicated Psi Corps heat view (P6), this pilot only: {tier,name,band,sources:[x3],hiding,denial,fee,liaison}. Coarse band, never the
// exact heat, no run ids, nothing about other pilots. See psiView in packages/sim/psi-heat.mjs.
export function pilotPsiFor(region,pilot,currentSystemId){
  const graph=region.missionGraph,world=region.get(currentSystemId);
  const portIds=(world?.sites??[]).filter(site=>site.kind==='port'&&!site.destroyed).map(site=>site.id);
  return psiView(pilot.account,{systemId:currentSystemId,portId:pilot.docked?pilot.portId:null,docked:!!pilot.docked,year:graph?.year??2258,flags:graph?.flags??{},portIds});
}

const PORTS_PER_TICK=2;
// Definitions that passed validation in this process. Every room and every replay is given the same authored ones.
const passed=new WeakSet();
/** New postings, with the old object for each one that has not changed, so that only those that differ are validated. */
function keepUnchanged(postings,before){
  const old=new Map(before.map(definition=>[definition.id,definition]));
  return postings.map(definition=>{const was=old.get(definition.id);return was&&JSON.stringify(was)===JSON.stringify(definition)?was:definition;});
}
export function attachMissionEngine(room,authored,checkpoint){
  const region=room.region,state=initializeMissionSystem(region,authored);
  const seed=region.get('epsilon').incidentSeed || 'epsilon';
  // The per-port board is rebuilt from the campaign state and never saved.
  // An accepted contract lives on in its run (definitionSnapshot); the graph keeps only localEffects, and accounts keep contractsDone.
  const batches=()=>{const graph=region.missionGraph;return missionContractBatches(seed,graph.year,graph.contractEpoch??0,{flags:graph.flags,graph});};
  const boardKey=()=>{const graph=region.missionGraph;return JSON.stringify([graph.year,graph.contractEpoch??0,graph.flags,emergencySupplyOrders(graph),districtRecords(graph)]);};
  if(state.generated||state.contractsBoard!==undefined||state.contractsYear!==undefined)
    missionTransaction(region,()=>{delete region.missionGraph.generated;delete region.missionGraph.contractsBoard;delete region.missionGraph.contractsYear;},checkpoint);
  let builtKey=boardKey(),definitions=[...authored,...[...batches()].flat()],pending=null;
  validateMissionDefinitions(definitions,{passed});applyCampaignZones(region);
  // Node voices follow the canon speaker rules (registered, in year, labelled, phrases once per mission), and pivot lines
  // (spec 3.6) may stand in any authored text, so every authored definition is checked once.
  validateCanonVoices(authored);
  // Per-pilot comms log (in memory, owner-only); shared with flight-comms through the room.
  const commsLog=room.commsLog??=createCommsLog(),commsSent=new WeakMap();
  // A new board takes a few ports a tick, so the tick that ends a contract or a story step does not wait for all of them; the old one stands until
  // the new one is whole. A pilot who takes a posting meanwhile gets the new board first, so no posting of the old one can be taken.
  function advanceBoard(ports){
    const key=boardKey();
    if(!region.missionGraph.contractRefresh&&builtKey===key){pending=null;return;}
    if(pending?.key!==key)pending={key,batches:batches(),rows:[]};
    const {rows}=pending;
    try{
      for(let n=0;n<ports;n++){
        const batch=pending.batches.next();
        if(!batch.done){
          const postings=keepUnchanged(batch.value,definitions);
          validateMissionDefinitions([...authored,...postings],{passed});rows.push(...postings);continue;
        }
        pending=null;
        const next=[...authored,...rows];validateMissionDefinitions(next,{passed});
        try{
          missionTransaction(region,()=>{region.missionGraph.worldRevision++;delete region.missionGraph.contractRefresh;},checkpoint);
          definitions=next;builtKey=boardKey();
        }catch(error){region.missionGraph.notice='New contracts could not be saved. Existing rewards remain safe.';}
        return;
      }
    }catch(error){pending=null;throw error;}
  }
  const dispatchSeen=new Map(),stories=new Set(authored.map(definition=>definition.id));
  room.onMessage('missionOrder',(client,order)=>{
    const world=locate(region,client.sessionId),pilot=world?.pilots.get(client.sessionId);
    if(!pilot)return;
    if(order?.action==='accept'&&!stories.has(order.missionId))try{advanceBoard(Infinity);}catch(error){try{region.onError?.(error,{contractBoard:true});}catch{}}
    missionOrder(region,pilot,order,definitions,checkpoint);
  });
  const influenceSent=new WeakMap(),contactsSent=new WeakMap(),accessSent=new WeakMap(),warSent=new WeakMap(),psiSent=new WeakMap(),stanceSent=new WeakMap(),missionSent=new WeakMap(),pagesSent=new WeakMap();
  /** Forget what this pilot's client has, so the next snapshot carries every part again: after a join or reconnect, or when a send failed. */
  const resend=pilot=>{
    commsSent.delete(pilot);influenceSent.delete(pilot);contactsSent.delete(pilot);accessSent.delete(pilot);warSent.delete(pilot);psiSent.delete(pilot);stanceSent.delete(pilot);missionSent.delete(pilot);pagesSent.delete(pilot);
  };
  return {
    resend,
    admit(pilot){
      resend(pilot);
      try{autoJoinMissions(region,[pilot],checkpoint);}catch(error){if(error?.storageFatal||region.storageFatal)throw error;try{region.onError?.(error,{missionAutoJoin:true});}catch{}}
      const key=missionPilotKey(pilot),runs=region.missionGraph.runs;
      const needs=runs.some(run=>run.policyVersion===2&&run.stage==='active'&&!Object.hasOwn(run.rewardV2?.slots??{},key));
      const cargo=pilot.account.missionCargo;
      // Mission cargo belongs to its run: once that run has ended (or was compacted away), nothing may still hold it.
      const stale=cargo&&typeof cargo.runId==='string'&&!runs.some(run=>run.id===cargo.runId&&run.stage==='active');
      if(needs||stale)missionTransaction(region,()=>{
        for(const run of region.missionGraph.runs)if(run.policyVersion===2&&run.stage==='active')admitSharedRewards(region,run,[pilot]);
        if(stale)delete pilot.account.missionCargo;
        region.missionGraph.worldRevision++;
      },checkpoint);
      this.collect(pilot);
    },
    collect(pilot){
      // A sealed item that found no room comes aboard as soon as there is some, without leaving the berth and landing again.
      if(pilot.docked&&pilot.account.rewardLedger?.pending?.some(claim=>claim.destination===pilot.portId&&canStore(pilot,claim.item)))locate(region,pilot.id)?.claimLoot?.(pilot);
      for(const run of region.missionGraph.runs){
        if(run.policyVersion!==2||run.stage==='active'||!sharedClaimCollectible(region,run,pilot))continue;
        missionTransaction(region,()=>collectSharedRewards(region,run,pilot),checkpoint);
      }
    },
    tick(dt){
      advanceMissionSystem(region,dt,definitions,checkpoint);
      try{wordTick(region,dt,{commit:checkpoint,onError:(error,info)=>region.onError?.(error,info)});}catch(error){try{region.onError?.(error,{wordTick:true});}catch{}}
      advanceBoard(PORTS_PER_TICK);
    },
    project(pilot,snapshot){
      const hails=missionHailsFor(region,pilot);
      const cue=battleCueFor(region.get(snapshot.systemId),pilot);
      if(cue)snapshot.battleCue=cue;
      snapshot.missionHails=hails.filter(hail=>!hail.logOnly);// dialogue already shown in a cinematic still belongs in Comms Log
      snapshot.missionBeats=missionBeatsFor(region,pilot);// cinematic finale cues (packages/sim/mission-beats.mjs)
      const view=missionSystemView(region,pilot,definitions);
      // The offer list (every story mission with its brief and steps, about 67 KB) rarely changes but went out with every packet,
      // 15 times a second. It is sent on change only, like the contracts, history and claims; the client retains the last of each
      // (sent-on-change.mjs; owner report 2026-11-28, lag and reconnects).
      // A generated favour contract (SRV-8) is listed for every port in the world, about 1.6 KB each, but the client reads an offer row only
      // while the pilot is docked at its venue (venue-offers.mjs keeps rows with `here`), so the other ports' favours stay off the wire.
      // Docking flips `here`, which changes the key and sends the list again.
      view.offers=view.offers.filter(row=>!row.contract||row.here);
      if(!missionSent.has(pilot))missionSent.set(pilot,new Map());
      snapshot.missionSystem=withoutSent(view,missionParts,missionSent.get(pilot));
      // Pages a mission left with this pilot (kept-pages.mjs): sent on change only, and the client keeps the last list.
      const pages=pilot.account.keptPages;
      if(pages!==undefined&&pagesSent.get(pilot)!==pages){pagesSent.set(pilot,pages);snapshot.keptPages=keptPagesView(pilot.account);}
      // P5: marketPrices is the effective multiplier map (mission * war, clamped 0.5..2). With no war it is exactly the old
      // missionPrices. missionStock gains the intensity-3 military flags the same way.
      snapshot.marketPrices=effectivePrices(region.get(snapshot.systemId));
      if(pilot.docked)snapshot.commercialTerms=commercialContext(pilot.account,pilot.portId,snapshot.systemId,region.get(snapshot.systemId));
      snapshot.missionStock=effectiveMissionStock(region.get(snapshot.systemId))??{outfits:{},hulls:{}};
      snapshot.contactOutfitIds=pilot.docked&&!snapshot.tradeRestricted?contactOutfitIds(pilot,snapshot.systemId,region.missionGraph):[];
      snapshot.year=view.year;
      // Sent on change only; the client retains the last value it received. The cache is per pilot object and
      // is cleared in admit(), so the first packet after a join or reconnect always carries the field.
      const g=region.missionGraph,cacheKey=JSON.stringify([g.worldRevision,g.year,g.flags,pilot.account.portIntelRevision??0,snapshot.systemId]);
      if(influenceSent.get(pilot)!==cacheKey){influenceSent.set(pilot,cacheKey);snapshot.systemInfluence=systemInfluenceFor(region,pilot,snapshot.systemId);}
      // Per-pilot change key for the contact list is the serialized list itself (at most 64 short rows): it covers a new
      // contact, a band or debt change and an availability change at a year boundary, and nothing about other pilots.
      const contactsView=pilotContactsFor(region,pilot,definitions),contactsKey=JSON.stringify(contactsView);
      if(contactsSent.get(pilot)!==contactsKey){contactsSent.set(pilot,contactsKey);snapshot.pilotContacts=contactsView;}
      // Same pattern for station access: the serialized view is the change key. It moves when a zone is granted or revoked,
      // a warrant or canon flag closes a zone, or the pilot learns of a new station. Nothing about other pilots is in it.
      const accessView=pilotAccessFor(region,pilot,snapshot.systemId),accessKey=JSON.stringify(accessView);
      if(accessSent.get(pilot)!==accessKey){accessSent.set(pilot,accessKey);snapshot.pilotAccess=accessView;}
      // P5: per-system war chip data (intensity word plus named shortages) for the systems this pilot knows. The whole map is
      // replaced on the client when it changes, so a system that quiets down disappears. Sent on change only, to this pilot.
      const warView=warEconomyFor(region,pilot,snapshot.systemId),warKey=JSON.stringify(warView);
      if(warSent.get(pilot)!==warKey){warSent.set(pilot,warKey);snapshot.warEconomy=warView;}
      // Chart outline: how each system's navy treats this pilot. Sent on change only (the serialized map is the key).
      const stanceView=systemStanceFor(region,pilot,snapshot.systemId),stanceKey=JSON.stringify(stanceView);
      if(stanceSent.get(pilot)!==stanceKey){stanceSent.set(pilot,stanceKey);snapshot.systemStance=stanceView;}
      // P6: Psi Corps heat, owner only, on change only (the serialized view is the key, so tier, band, sources, hiding, denial, fee
      // and liaison changes each re-send, and nothing else does).
      const psi=pilotPsiFor(region,pilot,snapshot.systemId),psiKey=JSON.stringify(psi);
      if(psiSent.get(pilot)!==psiKey){psiSent.set(pilot,psiKey);snapshot.pilotPsi=psi;}
      // Comms log: record what this pilot is receiving right now, then send the log to this pilot only, on change only. The
      // sequence number is the change key (it moves once per new entry), so an unchanged log costs nothing per tick.
      const logKey=missionPilotKey(pilot);
      const dispatches=campaignDispatches(region);
      if(dispatches.length){
        if(!dispatchSeen.has(logKey))dispatchSeen.set(logKey,new Set());
        const seen=dispatchSeen.get(logKey);
        for(const {id,systemId,speaker,text} of dispatches){
          if(seen.has(id))continue;
          commsLog.record(logKey,{id:'dispatch:'+id,systemId,speaker,text,kind:'dispatch'});
          seen.add(id);
        }
      }
      for(const hail of hails)commsLog.record(logKey,{id:'hail:'+hail.id,systemId:snapshot.systemId,speaker:hail.speaker,text:hail.text,kind:'hail'});
      if(!pilot.docked&&!pilot.jump)for(const ship of snapshot.traffic??[])if(ship.bountyHail&&ship.bountyTargetId===pilot.id&&ship.aggressor===pilot.id&&!ship.disabled&&!ship.destroyed&&!ship.withdrawal)
        commsLog.record(logKey,{id:'warrant:'+(ship.bountyContract??ship.id),systemId:snapshot.systemId,speaker:ship.name,text:ship.bountyHail,kind:'hail'});
      if(view.active?.voices)view.active.voices.forEach((voice,index)=>commsLog.record(logKey,{id:'voice:'+view.active.runId+':'+view.active.nodeTitle+':'+index+':'+voice.speaker,systemId:snapshot.systemId,speaker:voice.speaker,text:voice.text,kind:'voice'}));
      const seq=commsLog.seq(logKey);
      if(commsSent.get(pilot)!==seq){commsSent.set(pilot,seq);snapshot.commsLog=commsLog.view(logKey);}
    }
  };
}
