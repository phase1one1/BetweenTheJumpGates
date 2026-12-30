import {findMissionEntities,proximityAnchor,missionPilotKey,missionPilots,missionTransaction} from './mission-scenarios.mjs';
import {locate} from './regional.mjs';
import {testMissionPredicate} from './mission-graph.mjs';
import {SCAN_WARNING_FACTOR,detectionRange,detectorObjective,leafObjectives,scanSeconds} from './mission-detection.mjs';
import {coverOf} from './mission-cover.mjs';
import {nearPort} from './mission-step-rules.mjs';
import {hailVisibleMs,sessionDigest,announceMissionHail} from './mission-hail-post.mjs';
import {simNow} from './sim-random.mjs';
import {laneRadioFor} from './hyperspace-talk.mjs';
import {earlierRouteCalls} from './clash-aid.mjs';
import {routeChatterFor} from './route-chatter.mjs';
import {clearRadio,nextInTurn,queueInTurn,takeTurn} from './hail-turns.mjs';
import {deadRadio,heardBy} from './radio-silence.mjs';
export {hailVisibleMs,announceMissionHail};

// The run's pilots who can hear a transmission in this system: online, in flight there and fit to fly.
const hailAudience=(region,run,systemId)=>missionPilots(region,run).filter(p=>(!region.missionOnline||region.missionOnline.has(missionPilotKey(p)))&&!p.docked&&!p.jump&&!p.disabled&&!p.trainingRecoverySeconds&&locate(region,p.id)?.systemId===systemId);

// The systems a pilot on a flown hyperspace lane has passed since the last gate. A presence hail in one of them reaches the ship as it goes by.
const lanePassed=pilot=>pilot.jump?.phase==='hyperspace'&&!pilot.docked&&!pilot.disabled&&!pilot.trainingRecoverySeconds?pilot.hyper?.passed??[]:[];
const laneAudience=(region,run,systemId)=>missionPilots(region,run).filter(p=>(!region.missionOnline||region.missionOnline.has(missionPilotKey(p)))&&lanePassed(p).includes(systemId));

// A hail with `speakerGroup` comes from a ship of that group that can still talk: if the named one is not among them, the first one speaks for
// itself, under its own name. Without one left, a node or event hail keeps its written speaker.
export function livingSpeaker(region,run,{speaker,text,speakerGroup}){
  const alive=speakerGroup?findMissionEntities(region,run,speakerGroup).filter(proximityAnchor):[];
  const voice=alive.length?{voice:speakerGroup}:{};
  if(!alive.length||alive.some(ship=>ship.name===speaker||speaker.startsWith(ship.name+', ')))return {speaker,text,alive:alive.length,...voice};
  return {speaker:alive[0].name,text:text.replaceAll(speaker,alive[0].name),alive:alive.length,...voice};
}
// The ships that said this line (`voice`) are all destroyed: the line ends with them, so no wreck is heard speaking or repeats itself. A ship
// that has left may still be heard: its farewell is not cut short when it jumps.
function voiceLost(region,run,{voice}){
  const record=run.groups?.[voice];if(!record?.ids.length)return false;
  const here=new Map(findMissionEntities(region,run,voice).map(ship=>[ship.id,ship]));
  return record.ids.every(id=>here.has(id)?here.get(id).destroyed||here.get(id).hull<=0:record.outcomes?.[id]?.destroyed===true);
}
// definition.closingHails {success?, failure?}: one last transmission as the run ends, to its pilots in that system. With a `speakerGroup`,
// nobody left means no hail.
export function closingHail(region,run,hail){
  if(!hail)return;
  const {speaker,text,alive}=livingSpeaker(region,run,hail);
  if(hail.speakerGroup&&!alive)return;
  announceMissionHail(run,'closing',speaker,text,hail.systemId,hailAudience(region,run,hail.systemId),simNow(region));
}

// What a finished step said is over for a pilot who has landed: a passenger who has left the ship, or a cutter left behind, is not on the radio
// again after the next lift-off. Lines of the step that still runs wait as before, and the comms log keeps everything.
export function endHeardOnLanding(run,pilots,now){
  const here=run.id+':'+run.node+':',old=(run.hailEvents??[]).filter(event=>event.expiresAt>now&&event.audience.length&&!event.id.startsWith(here));
  if(!old.length)return;
  const landed=new Set(pilots.filter(pilot=>pilot.docked).map(pilot=>sessionDigest(pilot.id)));
  if(landed.size)for(const event of old)event.audience=event.audience.filter(id=>!landed.has(id));
}
// Whether this ship, or one of `group` with it, has had a line in the last seconds, by its own name or the short form its crew uses ("Plain Count").
const SPOKE_MS=10000;
export const justSpoke=(run,ship,now,group=[ship])=>!!run.hailEvents?.some(event=>event.expiresAt-hailVisibleMs>now-SPOKE_MS&&group.some(other=>other.name.endsWith(event.speaker)));

// Hails are once-per-authored-node events. Audience IDs are live room session
// IDs rather than account identities; reconnects do not acquire old messages.
export function triggerMissionHails(region,run,node,commit,now=simNow(region)) {
  if(!sayInTurn(region,run,commit,now))return false;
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
    // While the step's radio is dead a line reaches only those near its ship, or whoever sees the lamp (radio-silence.mjs); it waits for them.
    const {pilots:heard,silent}=heardBy(run,hail.systemId,hailAudience(region,run,hail.systemId),{lamp:hail.lamp,ships:hail.speakerGroup?findMissionEntities(region,run,hail.speakerGroup).filter(proximityAnchor):[]}),pilots=[...heard];
    if(hail.trigger.kind==='presence'&&!silent)pilots.push(...laneAudience(region,run,hail.systemId));
    if(!pilots.length)continue;
    if(hail.trigger.kind==='proximity'&&hail.trigger.position){
      // Near a place that has no ship to mark it (the end of a pier).
      const [x,y,z]=hail.trigger.position;
      if(!pilots.some(p=>Math.hypot(p.x-x,p.y-y,p.z-z)<=hail.trigger.distance))continue;
    }else if(hail.trigger.kind==='proximity'){
      if(run.groups?.[hail.trigger.group]?.systemId!==hail.systemId)continue;
      const ships=findMissionEntities(region,run,hail.trigger.group).filter(proximityAnchor);
      if(!ships.some(ship=>pilots.some(p=>Math.hypot(p.x-ship.x,p.y-ship.y,p.z-ship.z)<=hail.trigger.distance)))continue;
    }
    if(hail.trigger.kind==='port'){
      const item=hail.trigger.clearOf&&detectorObjective(node.objective,hail.trigger.clearOf);
      const watch=item?{watchers:findMissionEntities(region,run,hail.trigger.clearOf).filter(proximityAnchor),reach:detectionRange(region,item,hail.systemId)*SCAN_WARNING_FACTOR}:undefined;
      if(!nearPort(region.get(hail.systemId),hail.trigger,pilots,watch))continue;
    }
    if(hail.trigger.kind==='scanWarning'){
      // Fires once when a pilot closes inside SCAN_WARNING_FACTOR times the scanner's effective range (strictness included).
      const item=detectorObjective(node.objective,hail.trigger.group);
      if(!item||run.groups?.[hail.trigger.group]?.systemId!==hail.systemId)continue;
      const reach=detectionRange(region,item,hail.systemId)*SCAN_WARNING_FACTOR;
      const ships=findMissionEntities(region,run,hail.trigger.group).filter(s=>!s.destroyed&&!s.disabled&&s.hull>0);
      if(!ships.some(ship=>pilots.some(p=>Math.hypot(p.x-ship.x,p.y-ship.y,p.z-ship.z)<=reach)))continue;
    }
    if(hail.trigger.kind==='scanning'){
      // Fires once when the scanner has held the carrier in its ring for `share` of its scan time.
      const item=detectorObjective(node.objective,hail.trigger.group);
      if(!item||!(run.scanProgress>0)||run.scanProgress<scanSeconds(item)*hail.trigger.share)continue;
    }
    if(hail.trigger.kind==='covered'){
      // Fires once when a pilot is first under cover of the group's ships (mission-cover.mjs).
      const item=leafObjectives(node.objective).find(entry=>entry.cover?.group===hail.trigger.group);
      if(!item||!pilots.some(p=>coverOf(region,run,item.cover,p,locate(region,p.id))?.covered))continue;
    }
    try{missionTransaction(region,()=>{
      (run.hailReceipts??=[]).push(receipt);
      const said=livingSpeaker(region,run,hail);
      if(hail.inTurn){queueInTurn(run,{id,speaker:said.speaker,text:said.text,...(said.voice&&{voice:said.voice}),systemId:hail.systemId});return;}
      // Old run snapshots may carry the retired " · Original adaptation" suffix on a canon speaker (spec 3.5): drop it.
      (run.hailEvents??=[]).push({id,speaker:String(said.speaker??'').replace(/ · Original adaptation$/,''),text:said.text,...(said.voice&&{voice:said.voice}),systemId:hail.systemId,expiresAt:now+hailVisibleMs,audience:pilots.map(p=>sessionDigest(p.id)),...(hail.urgent===true&&{urgent:true}),...(hail.interrupt===true&&{interrupt:true}),...(silent&&{heard:true}),...(hail.lamp===true&&{lamp:true})});
      // The receipt is retained for once-only semantics; only recent payloads
      // are needed for delivery, keeping each persisted run bounded.
      run.hailEvents=run.hailEvents.filter(event=>event.expiresAt>now).slice(-8);
    },commit);}catch(error){if(error?.storageFatal||region.storageFatal)throw error;region.missionGraph.notice='A mission transmission could not be saved; retrying.';return false;}
  }
  return true;
}

// The next line of those that wait their turn (hail-turns.mjs), in whatever step the run is by now, as soon as somebody can hear it.
function sayInTurn(region,run,commit,now){
  const clock=region.missionGraph?.clock??0,line=nextInTurn(run,clock),pilots=line?hailAudience(region,run,line.systemId):[];
  if(!pilots.length||deadRadio(run)?.systemId===line.systemId)return true;
  try{missionTransaction(region,()=>{
    const said=takeTurn(run,clock);
    (run.hailEvents??=[]).push({...said,expiresAt:now+hailVisibleMs,audience:pilots.map(p=>sessionDigest(p.id))});
    run.hailEvents=run.hailEvents.filter(event=>event.expiresAt>now).slice(-8);
  },commit);}catch(error){if(error?.storageFatal||region.storageFatal)throw error;region.missionGraph.notice='A mission transmission could not be saved; retrying.';return false;}
  return true;
}

// node.radio 'clear' (clearRadio): a step that begins in silence. What the run said before it ends early (`expiresAt` 0 takes the line off the screen; the comms
// log keeps it), and the route's own chatter waits. The step's own lines come as usual.
// Whether the pilot can hear anything now: in flight (or passing a system on a lane) and fit to fly. Null when not.
function hearing(region,pilot){
  const world=locate(region,pilot?.id),passed=pilot?lanePassed(pilot):[];
  if(!world||pilot.docked||pilot.jump&&!passed.length||pilot.hyper?.fight||pilot.disabled||pilot.trainingRecoverySeconds||region.missionOnline&&!region.missionOnline.has(missionPilotKey(pilot)))return null;
  return {world,passed};
}
function heardRunHails(region,pilot,{world,passed},now){
  return (region.missionGraph?.runs??[]).flatMap(run=>!run.members?.some(m=>m.id===missionPilotKey(pilot))?[]:(run.hailEvents??[]).filter(event=>event.expiresAt>now&&(passed.length?passed.includes(event.systemId):event.systemId===world.systemId)&&event.audience.includes(sessionDigest(pilot.id))).map(event=>({run,event:voiceLost(region,run,event)?{...event,expiresAt:0}:event})));
}
// The mission hails this pilot is being shown, each with its run. Reads only (the play log uses it).
export function missionRunHails(region,pilot,now=simNow(region)){
  const can=hearing(region,pilot);return can?heardRunHails(region,pilot,can,now):[];
}

export function missionHailsFor(region,pilot,now=simNow(region)){
  return [...laneRadioFor(pilot,now),...systemHailsFor(region,pilot,now)];
}
function systemHailsFor(region,pilot,now){
  const can=hearing(region,pilot);if(!can)return [];
  const {world,passed}=can,mine=(region.missionGraph?.runs??[]).filter(run=>run.members?.some(m=>m.id===missionPilotKey(pilot)));
  const dead=!passed.length&&mine.some(run=>deadRadio(run)?.systemId===world.systemId);// nothing but what is heard without a radio
  const hails=heardRunHails(region,pilot,can,now).map(({run,event:{id,speaker,text,expiresAt,urgent,interrupt,logOnly,automatic,heard,lamp}})=>({id,speaker,text,expiresAt:dead?(heard?expiresAt:0):clearRadio(run)&&!id.startsWith(run.id+':'+run.node+':')?0:expiresAt,...(lamp===true&&{lamp:true}),...(urgent===true&&{urgent:true}),...(interrupt===true&&{interrupt:true}),...(logOnly===true&&{logOnly:true}),...(automatic===true&&{automatic:true})}));
  if(passed.length||dead)return hails;
  const encounter=pilot.encounterHail;
  if(!region.trainingReplay&&!pilot.replayBaseline){
    const chatter=routeChatterFor(world,pilot,now,mine.some(clearRadio)||hails.some(hail=>!hail.logOnly));
    hails.push(...earlierRouteCalls(pilot,world.systemId,now));
    if(encounter?.systemId===world.systemId&&encounter.expiresAt>now)hails.push(encounter);
    if(pilot.wordHail?.systemId===world.systemId&&pilot.wordHail.expiresAt>now)hails.push(pilot.wordHail);// a settled piece of word (venue-word-settle.mjs)
    if(chatter)hails.push(chatter);
  }
  return hails;
}
