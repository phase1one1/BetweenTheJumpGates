import {battleTheatre} from './battle-theatres.mjs';
import {routeTrafficReserve} from './fleet-ops.mjs';
import {effectiveTime,npcShipCount,waveDuration} from './fleet-roster.mjs';
import {shipBudgetFor} from './traffic-profile.mjs';
import {routeFleetTrafficHeld} from './route-battle-fleet.mjs';

// When a whole convoy needs reserved space, admit it after the route has
// had an open encounter window. Its normal visit then runs uninterrupted.
const encounterWindowSeconds=75;
const windows=new WeakMap();

function windowFor(world,theatre){
  let state=windows.get(world);
  if(state?.theatre!==theatre){
    state={theatre,availableSeconds:0};
    windows.set(world,state);
  }
  return state;
}

function shipSlots(world){
  return shipBudgetFor(world.systemId,world.warLevel)-npcShipCount(world,{includeIncoming:true});
}

export function advanceFleetTrafficWindow(world,dt){
  const theatre=battleTheatre(world);
  if(!theatre){windows.delete(world);return;}
  const state=windowFor(world,theatre);
  const reserve=routeTrafficReserve(world,theatre);
  if(!reserve || world.clash?.phase==='live' || state.availableSeconds>=encounterWindowSeconds)return;
  const slots=shipSlots(world);
  // Standing ships or retained prizes may leave less than a full battle
  // window. Traffic still gets its turn if no other visit is using space.
  if(slots>=reserve || slots>0 && !world.fleetWaves.some(wave=>!wave.standing&&
    wave.members.some((craft,i)=>!craft.destroyed&&effectiveTime(wave,i)<waveDuration)))state.availableSeconds+=dt;
}

export function fleetTrafficAdmission(world,ships,{allowOverflow=false}={}){
  const theatre=battleTheatre(world);
  if(!theatre)return 'regular';
  if(ships>0&&routeFleetTrafficHeld(world))return;
  const slots=shipSlots(world),reserve=routeTrafficReserve(world,theatre);
  if(ships>slots)return;
  if(ships+reserve<=slots)return 'regular';
  if(allowOverflow && world.clash?.phase!=='abstract' &&
    windowFor(world,theatre).availableSeconds>=encounterWindowSeconds)return 'overflow';
}

export function consumeFleetTrafficWindow(world){
  windows.get(world).availableSeconds=0;
}
