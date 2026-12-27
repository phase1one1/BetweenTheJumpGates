import {testMissionPredicate} from './mission-graph.mjs';
import {failureBranch} from './mission-objective-failure.mjs';
import {missionPilotKey} from './mission-entities.mjs';
import {pilotSystemId} from './regional.mjs';
import {lureLine} from './mission-lure.mjs';
import {counterView,departureGroups} from './mission-counter.mjs';
import {towOf,towWord,towingWord} from './ward-tow.mjs';
import {findMissionEntities} from './mission-entities.mjs';
import {optionalOpen} from './mission-detection.mjs';

// A timed hold belongs to the wing. Only advance it from the simulation tick,
// never from an objective read (the HUD may ask once for each seat).
// `maxSpeed`: the hold counts only below this speed, so nobody holds alongside a ship by flying past it.
const tooFast=(item,pilot)=>item.maxSpeed!==undefined&&(pilot.speed??0)>item.maxSpeed;
function holding(region,item,pilots){
  const [x,y,z]=item.position;
  return pilots.some(pilot=>pilot.hull>0 && !pilot.destroyed && !pilot.docked && !pilot.jump && !pilot.disabled &&
    !pilot.trainingRecoverySeconds && !tooFast(item,pilot) && (!region.missionOnline || region.missionOnline.has(missionPilotKey(pilot))) &&
    pilotSystemId(region,pilot)===item.systemId && Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z)<=item.radius);
}
const heldSeconds=run=>Number.isFinite(run.holdSeconds)?Math.max(0,run.holdSeconds):0;

export function advancePositionHold(region,run,item,pilots,dt){
  if(item.type!=='wait'||!item.position||item.noHold||!Number.isFinite(dt)||dt<=0||!holding(region,item,pilots))return;
  const total=heldSeconds(run)+dt;
  run.holdSeconds=total>=item.seconds-1e-9?item.seconds:total;
}

// The flight HUD row for a timed hold at a place: the same plain shape as a scan row (mission-scan.mjs scanRow), kind 'hold'.
export function holdRow(region,run,item,pilot,id){
  if(item.type!=='wait'||!item.position||item.noHold||!pilot||pilot.docked||pilot.jump||pilot.disabled||pilotSystemId(region,pilot)!==item.systemId)return null;
  const held=Math.min(item.seconds,heldSeconds(run)),base={id,kind:'hold',subject:'position',duration:item.seconds,radius:item.radius,...(item.maxSpeed!==undefined&&{maxSpeed:item.maxSpeed,speed:Math.round(pilot.speed??0)})};
  if(held>=item.seconds)return {...base,state:'complete',elapsed:held};
  const away=Math.hypot(pilot.x-item.position[0],pilot.y-item.position[1],pilot.z-item.position[2]);
  if(holding(region,item,[pilot]))return {...base,state:'scanning',elapsed:held,mine:true,inside:Math.round(item.radius-away)};
  return away<=item.radius*3?{...base,state:'near',elapsed:held,distance:Math.round(away),blocked:away<=item.radius&&tooFast(item,pilot)?'speed':'range'}:null;
}

const flying=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0&&!ship.missionDeparted;
const onTow=(region,run)=>{
  for(const systemId of new Set(Object.values(run.groups??{}).map(group=>group.systemId)))
    for(const ship of region.get(systemId)?.traffic??[])if(ship.missionRun===run.id&&ship.missionRoute?.tow&&flying(ship)&&towOf(ship))return ship;
};
// Where a step that only waits sends the pilot: to a ship that is on a tow or needs one, else to the ship its optional objective names. A step
// that counts ships as they leave, and asks for no hold, sends the pilot to the first of them that is under way: it moves on when that one is through or lost.
export function waitTarget(region,run,node){
  if(node.lure)return;// the bait's place is with the hunters, not with the ships that slip away
  const leaving=node.objective.noHold&&node.counter?.departures?.each>0&&node.counter.departures;
  if(leaving)return departureGroups(leaving).flatMap(group=>findMissionEntities(region,run,group)).find(ship=>flying(ship)&&!ship.missionHold);
  if(node.objective.type!=='wait'||node.objective.position&&!node.objective.noHold)return;// a place that asks for nothing waits until the job is done
  const extra=optionalOpen(node,run)&&node.optional.objective.group;
  return onTow(region,run)??(extra&&!run.optionalProgress?.status?findMissionEntities(region,run,extra).find(flying):undefined);
}

// The ship that waits at a step's marker, so that the marker carries its name and not the step's title: the nearest mission ship that is not
// hostile, is not under way or flying about in a fight, and lies within the step's own radius. On a travel step the marker then stands on the ship
// (missionSystemView). A hold is measured from its own place, so a ship names that marker only when it is really there.
export function shipAtPlace(region,run,item){
  if(!item.position||!item.systemId||item.portId)return;
  const away=ship=>Math.hypot(ship.x-item.position[0],ship.y-item.position[1],ship.z-item.position[2]);
  return Object.keys(run.groups??{}).filter(group=>run.groups[group].systemId===item.systemId).flatMap(group=>findMissionEntities(region,run,group))
    .filter(ship=>flying(ship)&&!ship.missionHostile&&(!ship.missionRoute||ship.missionHold)&&(!ship.missionAttackGroup||ship.missionAnchored)&&away(ship)<=Math.min(item.type==='wait'?100:300,item.radius??300)).sort((a,b)=>away(a)-away(b))[0];
}

export function waitResult(region,state,run,item,pilots){
  const event=!item.until||testMissionPredicate(item.until,state,run),tow=!item.position&&onTow(region,run);
  const shown=(!item.position||item.noHold)&&(tow?towWord(tow)??towingWord(tow):lureLine(run)??counterView(run)?.text);// the step's own rule or count says more than "waiting"
  if(shown)return {done:run.elapsed>=item.seconds&&event,progress:shown,showProgressOnHud:true};
  if(!item.position)return {done:run.elapsed>=item.seconds&&event,progress:item.until?(event?'Done':'Stand by'):Math.min(item.seconds,Math.floor(run.elapsed))+' / '+item.seconds+' s'};
  if(item.noHold)return {done:event,progress:holding(region,item,pilots)?'In position':'Move within '+item.radius+' m'};// mission-step-rules.mjs
  const held=Math.min(item.seconds,heldSeconds(run)),ready=held>=item.seconds;
  const instruction=ready&&!event?'Stand by':holding(region,item,pilots)?'Holding position':'Move within '+item.radius+' m'+(item.maxSpeed===undefined?'':' and slow to '+item.maxSpeed+' m/s');
  return {done:ready&&event,showProgressOnHud:true,progress:instruction+' · '+(ready?held:Math.floor(held))+' / '+item.seconds+' s'};
}

// A failure can be routed by cause, by an existing mission predicate, or both.
// The first matching rule wins. Ordinary branches are only for successful steps.
export const failureTarget=(node,state,run,cause)=>failureBranch(node,state,run,cause)?.next??node.onFailure??'failure';

// A gate departure may use the ship's own jump point. Retiring or docking a
// ship is not an escape. Old saved outcomes have only the departure flag.
export function gateDepartureResult(item,group,record){
  let through=0,stillFlying=0;
  for(const ship of group){
    const exit=ship.missionExit??ship.exit;
    if(exit && !['gate','jump'].includes(exit.kind))continue;
    const flying=!ship.destroyed && ship.hull>0 && !ship.disabled;
    if(ship.missionDeparted||ship.departed||flying&&ship.missionGateDone)through++;
    else if(flying)stillFlying++;
  }
  const verdict={done:through>=item.minSurvivors,failed:through+stillFlying<item.minSurvivors};
  // A tally of one ship says nothing about what to do: the checklist shows the order itself ("Escort the ... to the jumpgate").
  if(record.ids.length===1){
    const note=group.filter(ship=>!ship.destroyed&&ship.hull>0).map(ship=>towWord(ship)??towingWord(ship)).find(Boolean);
    return {...verdict,progress:note||(verdict.done?'Through the jumpgate':'On its way'),showLineOnHud:true,...(note&&{note})};
  }
  return {...verdict,
    progress:through+' / '+record.ids.length+' escaped'+(item.minSurvivors<record.ids.length?' · Minimum '+item.minSurvivors:'')+group.filter(ship=>!ship.destroyed&&ship.hull>0&&towWord(ship)).slice(0,1).map(ship=>' · '+towWord(ship)).join(''),showProgressOnHud:true};
}
