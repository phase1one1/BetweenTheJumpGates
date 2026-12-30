import {findMissionEntities,missionPilotKey} from './mission-entities.mjs';
import {pilotSystemId} from './regional.mjs';

// Observation scans (objective type `scan`, mission-system.mjs). One engine rule for every mission:
// - A scan begins by itself once a pilot is inside its range and at or under its speed limit (scanStarter). Key 0 / the `interact` order
//   still starts it at once.
// - A scan that is stopped says why (`reason` on the scan record: range, speed or left) and starts again by itself when a pilot qualifies.
// - The mission view carries plain rows for the flight HUD (scanRow); the client draws the bar and the words.
const alive=ship=>!ship.destroyed&&ship.hull>0;
const gap=(pilot,position)=>Math.hypot(pilot.x-position[0],pilot.y-position[1],pilot.z-position[2]);

// Seconds a stopped scan waits before it may start again by itself (no flicker at the speed limit) and seconds the HUD keeps saying why it stopped.
export const SCAN_RESTART_GAP=1;
export const SCAN_STOP_SHOWN=6;
// The HUD says what to do once a pilot is within this many scan radii of the contact.
const NEAR_FACTOR=3;

// Every single objective of a step with its path, and of those the scans (run.scans is keyed by the path, so each scan keeps its own seconds).
export function objectiveLeaves(item,path='0'){
  return item.objectives?item.objectives.flatMap((child,index)=>objectiveLeaves(child,path+'.'+index)):[{item,path}];
}
export function scanLeaves(node){return [...objectiveLeaves(node.objective),...(node.optional?.objective.type==='scan'?[{item:node.optional.objective,path:'optional'}]:[])].filter(row=>row.item.type==='scan');}

// Where the scan is measured from. Of a group, the ship nearest to this pilot counts: beside any of six crates is beside the crates.
export function scanSpot(region,run,item,pilot){
  const ships=item.group?findMissionEntities(region,run,item.group).filter(alive):[],away=ship=>gap(pilot,[ship.x,ship.y,ship.z]);
  const ship=pilot?ships.reduce((best,next)=>best&&away(best)<=away(next)?best:next,undefined):ships[0];
  return {position:item.position??(ship&&[ship.x,ship.y,ship.z]),systemId:item.systemId??(item.group&&run.groups[item.group])?.systemId};
}

// Why this pilot cannot scan this contact right now: null when ready, otherwise 'left' (docked, jumping, disabled, away or gone),
// 'range', 'view' or 'speed'. `view:true` on a scan objective: the pilot must keep the contact ahead of the ship, on screen, for as long as the
// scan runs (filming it); it works at any speed unless the objective sets one, and from up to SCAN_VIEW_RADIUS.
export const SCAN_VIEW_RADIUS=10000;
const VIEW_COS=Math.cos(35*Math.PI/180);// about as far off the nose as the flight view shows
const speedLimit=item=>item.maxSpeed??(item.view?undefined:25);
function inView(pilot,[x,y,z]){
  const dx=x-pilot.x,dy=y-pilot.y,dz=z-pilot.z,away=Math.hypot(dx,dy,dz),yaw=pilot.yaw??0,pitch=pilot.pitch??0;
  return !(away>0)||(dx*Math.sin(yaw)*Math.cos(pitch)+dy*Math.sin(pitch)+dz*Math.cos(yaw)*Math.cos(pitch))/away>=VIEW_COS;
}
export function scanBlock(region,run,item,pilot){
  if(!pilot||pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds||pilot.destroyed||pilot.hull<=0)return 'left';
  const {position,systemId}=scanSpot(region,run,item,pilot);
  if(!position||pilotSystemId(region,pilot)!==systemId)return 'left';
  if(gap(pilot,position)>item.radius)return 'range';
  if(item.view&&!inView(pilot,position))return 'view';
  return pilot.speed>speedLimit(item)?'speed':null;
}

// A finished main scan ends the node and cuts off an unfinished optional objective at the same contact or place (the far-side survey:
// scan from 1 km, optional close pass at 450 m). Such a scan waits for the pilot's own action until the optional objective is settled.
export function scanHeldForOptional(region,run,node,item,path){
  const other=node.optional?.objective;
  if(!other||path==='optional'||run.optionalProgress?.status)return false;
  if(item.group&&other.group===item.group)return true;
  const here=scanSpot(region,run,item),there=scanSpot(region,run,other);
  return !!here.position&&!!there.position&&here.systemId===there.systemId&&
    Math.hypot(here.position[0]-there.position[0],here.position[1]-there.position[1],here.position[2]-there.position[2])<=item.radius;
}

// The pilot who starts an open scan: the nearest one that is ready (ties by key, so the order of pilots never matters).
export function scanStarter(region,run,item,pilots){
  return pilots.filter(pilot=>!scanBlock(region,run,item,pilot)).map(pilot=>({pilot,key:missionPilotKey(pilot),away:gap(pilot,scanSpot(region,run,item,pilot).position)}))
    .sort((a,b)=>a.away-b.away||(a.key<b.key?-1:a.key>b.key?1:0))[0]?.pilot;
}

// Record that the scan stopped, and why. Called only on the tick that stops it.
// A scan objective with `keeps:true` holds on to the seconds already banked, and goes on from there.
export function stopScan(run,scan,reason,item){if(!item?.keeps)scan.elapsed=0;scan.interrupted=true;scan.reason=reason;scan.stoppedAt=run.elapsed;}

// `task` {line, doing} on a scan objective: the pilot holds beside the contact for work other than a scan ("Cutting her free"). The rule is
// the same; the checklist shows `line` and the flight HUD `doing`.
// One row of the mission view for a joined pilot who is flying in the contact's system and near it, or null. `state` is one of
// near (move or slow down: see distance, speed, radius, maxSpeed, blocked), scanning, stopped (reason) and complete.
export function scanRow(region,run,node,{item,path},pilot,key,subject){
  const scan=run.scans?.[path],{position,systemId}=scanSpot(region,run,item,pilot);
  if(!pilot||pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds||!position||pilotSystemId(region,pilot)!==systemId)return null;
  const base={id:path,kind:'scan',...(path==='optional'&&{optional:true}),subject,...(item.task&&{task:item.task.doing}),duration:item.duration,radius:item.radius,...(item.view&&{view:true}),...(speedLimit(item)!==undefined&&{maxSpeed:speedLimit(item)})},elapsed=Math.min(item.duration,scan?.elapsed??0);
  if(elapsed>=item.duration)return {...base,state:'complete',elapsed};
  if(path==='optional'&&run.optionalProgress?.status)return null;
  if(scan&&!scan.interrupted)return {...base,state:'scanning',elapsed,mine:scan.actor===key};
  if(scan?.reason&&scan.actor===key&&run.elapsed-(scan.stoppedAt??-Infinity)<=SCAN_STOP_SHOWN)return {...base,state:'stopped',elapsed:item.keeps?elapsed:0,reason:scan.reason};
  const away=gap(pilot,position);
  if(away>item.radius*NEAR_FACTOR)return null;
  return {...base,state:'near',elapsed:item.keeps?elapsed:0,distance:Math.round(away),speed:Math.round(pilot.speed??0),blocked:scanBlock(region,run,item,pilot),
    ...(scanHeldForOptional(region,run,node,item,path)&&{optionalFirst:node.optional.label})};
}
