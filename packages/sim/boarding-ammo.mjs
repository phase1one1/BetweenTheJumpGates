import {ammunition,weapons} from './flight-content.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {trafficGroups} from './npc-weapon-groups.mjs';
import {analogueProfile,npcAnalogues} from './npc-energy.mjs';

// NPC ordnance uses the catalog weapon analogue for its actual round type.
const ammoOf=id=>weapons[id]?.ammo ?? analogueProfile(npcAnalogues[id])?.ammo;
const count=value=>Number.isSafeInteger(value)&&value>0?value:0;
export const ammoReserveLimit=id=>id==='heavyMissile'?3:id==='navBeacon'?5:24;
export function recoverableAmmo(ship,sappers=false){
  const totals={};
  const add=(id,n)=>{if(id && Object.hasOwn(ammunition,id))totals[id]=(totals[id]??0)+count(n);};
  const fit=fleetFits[ship.hullId];
  if(ship.resistanceMissiles){
    // The active substituted weapon consumes mainAmmo; unknown state is not a grant.
    add(weapons.heavyGuided?.ammo,ship.mainAmmo);
  }else if(fit?.mainMagazine!==undefined){
    add(ammoOf(fit.weapon),ship.mainAmmo===undefined?fit.mainMagazine:ship.mainAmmo);
  }
  const rack=fit?.secondaryRack;
  if(rack){
    const remaining=Array.isArray(ship.npcSecondaryMounts)
      ? ship.npcSecondaryMounts.reduce((sum,state)=>sum+count(state.ammo),0)
      : ship.npcSecondaryAmmo===undefined?rack.magazine:count(ship.npcSecondaryAmmo);
    add(ammoOf(rack.weapon),remaining);
  }
  trafficGroups(ship).forEach((group,index)=>{
    if(group.ammo===null)return;
    const remaining=Array.isArray(ship.npcGroups)?ship.npcGroups[index]?.ammo:group.ammo;
    add(ammoOf(group.weapon.id),remaining);
  });
  // Sappers open extra locker bays without duplicating spent ammunition.
  return Object.entries(totals).map(([ammoId,quantity])=>{
    const cap=ammoId==='heavyMissile'?(sappers?2:1):(sappers?8:5);
    return {ammoId,quantity:Math.min(quantity,cap)};
  }).filter(entry=>entry.quantity>0);
}
