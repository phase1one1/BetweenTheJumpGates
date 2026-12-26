import {describePilotFit} from './flight-content.mjs';
import {nearestFleetYard} from './fleet-transport.mjs';
import {prizeLoadoutId} from './prize-hulls.mjs';
import {reportCivilianAssault} from './npc-captains.mjs';
import {worldRegions} from './world-region.mjs';
import {worldClockMs} from './tick-rate.mjs';
import {capturedCondition} from './prize-condition.mjs';
import {occupiedHold} from './cargo.mjs';
import {storageChangeAllowed} from './outfit-storage.mjs';
import {boardShip} from './ship-shop.mjs';

const offers=new WeakMap();
const previews=new WeakMap();
const maxPrizes=64;
export const prizeShipStamp=pilot=>[
  pilot.account.activeShipId,pilot.account.activeShipGeneration??0,pilot.account.shipGeneration??0,
  pilot.hullId,pilot.prizeTravelRevision??0,
].join('|');
export const prizeLawAction=action=>['hijack','prizeCommand','prizePark'].includes(action);

function captureProblem(world,pilot,target,region,context){
  if(context?.replay||region?.trainingReplay)return 'Practice replays cannot award ships.';
  if(world.combatSpace||world.laneWorld||target.siteWreck)return 'A yard cannot tow this ship out of hyperspace.';
  if(target.account||target.hireOwnerId!=null||target.loaned||target.protectedCommission)
    return 'This is protected player property.';
  if(target.invulnerable||target.killableBy||target.canDisable===false||target.scriptedHullFloor||
    target.championKey||target.uniquePrize||target.psiPrincipal||target.trainingDrone||target.missionCooperativePayload||
    target.inTransit||target.missionDeparted||target.withdrawal==='transit')
    return 'This ship can’t be taken as a prize.';
  if(target.destroyed||!target.boardable||!target.disabled||!(target.hull>0)||target.plundered)
    return 'This ship is no longer available for capture.';
  if(target.hijackAttempted)return 'This ship’s one hijack attempt has been used.';
  if(target.missionEntity&&!context?.convoy?.(region,world,target,pilot))
    return 'This ship is part of a mission, so you can’t keep it.';
  if(!pilot.account.activeShipId||!prizeLoadoutId(pilot.hullId)||!prizeLoadoutId(target.hullId))
    return 'This hull has no compatible flight fit.';
  if((pilot.account.parkedShips?.length??0)>=maxPrizes)
    return 'Your parked fleet has reached its limit of '+maxPrizes+' ships.';
  return null;
}

function captureYard(region,ports,world,pilot,target,preview){
  const candidate={...pilot,account:{...pilot.account,localHeat:{...pilot.account.localHeat}}};
  reportCivilianAssault(world,{...target},candidate);
  if(!preview)return nearestFleetYard(region,ports,world,candidate);
  const heat=candidate.account.localHeat[world.systemId]??0,at=worldClockMs(world);
  let cache=previews.get(pilot);
  if(!cache||cache.world!==world||cache.account!==pilot.account||at<cache.at||at-cache.at>=1000){
    cache={at,world,account:pilot.account,yards:new Map()};previews.set(pilot,cache);
  }
  if(!cache.yards.has(heat))cache.yards.set(heat,nearestFleetYard(region,ports,world,candidate));
  return cache.yards.get(heat);
}

export function inspectHijack(world,pilot,target,context,{preview=false}={}){
  const region=worldRegions.get(world);
  if(!pilot?.account||!target)return {reason:'Select a disabled ship before sending a prize crew.'};
  const problem=captureProblem(world,pilot,target,region,context);
  if(problem)return {reason:problem};
  const fit=describePilotFit(pilot,prizeLoadoutId(target.hullId));
  if(!fit)return {reason:'This hull has no compatible flight fit.'};
  const yard=context?.ports&&captureYard(region,context.ports,world,pilot,target,preview);
  if(!yard)return {reason:'No permitted shipyard can receive this prize.'};
  const convoy=target.missionEntity?context.convoy(region,world,target,pilot):null;
  return {yard,fit,convoy};
}

// Record ownership immediately. The decision is attached only to this connection.
export function securePrize(world,pilot,target,{yard,fit}){
  const a=pilot.account;
  const occupied=new Set([a.activeShipId,...(a.parkedShips??[]).map(ship=>ship.id)]);
  let sequence=Number.isSafeInteger(a.prizeSequence)&&a.prizeSequence>=0&&a.prizeSequence<Number.MAX_SAFE_INTEGER?a.prizeSequence+1:1;
  while(occupied.has('captured-'+sequence))sequence=sequence===Number.MAX_SAFE_INTEGER?1:sequence+1;
  a.prizeSequence=sequence;
  const ship={
    id:'captured-'+sequence,portId:yard.portId,loadoutId:fit.id,
    provenance:{originalName:target.name??fit.hull.name,hullId:fit.hullId,
      faction:target.fleetFaction??target.faction??'civilian',systemId:world.systemId,
      year:worldRegions.get(world)?.missionGraph?.year??world.campaignYear??2258},
    ...capturedCondition(target,fit,a),
  };
  a.parkedShips=[...(a.parkedShips??[]),ship];
  Object.assign(target,{hijackAttempted:true,boardingState:'captured',boardable:false,destroyed:true,
    hull:0,stock:0,cargoStock:0,creditStock:0,aggressor:null,npcTarget:null});
  if(Object.hasOwn(target,'hp'))target.hp=0;
  delete target.scuttleMs;delete target.scuttleBy;
  return {ship,shipStamp:prizeShipStamp(pilot),world,yard,maxHull:fit.hull.hull,
    previousName:pilot.account.activeShipProvenance?.originalName??describePilotFit(pilot)?.hull.name??'previous ship'};
}

export function offerPrize(pilot,offer){offers.set(pilot,offer);}
export function discardPrizeOffer(pilot){offers.delete(pilot);}

function commandProblem(world,pilot,offer,ship){
  if(!ship)return 'This prize is no longer in your fleet.';
  if(offer.world!==world||pilot.jump||pilot.gateStage||pilot.docked||pilot.dockTransit)
    return 'You must be in flight in the capture system to take command.';
  if(offer.shipStamp!==prizeShipStamp(pilot)||pilot.disabled||pilot.trainingRecoverySeconds||!(pilot.hull>0))
    return 'Your original ship is no longer available for this switch.';
  if(ship.portId!==offer.yard.portId)return 'This prize has moved to a different berth.';
  const fit=describePilotFit(pilot,ship.loadoutId);
  if(!fit)return 'The prize fit could not be loaded.';
  if(occupiedHold(pilot.account)>fit.hull.cargoCrates)return 'Your freight and passengers need a larger hold.';
  const a=pilot.account;
  const previous={hardwareMounts:a.hardwareMounts,installedItemId:a.installedItemId};
  const account={...a,parkedShips:[...a.parkedShips,previous],hardwareMounts:ship.hardwareMounts,installedItemId:ship.installedItemId};
  if(!storageChangeAllowed(pilot,account,fit))return 'Your loose outfits exceed the prize’s locker capacity.';
  return null;
}

export function prizeOfferView(world,pilot){
  const offer=offers.get(pilot);
  if(!offer)return;
  const ship=pilot.account.parkedShips?.find(entry=>entry.id===offer.ship.id);
  if(!ship)return;
  const reason=commandProblem(world,pilot,offer,ship);
  return {shipId:ship.id,name:ship.provenance.originalName,portName:offer.yard.name,
    previousName:offer.previousName,hullFraction:ship.hull/offer.maxHull,...(reason&&{reason})};
}

export function prizeOrder(world,pilot,order,commit){
  const offer=offers.get(pilot);
  if(!offer||offer.ship.id!==order.shipId)return;
  const ship=pilot.account.parkedShips?.find(entry=>entry.id===order.shipId);
  if(!ship)return;
  const a=pilot.account;
  if(order.action==='prizePark'){
    offers.delete(pilot);
    a.lawNotice=a.receipt=ship.provenance.originalName+' is parked at '+offer.yard.name+'.';
    return;
  }
  const problem=commandProblem(world,pilot,offer,ship);
  if(problem){a.lawNotice=problem+' The prize is parked at '+offer.yard.name+'.';return;}
  const before={...pilot,account:{...a}};
  try {
    const result=boardShip(pilot,ship,{previousPortId:offer.yard.portId,restoreCondition:true});
    if(result.refusal){a.lawNotice=result.refusal;return;}
    a.parkedShips=[...a.parkedShips,result.previous];
    a.lawNotice=a.receipt='You took command of '+ship.provenance.originalName+'. Your previous ship is parked at '+offer.yard.name+'.';
    commit?.();
    offers.delete(pilot);
  } catch(error){
    for(const key of Object.keys(pilot))if(!Object.hasOwn(before,key))delete pilot[key];
    Object.assign(pilot,before);
    throw error;
  }
}
