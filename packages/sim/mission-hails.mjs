import {findMissionEntities,proximityAnchor,missionPilotKey,missionPilots,missionTransaction} from './mission-scenarios.mjs';
import {locate} from './regional.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {SCAN_WARNING_FACTOR,detectionRange,detectorObjective} from './mission-detection.mjs';
import {hailVisibleMs,sessionDigest,announceMissionHail} from './mission-hail-post.mjs';
import {simNow} from './sim-random.mjs';
import {earlierRouteCalls} from './clash-aid.mjs';
import {routeChatterFor} from './route-chatter.mjs';
export {hailVisibleMs,announceMissionHail};

// The run's pilots who can hear a transmission in this system: online, in flight there and fit to fly.
const hailAudience=(region,run,systemId)=>missionPilots(region,run).filter(p=>(!region.missionOnline||region.missionOnline.has(missionPilotKey(p)))&&!p.docked&&!p.jump&&!p.disabled&&!p.trainingRecoverySeconds&&locate(region,p.id)?.systemId===systemId);

// A hail with `speakerGroup` comes from a ship of that group that can still talk: if the named one is not among them, the first one speaks for
// itself, under its own name. Without one left, a node or event hail keeps its written speaker.
export function livingSpeaker(region,run,{speaker,text,speakerGroup}){
  const alive=speakerGroup?findMissionEntities(region,run,speakerGroup).filter(proximityAnchor):[];
  if(!alive.length||alive.some(ship=>ship.name===speaker))return {speaker,text,alive:alive.length};
  return {speaker:alive[0].name,text:text.replaceAll(speaker,alive[0].name),alive:alive.length};
}
// definition.closingHails {success?, failure?}: one last transmission as the run ends, to its pilots in that system. With a `speakerGroup`,
// nobody left means no hail.
export function closingHail(region,run,hail){
  if(!hail)return;
  const {speaker,text,alive}=livingSpeaker(region,run,hail);
  if(hail.speakerGroup&&!alive)return;
  announceMissionHail(run,'closing',speaker,text,hail.systemId,hailAudience(region,run,hail.systemId),simNow(region));
}

// Hails are once-per-authored-node events. Audience IDs are live room session
// IDs rather than account identities; reconnects do not acquire old messages.
export function triggerMissionHails(region,run,node,commit,now=simNow(region)) {
  if(!node.hails?.length)return true;
  // Optional `when` (read from run.personal, the actor's snapshot) selects among variants. Hails sharing a `slot` are
  // variants of one transmission: the first whose `when` passes (or that has none) is the only one that can fire, and one
  // receipt covers the whole slot. Hails without a slot behave as before, plus a plain `when` gate.
  const chosen=[],claimed=new Set();
  for(const hail of node.hails){
    if(hail.slot!==undefined){
      if(claimed.has(hail.slot))continue;
      if(hail.when&&!testMissionPredicate(hail.when,region.missionGraph,run))continue;
      claimed.add(hail.slot);
    }else if(hail.when&&!testMissionPredicate(hail.when,region.missionGraph,run))continue;
    chosen.push(hail);
  }
  for(const hail of chosen){
    const id=run.id+':'+run.node+':'+hail.id,receipt=hail.slot!==undefined?run.id+':'+run.node+':slot:'+hail.slot:id;
    if(run.hailReceipts?.includes(receipt))continue;
    const pilots=hailAudience(region,run,hail.systemId);
    if(!pilots.length)continue;
    if(hail.trigger.kind==='proximity'){
      if(run.groups?.[hail.trigger.group]?.systemId!==hail.systemId)continue;
      const ships=findMissionEntities(region,run,hail.trigger.group).filter(proximityAnchor);
      if(!ships.some(ship=>pilots.some(p=>Math.hypot(p.x-ship.x,p.y-ship.y,p.z-ship.z)<=hail.trigger.distance)))continue;
    }
    if(hail.trigger.kind==='scanWarning'){
      // Fires once when a pilot closes inside SCAN_WARNING_FACTOR times the scanner's effective range (strictness included).
      const item=detectorObjective(node.objective,hail.trigger.group);
      if(!item||run.groups?.[hail.trigger.group]?.systemId!==hail.systemId)continue;
      const reach=detectionRange(region,item,hail.systemId)*SCAN_WARNING_FACTOR;
      const ships=findMissionEntities(region,run,hail.trigger.group).filter(s=>!s.destroyed&&!s.disabled&&s.hull>0);
      if(!ships.some(ship=>pilots.some(p=>Math.hypot(p.x-ship.x,p.y-ship.y,p.z-ship.z)<=reach)))continue;
    }
    try{missionTransaction(region,()=>{
      (run.hailReceipts??=[]).push(receipt);
      const said=livingSpeaker(region,run,hail);
      // Old run snapshots may carry the retired " · Original adaptation" suffix on a canon speaker (spec 3.1(4)): drop it.
      (run.hailEvents??=[]).push({id,speaker:String(said.speaker??'').replace(/ · Original adaptation$/,''),text:said.text,systemId:hail.systemId,expiresAt:now+hailVisibleMs,audience:pilots.map(p=>sessionDigest(p.id)),...(hail.urgent===true&&{urgent:true}),...(hail.interrupt===true&&{interrupt:true})});
      // The receipt is retained for once-only semantics; only recent payloads
      // are needed for delivery, keeping each persisted run bounded.
      run.hailEvents=run.hailEvents.filter(event=>event.expiresAt>now).slice(-8);
    },commit);}catch(error){if(error?.storageFatal||region.storageFatal)throw error;region.missionGraph.notice='A mission transmission could not be saved; retrying.';return false;}
  }
  return true;
}

export function missionHailsFor(region,pilot,now=simNow(region)){
  const world=locate(region,pilot?.id);if(!world||pilot.docked||pilot.jump||pilot.hyper?.fight||pilot.disabled||pilot.trainingRecoverySeconds||region.missionOnline&&!region.missionOnline.has(missionPilotKey(pilot)))return [];
  const hails=(region.missionGraph?.runs??[]).flatMap(run=>!run.members?.some(m=>m.id===missionPilotKey(pilot))?[]:(run.hailEvents??[]).filter(event=>event.expiresAt>now&&event.systemId===world.systemId&&event.audience.includes(sessionDigest(pilot.id))).map(({id,speaker,text,expiresAt,urgent,interrupt,logOnly})=>({id,speaker,text,expiresAt,...(urgent===true&&{urgent:true}),...(interrupt===true&&{interrupt:true}),...(logOnly===true&&{logOnly:true})})));
  const encounter=pilot.encounterHail;
  if(!region.trainingReplay&&!pilot.replayBaseline){
    const chatter=routeChatterFor(world,pilot,now,hails.some(hail=>!hail.logOnly));
    hails.push(...earlierRouteCalls(pilot,world.systemId,now));
    if(encounter?.systemId===world.systemId&&encounter.expiresAt>now)hails.push(encounter);
    if(pilot.wordHail?.systemId===world.systemId&&pilot.wordHail.expiresAt>now)hails.push(pilot.wordHail);// a settled piece of word (venue-word-settle.mjs)
    if(chatter)hails.push(chatter);
  }
  return hails;
}
