// Small rules a mission step may add to its objective or its hails, each with its content check. General: any mission can set them.
//   travel.patience: seconds of flight in the objective's scene after which the step goes on without the pilot having come. For a scene that
//     happens on time whether or not somebody is there. A pilot who stays docked is waited for.
//   wait.noHold: the wait has a place (marker, distance) but asks nothing of the pilot: only its `until` ends the step.
//   smuggle.listening {meter, speaker, text}: the detector is not the law, it listens. Being caught by it is no customs offence (no local heat, no
//     notice), the speaker says the line once, and the HUD names the meter. What it costs is up to the mission (predicate cargoDetected).
//   hail trigger {kind:'port', portId, distance, clearOf?}: a pilot of the run flies within `distance` metres of that port's marker. With
//     `clearOf`, a detector group of the step: only once nobody in it is near enough to notice them.
const readable=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&value===value.trim()&&!/\p{Cc}/u.test(value);
const between=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;

export function stepRuleProblem(item,depth=0){
  if(item.patience!==undefined&&(depth||!item.systemId||!between(item.patience,30,600)))return 'patience is 30 to 600 seconds, on a travel objective of its own';
  if(item.noHold!==undefined&&(item.noHold!==true||!item.position||item.seconds!==0||!item.until))return 'noHold is true, on a position wait of 0 seconds with an until';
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
/** `watchers`: the living ships of `clearOf`, and `reach` the distance at which they notice somebody. */
export function nearPort(world,trigger,pilots,{watchers=[],reach=0}={}){
  const port=world?.sites?.find(site=>site.id===trigger.portId);
  return !!port&&pilots.some(pilot=>within(pilot,port,trigger.distance)&&!watchers.some(ship=>within(ship,pilot,reach)));
}
