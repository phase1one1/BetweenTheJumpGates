import {combatSystems} from './loadout-swap.mjs';

// The one way a new ship joins a pilot's parked fleet: bought from a yard, released by a commission or delivered on an order.
export const parkedCondition=Object.freeze(['shield','armor','hull','ammo','mountAmmo','hullScars','capacitor']);
/** Park a factory-new ship at `portId` beside the pilot's own. Returns the parked record. */
export function parkNewShip(pilot,fit,{id,portId=pilot.portId}){
  const account=pilot.account,next=combatSystems(fit,account),ship={id,portId,loadoutId:fit.id};
  for(const key of parkedCondition)if(next[key]!==undefined)ship[key]=next[key];
  account.parkedShips=[...(account.parkedShips??[]),ship];
  return ship;
}
