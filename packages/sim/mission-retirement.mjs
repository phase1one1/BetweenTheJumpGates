import {fleetGateBusy} from './faction-fleet.mjs';
import {holdForWing} from './mission-carriers.mjs';
import {hasOwnJumpPoint} from './mission-transit.mjs';
import {isCapitalHull} from './capital-hulls.mjs';
import {gatePoint} from './gate-frame.mjs';
import {approachDepth,holdingSpot,inThroat,pilotOnApproach} from './gate-lane.mjs';
import {avoidanceGoal} from './gate-staging.mjs';
import {hullBound,hullDistance} from './compound-sweep.mjs';
import {withdrawalGateActivity} from './gate-withdrawal.mjs';
import {beginJumpOut,markMissionDeparted} from './jump-fx.mjs';
import {approachBay,recoverFighter} from './carrier-deck.mjs';
import {contactSpeedLimit} from './jump-timing.mjs';
import {capitalLaneOffset,capitalWaiting,missionStageDistance,stagingTolerance} from './mission-gate-queue.mjs';
import {brakingSpeed,flyToward,npcLimits,slewFacing,steerVelocity} from './npc-performance.mjs';
import {isFighterClass} from './npc-strafe.mjs';
import {planetDetour,worldBodies} from './planet-flight.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {gateApproachGoal,startWardGateRun,stepWardGateRun} from './ward-gate.mjs';

export const canOpenRetirementPoint=ship=>hasOwnJumpPoint(ship.hullId)&&!ship.missionVortex&&!ship.missionGateRun&&!ship.missionGateDone&&!ship.missionGateIncoming&&!ship.missionGateArrive;
// Scene-scoped ships (owner 2026-11-29): a group is released when the run leaves the node that spawned it and no reachable node names it.
// A released ship uses the same retire path as a run's end, with a status line that fits its role.
const RELEASE_LINES={'customs-checkpoint':'Inspection over · returning to patrol',customs:'Inspection over · returning to patrol',inspector:'Inspection over · returning to patrol',
  patrol:'Patrol over · returning to patrol',freighter:'Job done · heading for the jumpgate',convoy:'Job done · heading for the jumpgate',escort:'Job done · heading for the jumpgate',
  'passenger-ferry':'Job done · heading for the jumpgate',attacker:'Broke off · running for the jumpgate',strike:'Broke off · running for the jumpgate'};
const releaseLine=ship=>RELEASE_LINES[ship.missionShipRole]??(ship.missionHostile?'Broke off · running for the jumpgate':'Job done · heading for the jumpgate');
export function retireShip(world,ship,line,berth){
  if(holdForWing(ship,'retire'))return;
  const text=line?releaseLine(ship):'Operation ended · returning to the jumpgate';
  ship.missionHostile=false;ship.aggressor=null;ship.npcTarget=null;ship.alertSeconds=0;ship.missionRetiring=true;
  if(ship.missionInspectionTarget){delete ship.missionInspectionTarget;ship.missionRole='avoid';}
  delete ship.missionCeased;delete ship.missionPost;delete ship.missionPostSpeed;delete ship.missionPostYaw;delete ship.missionPostWithin;delete ship.missionPostBlind;delete ship.missionPostFacing;delete ship.missionPostTurnIn;delete ship.missionPosted;delete ship.missionCuts;delete ship.missionPresses;delete ship.missionDepart;ship.missionHold=false;ship.missionHoldFire=false;ship.missionAnchored=false;// a held, ceased or posted ship flies out again
  ship.status=text;
  if(ship.missionRecoverGroup)return;
  if(berth){
    ship.status=berthLine(berth);
    ship.missionRoute={destination:[berth.x,berth.y,berth.z],speed:75};
    return;
  }
  if(canOpenRetirementPoint(ship)||ship.jumpOutAt>0||!world.gate){beginJumpOut(ship);return;}
  ship.missionRoute={destination:[world.gate.x,world.gate.y,world.gate.z],speed:75};
}
export function receivingVisitors(world,ship){
  return !ship.disabled&&!ship.crippled&&world.traffic.some(wing=>wing!==ship&&wing.missionRun===ship.missionRun&&
    wing.missionRecoverGroup===ship.missionGroup&&!wing.disabled&&!wing.destroyed&&wing.hull>0&&!wing.crippled);
}
export function retireGroupShips(region,record,line){
  const world=region.get(record.systemId);if(!world)return;
  if(record.config?.carrierGroup)delete record.pendingLaunch;
  for(const id of record.ids){
    const ship=world.traffic.find(entry=>entry.id===id);
    if(!ship||ship.disabled||ship.destroyed||ship.missionRetiring||ship.missionForming||ship.missionVortex?.kind==='depart')continue;// authored departure owns the ship until it leaves
    if(line&&(ship.missionGateRun||ship.missionGateDone||ship.missionGateArrive))continue;// a ward in a gate crossing is not released
    if(line&&ship.missionInspectionTarget&&ship.alertSeconds>0)continue;
    // Resolving a dialogue immediately after recall must not race a generic
    // recovery. The wing's own rendezvous clock bounds this wait.
    if(!line&&!ship.carrierDeck&&!ship.missionDepart&&!ship.missionVortex&&receivingVisitors(world,ship)){
      Object.assign(ship,{missionRecall:'retire',missionHoldFire:true,aggressor:null,npcTarget:null,speed:0,vx:0,vy:0,vz:0});
      continue;
    }
    if(record.config?.carrierGroup)ship.missionRecoverGroup=record.config.carrierGroup;
    retireShip(world,ship,line,returnPort(world,record));
  }
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const steer=(world,ship,point,dt,landing=false)=>{
  // Outside the gate's contact-free throat converging hulls can wedge
  // together. Use the pilot's tangent steering around nearby wingmates.
  if(!inThroat(world,ship)&&Math.hypot(ship.vx,ship.vy,ship.vz)<15&&distance(ship,point)>stagingTolerance){
    const radius=hullBound(shipBoxes(ship)),obstacles=[];
    for(const other of world.traffic){
      if(other===ship||!other.missionRetiring||other.destroyed||other.inTransit||inThroat(world,other))continue;
      // One yields, or two approaching the same slot can chase each
      // other's detour. Larger hull first, then stable formation order.
      const otherRadius=hullBound(shipBoxes(other));
      if(radius>otherRadius||radius===otherRadius&&String(ship.id).localeCompare(String(other.id))<0)continue;
      const clearance=radius+otherRadius+6;
      if(distance(ship,other)<clearance+100)obstacles.push([other.x,other.y,other.z,clearance]);
    }
    point=avoidanceGoal(ship,point,obstacles);
  }
  if(distance(ship,point)<.01)ship.vx=ship.vy=ship.vz=0;
  else flyToward(ship,[point.x,point.y,point.z],Infinity,dt,{avoidPlanet:landing?[]:worldBodies(world)});
  ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
};

// Where a group goes when its part is over: its berth, or the place it was on its way to (`onward`), which it flies on to and is gone.
const berthLine=berth=>(berth.onward?'Heading for ':'Returning to ')+berth.name;
export function returnPort(world,record){
  const id=record?.config?.returnPortId,onward=record?.config?.onward;
  if(onward){const [x,y,z]=onward.position;return {name:onward.name,x,y,z,onward:true};}
  return id&&world.sites.find(site=>site.kind==='port'&&site.id===id);
}

const LANDING_RANGE=600;// metres
export function returnToBerth(world,ship,port,dt){
  const radius=port.radius??40,angle=ship.missionPhase??0,r=Math.min(26,radius*.5);
  // A berth on the ground lies inside the distance ships keep from a planet: the last stretch goes straight to it, or a big ship circles for ever.
  steer(world,ship,{x:port.x+r*Math.cos(angle),y:port.y+r*Math.sin(angle),z:port.z},dt,distance(ship,port)<LANDING_RANGE);
  ship.status=berthLine(port);
  if(port.onward){if(distance(ship,port)<=250)markMissionDeparted(ship);return;}
  if(distance(ship,port)<=Math.min(40,radius)&&ship.speed<=contactSpeedLimit){
    ship.status='Docked at '+port.name;
    markMissionDeparted(ship,'dock',port.id);
  }
}

// A wing may lose its carrier, or be unable to catch a ship that never
// slows down. Bound the rendezvous, then let ordinary retirement take over.
export function recoveryTarget(world,run,ship,dt){
  const group=ship.missionRecoverGroup;
  if(!group)return;
  ship.missionRecoverElapsed=(ship.missionRecoverElapsed??0)+dt;
  const record=run.groups[group];
  if(record?.systemId===world.systemId&&ship.missionRecoverElapsed<=90){
    const parent=world.traffic.find(other=>other!==ship&&record.ids.includes(other.id)&&
      other.hull>0&&!other.destroyed&&!other.disabled&&!other.crippled&&!other.inTransit&&
      (!other.missionDepart&&!other.missionRetiring&&!other.missionWithdrawing||ship.carrierId===other.id&&other.missionRecall)&&!other.missionDeparted&&
      !other.missionGateRun&&!other.missionGateArrive&&!other.missionGateIncoming&&other.missionVortex?.kind!=='depart');
    if(parent)return parent;
  }
  delete ship.missionRecoverGroup;
  delete ship.missionRecoverElapsed;
}

// Brake relative to the moving hull, so an overflight at combat speed never
// counts as a landing. Approach the actual surface rather than a bounding sphere.
export function returnToCarrier(world,ship,parent,dt){
  ship.status='Returning to '+parent.name;
  if(ship.carrierId){
    if(approachBay(world,parent,ship,dt)&&recoverFighter(parent,ship))
      markMissionDeparted(ship,'carrier',ship.missionRecoverGroup);
    return;
  }
  const offset=hullBound(shipBoxes(ship))+4;
  const gap=hullDistance(parent,ship,shipBoxes(parent))-offset;
  const {vx=0,vy=0,vz=0}=parent;
  if(gap<=10&&Math.hypot(ship.vx-vx,ship.vy-vy,ship.vz-vz)<=contactSpeedLimit){
    markMissionDeparted(ship,'carrier',ship.missionRecoverGroup);
    return;
  }
  const detour=planetDetour(ship,parent,160,worldBodies(world)??[]);
  const goal=detour??parent,limits=npcLimits(ship);
  const dx=goal.x-ship.x,dy=goal.y-ship.y,dz=goal.z-ship.z;
  const reach=Math.min(limits.speedLimit,brakingSpeed(limits.accel,gap));
  const factor=reach/(Math.hypot(dx,dy,dz)||1);
  steerVelocity(ship,{x:dx*factor+(detour?0:vx),y:dy*factor+(detour?0:vy),z:dz*factor+(detour?0:vz)},dt,limits);
  slewFacing(ship,dx,dy,dz,dt,limits);
}

// Parallel crossings follow the gate axis, so clearance depends on the
// silhouette across that axis. Adjacent lanes are sqrt(2) offsets apart.
// Reserve staging tolerance each side and 10 m between hulls. Wide or
// angled boxes take the center alone. Rows behind wait clear of the stern.
const capitalLanes=[[0,-capitalLaneOffset],[capitalLaneOffset,0],[-capitalLaneOffset,0],[0,capitalLaneOffset]];
const laneLimit=capitalLaneOffset/Math.SQRT2-stagingTolerance-5;
const fighterLanes=[[-65,65],[65,65],[-65,-65],[65,-65]];
const fitsLane=ship=>shipBoxes(ship).every(box=>!box.yaw&&!box.pitch&&!box.roll&&
  Math.hypot(Math.abs(box.x)+box.hx,Math.abs(box.y)+box.hy)<=laneLimit);
const gatePatience=60;

// The side and front waypoints are spent once a ship reaches stage. Keep
// its lane in the same approach coordinates for the rest of the crossing.
// If a ship in the first row leaves, its followers advance straight ahead
// rather than changing lanes across a neighbour's bow.
function reserveLane(gate,ship,lanes,peers){
  const approach=ship.missionGateApproach;
  const assignedTo=([x,y])=>other=>other.missionGateApproach?.phase==='stage'&&
    other.missionGateApproach.x===x&&other.missionGateApproach.y===y;
  if(!lanes.some(lane=>assignedTo(lane)(ship))){
    const slots=lanes.map(lane=>({lane,count:peers.filter(assignedTo(lane)).length,
      distance:Math.hypot(lane[0]-approach.x,lane[1]-approach.y)}));
    slots.sort((a,b)=>a.count-b.count||a.distance-b.distance);
    [approach.x,approach.y]=slots[0].lane;
  }
  return lanes.map(lane=>{
    const front=gatePoint(gate,...lane,-missionStageDistance(ship));
    return peers.filter(assignedTo(lane)).sort((a,b)=>distance(a,front)-distance(b,front)||String(a.id).localeCompare(String(b.id)));
  });
}

export function retireThroughGate(world,run,ship,dt){
  const gate=world.gate;
  if(!gate){if(!ship.missionVortex)beginJumpOut(ship);return;}
  if(ship.missionGateRun){
    if(stepWardGateRun(ship,gate,dt))markMissionDeparted(ship,'gate');
    ship.status='Jumping clear';return;
  }
  const approach=gateApproachGoal(ship,gate);
  if(ship.missionGateApproach.phase!=='stage'){steer(world,ship,approach,dt);return;}
  const fighter=isFighterClass(ship);
  const peers=world.traffic.filter(other=>other.missionRetiring&&other.missionRun===ship.missionRun&&
    !other.destroyed&&!other.disabled&&!other.crippled&&other.hull>0&&!other.missionVortex&&!other.missionGateIncoming&&
    !other.missionGateArrive&&!other.missionRecoverGroup&&!returnPort(world,run.groups[other.missionGroup])&&isFighterClass(other)===fighter
  );
  const lanes=fighter?fighterLanes:peers.every(other=>isCapitalHull(other.hullId)&&fitsLane(other))?capitalLanes:[[0,0]];
  const queues=reserveLane(gate,ship,lanes,peers);
  const depth=queues.find(queue=>queue.includes(ship))?.indexOf(ship);
  if(depth===undefined)return;
  const {x,y}=ship.missionGateApproach;
  const rowPitch=fighter?400:525;
  const point=gatePoint(gate,x,y,-missionStageDistance(ship)-depth*rowPitch);
  // A pilot flying to the gate goes first. A ship that waited in the lane would block the pilot's slot while it waits for the pilot.
  if(pilotOnApproach(world)&&inThroat(world,point,approachDepth)){
    ship.status='Giving way at the jumpgate';
    steer(world,ship,holdingSpot(world,ship),dt);
    return;
  }
  steer(world,ship,point,dt);
  if(distance(ship,point)>stagingTolerance)return;
  ship.status='Waiting for the jumpgate';
  ship.missionGateGather=(ship.missionGateGather??0)+dt;
  if(depth===0&&!world.fleetGateBlocked&&!pilotOnApproach(world)&&!fleetGateBusy(world)&&
      !withdrawalGateActivity(world)&&(isCapitalHull(ship.hullId)||!capitalWaiting(world))){
    const ready=[];
    for(const [i,[other]] of queues.entries())if(other&&distance(other,gatePoint(gate,...lanes[i],-missionStageDistance(other)))<=stagingTolerance)ready.push(other);
    // Wait briefly for wingmates, never for the slowest ship on the map.
    if(ready.length===Math.min(peers.length,lanes.length)||ship.missionGateGather>=3){
      for(const other of ready){
        startWardGateRun(other);
        if(lanes.length>1)other.missionGateRun.parallel=true;
      }
      return;
    }
  }
  ship.missionGateWait=(ship.missionGateWait??0)+dt;
  if(ship.missionGateWait>gatePatience)markMissionDeparted(ship);
}
