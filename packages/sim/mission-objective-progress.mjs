import {testMissionPredicate} from './mission-graph.mjs';
import {missionPilotKey} from './mission-entities.mjs';
import {pilotSystemId} from './regional.mjs';

// A timed hold belongs to the wing. Only advance it from the simulation tick,
// never from an objective read (the HUD may ask once for each seat).
function holding(region,item,pilots){
  const [x,y,z]=item.position;
  return pilots.some(pilot=>pilot.hull>0 && !pilot.destroyed && !pilot.docked && !pilot.jump && !pilot.disabled &&
    !pilot.trainingRecoverySeconds && (!region.missionOnline || region.missionOnline.has(missionPilotKey(pilot))) &&
    pilotSystemId(region,pilot)===item.systemId && Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z)<=item.radius);
}
const heldSeconds=run=>Number.isFinite(run.holdSeconds)?Math.max(0,run.holdSeconds):0;

export function advancePositionHold(region,run,item,pilots,dt){
  if(item.type!=='wait'||!item.position||!Number.isFinite(dt)||dt<=0||!holding(region,item,pilots))return;
  const total=heldSeconds(run)+dt;
  run.holdSeconds=total>=item.seconds-1e-9?item.seconds:total;
}

// The flight HUD row for a timed hold at a place: the same plain shape as a scan row (mission-scan.mjs scanRow), kind 'hold'.
export function holdRow(region,run,item,pilot,id){
  if(item.type!=='wait'||!item.position||!pilot||pilot.docked||pilot.jump||pilot.disabled||pilotSystemId(region,pilot)!==item.systemId)return null;
  const held=Math.min(item.seconds,heldSeconds(run)),base={id,kind:'hold',subject:'position',duration:item.seconds,radius:item.radius};
  if(held>=item.seconds)return {...base,state:'complete',elapsed:held};
  if(holding(region,item,[pilot]))return {...base,state:'scanning',elapsed:held,mine:true};
  const away=Math.hypot(pilot.x-item.position[0],pilot.y-item.position[1],pilot.z-item.position[2]);
  return away<=item.radius*3?{...base,state:'near',elapsed:held,distance:Math.round(away),blocked:'range'}:null;
}

export function waitResult(region,state,run,item,pilots){
  const event=!item.until||testMissionPredicate(item.until,state,run);
  if(!item.position)return {done:run.elapsed>=item.seconds&&event,progress:item.until?(event?'Mission event confirmed':'Waiting for the mission event'):Math.min(item.seconds,Math.floor(run.elapsed))+' / '+item.seconds+' s'};
  const held=Math.min(item.seconds,heldSeconds(run)),ready=held>=item.seconds;
  const instruction=ready&&!event?'Waiting for the mission event':holding(region,item,pilots)?'Holding position':'Move within '+item.radius+' m';
  return {done:ready&&event,showProgressOnHud:true,progress:instruction+' · '+(ready?held:Math.floor(held))+' / '+item.seconds+' s'};
}

// A failure can be routed by cause, by an existing mission predicate, or both.
// The first matching rule wins. Ordinary branches are only for successful steps.
export function failureTarget(node,state,run,cause){
  const branch=node.failureBranches?.find(entry=>(!entry.cause||entry.cause===cause)&&(!entry.when||testMissionPredicate(entry.when,state,run)));
  return branch?.next??node.onFailure??'failure';
}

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
  return {done:through>=item.minSurvivors,failed:through+stillFlying<item.minSurvivors,
    progress:through+' / '+record.ids.length+' escaped'+(item.minSurvivors<record.ids.length?' · Minimum '+item.minSurvivors:''),showProgressOnHud:true};
}
