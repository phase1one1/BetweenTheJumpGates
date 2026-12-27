import {fleetWeight} from './fleet-battle.mjs';

// The observer and transfers record the same evidence, even when a lost
// ship will no longer share the convoy's current system.
export function rememberOutcome(record,ship){
  // A bump that only cost shield or armor is no attack. What the ship has made good since no longer counts.
  if(ship.scraped)ship.scraped=ship.hull<ship.maxHull-1e-6?0:Math.min(ship.scraped,ship.maxArmor-ship.armor+ship.maxShield-ship.shield);
  const {id,hull,armor,shield,maxHull,maxArmor,maxShield,disabled,npcTarget,x,y,z}=ship;
  (record.outcomes??={})[id]={id,hull,armor,shield,maxHull,maxArmor,maxShield,disabled,npcTarget,x,y,z,
    destroyed:ship.destroyed&&!ship.despawned,weight:fleetWeight(ship.hullId),
    ...(ship.despawned&&{despawned:true}),...(ship.missionDeparted&&{departed:true}),
    ...(ship.missionGateDone&&ship.missionExit?.kind==='gate'&&{gateCrossed:true}),
    ...(ship.missionExit&&{exit:ship.missionExit}),...(ship.plundered&&{plundered:true}),
    ...(ship.missionArrived&&{arrived:true}),...(ship.scraped>0&&{scraped:ship.scraped}),...(ship.escaped&&{escaped:true}),...(ship.missionFlees&&{missionFlees:true})};
}
