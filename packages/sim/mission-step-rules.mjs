import {testMissionPredicate} from './mission-predicates.mjs';
import {minedGoods} from './ore-marker.mjs';
// Small rules a mission step may add to its objective or its hails, each with its content check. General: any mission can set them.
//   travel.patience: seconds of flight in the objective's scene after which the step goes on without the pilot having come. For a scene that
//     happens on time whether or not somebody is there. A pilot who stays docked is waited for.
//   wait.noHold: the wait has a place (marker, distance) but asks nothing of the pilot: only its `until` ends the step. Its
//     `label` is what the pilot does meanwhile ("Fly to Earthforce One"), until another text of `instructions` changes the order.
//   smuggle.listening {meter, speaker, text}: the detector is not the law, it listens. Being caught by it is no customs offence (no local heat, no
//     notice), the speaker says the line once, and the HUD names the meter. What it costs is up to the mission (predicate cargoDetected).
//   hail trigger {kind:'port', portId, distance, clearOf?}: a pilot of the run flies within `distance` metres of that port's marker. With
//     `clearOf`, a detector group of the step: only once nobody in it is near enough to notice them or is chasing them.
//   travel.place, wait.place: what the marker is called where no ship of the mission stands on it ("In front of Neroon’s warship").
//   node.alone (with enterOnArrival): the step does not begin while a pilot of the run is in the middle of another mission's flight in the same system.
//     It begins at the next launch after that flight.
//   supply.mined: the goods are meant to be cut from rock. Until enough is aboard the marker leads to a rock that holds them (ore-marker.mjs).
//   supply.soldOut (with mined): the berth's own trading post has none of the goods while the run is active (market-quotes.mjs), so the order cannot be
//     filled where it is placed.
//   node.instructions [{when, text}]: what the pilot is told to do instead of `instruction` while that holds; the last one that holds counts. For a
//     step in which the order changes (hold fire, fight, stand by).
export const stepInstruction=(node,state,run)=>node.instructions?.findLast(entry=>testMissionPredicate(entry.when,state,run))?.text??node.instruction;
const readable=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim()&&!/\p{Cc}/u.test(value);
const between=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;

// The other mission whose flight a step with `alone` waits for. A contract never holds a story up.
export function flightInTheWay(state,run,node){
  if(!node.alone||run.clockStart!==undefined)return;
  const crew=new Set(run.members.map(member=>member.id));
  return state.runs.find(other=>{
    if(other===run||other.stage!=='active'||other.definitionSnapshot?.kind==='contract'||!other.members.some(member=>crew.has(member.id)))return false;
    const objective=other.definitionSnapshot?.nodes?.[other.node]?.objective;
    return !!objective&&objective.type!=='choice'&&(objective.systemId??node.enterOnArrival)===node.enterOnArrival;
  });
}
export function stepRuleProblem(item,depth=0){
  if(item.patience!==undefined&&(depth||!item.systemId||!between(item.patience,30,600)))return 'patience is 30 to 600 seconds, on a travel objective of its own';
  if(item.noHold!==undefined&&(item.noHold!==true||!item.position||item.seconds!==0||!item.until))return 'noHold is true, on a position wait of 0 seconds with an until';
  if(item.place!==undefined&&(!item.position||!readable(item.place,64)))return 'place needs a position and 1 to 64 characters';
  if(item.mined!==undefined&&(item.mined!==true||!minedGoods(item.commodityId)))return 'mined is true, on goods that are cut from rock';
  if(item.soldOut!==undefined&&(item.soldOut!==true||item.mined!==true))return 'soldOut is true, on goods that are cut from rock (mined)';
  if(item.listening!==undefined){
    const {meter,speaker,text,...rest}=item.listening??{};
    if(Object.keys(rest).length||!item.detectorGroup||item.inspectionResponse||!readable(meter,32)||!readable(speaker,80)||!readable(text,300))return 'listening needs a detector, a meter name, a speaker and a line, and no inspection response';
  }
  return null;
}
/** A travel step whose pilots have flown its scene long enough without coming. */
export const patienceSpent=(run,item)=>item.patience!==undefined&&(run.flightElapsed??0)>=item.patience;
/** Does the step itself count flight time in that system? A timed line `since:'flight'` and a travel step's `patience` run there without a ship of the mission. */
export const flightLinesIn=(node,systemId)=>node?.objective?.patience!==undefined&&node.objective.systemId===systemId||!!node?.events?.some(event=>event.trigger?.since==='flight'&&event.hail?.systemId===systemId);

export const portTriggerProblem=(trigger,portIds,groups)=>!portIds?.has(trigger.portId)||!between(trigger.distance,200,10000)||trigger.clearOf!==undefined&&!groups.has(trigger.clearOf)
  ?'a port hail needs a port of its system, a distance of 200 to 10000 metres and, for clearOf, a spawned group':null;
const within=(a,b,range)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=range;
/** `watchers`: the living ships of `clearOf`, and `reach` the distance at which they notice somebody. One that is giving chase has noticed. */
export function nearPort(world,trigger,pilots,{watchers=[],reach=0}={}){
  const port=world?.sites?.find(site=>site.id===trigger.portId);
  return !!port&&pilots.some(pilot=>within(pilot,port,trigger.distance)&&!watchers.some(ship=>ship.missionPursuit?.active||within(ship,pilot,reach)));
}
