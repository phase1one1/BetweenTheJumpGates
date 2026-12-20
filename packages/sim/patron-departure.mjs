// The homeworld roads close when the ancients leave (owner plan 2026-12-11; spec: homeworld access closes, earned equipment stays usable).
// Route planning and jumps already refuse the closed systems (location-access.mjs travelAuthorized). This module moves anyone still inside
// one (docked, flying, or loaded there from a save) to the road's public origin: docked at its port, or holding at its gate when no
// berth is open. Ship, cargo, gear, credits and mission runs travel with the pilot object; nothing is rebuilt or lost.
// Called every tick from tickRegion; it does nothing until `canon.ancientsDeparted` is set. A pilot in transit, on a hyperspace lane or
// in defeat recovery is left alone and moved once that ends.
import {patronsDeparted} from './location-access.mjs';
import {routeOfPermit} from './compact-routes.mjs';
import {clearInput,interactionPoint} from './flight.mjs';
import {cancelStaging} from './gate-pilot-transit.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';

const leavers={vorlon:'The Vorlons have gone beyond the Rim, and their space no longer answers.',shadow:'The Shadows have gone beyond the Rim, and Z’ha’dum no longer answers.'};

export function evictClosedPatronSystems(region){
  if(!patronsDeparted(region?.missionGraph))return 0;
  let moved=0,failure=null;
  for(const permit of ['vorlon','shadow']){
    const road=routeOfPermit(permit),origin=region.get(road[0]?.from);
    if(!origin)continue;
    for(const step of road){
      const world=region.get(step.systemId);
      if(!world||!world.pilots.size)continue;
      for(const pilot of [...world.pilots.values()]){
        // One pilot that cannot be moved stays where it is; the others still go (the error is reported by tickRegion).
        try{if(berthAtOrigin(world,origin,pilot,permit))moved++;}catch(error){failure??=error;}
      }
    }
  }
  if(failure)throw failure;
  return moved;
}

function berthAtOrigin(world,origin,pilot,permit){
  if(pilot.jump||pilot.hyper||pilot.trainingRecoverySeconds>0)return false;
  const port=origin.dockingClosed?null:origin.sites.find(site=>site.kind==='port'&&!site.destroyed);
  const point=port?interactionPoint(port):origin.gate&&gatePoint(origin.gate,0,0,-650);
  if(!point||!['x','y','z'].every(axis=>Number.isFinite(point[axis])))return false;
  clearInput(world,pilot.id);
  cancelStaging(pilot);
  world.pilots.delete(pilot.id);
  Object.assign(pilot,{x:point.x,y:point.y,z:point.z,yaw:port?(Number.isFinite(pilot.yaw)?pilot.yaw:0):gateYaw(origin.gate,0),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,
    docked:!!port,portId:port?.id??null,jump:null,course:null,gateStage:null,lockTarget:null,lockProgress:0,
    jumpMessage:leavers[permit]+' '+(port?'You are berthed at '+port.name+'.':'You are holding at the '+(origin.name||origin.systemId)+' gate.')});
  origin.pilots.set(pilot.id,pilot);
  return true;
}
