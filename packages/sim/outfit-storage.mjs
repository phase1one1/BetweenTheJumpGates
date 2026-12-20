import {getFittingOutfit,resolvePilotLoadout} from './flight-content.mjs';
import {allItems} from './systems-stock.mjs';

const definitions=new Map(allItems.map(item=>[item.id,item]));
// Auxiliary components predate physical storage mass. Give their small sealed
// housings a consistent allowance, including legacy items with no catalog ID.
export function itemMass(item){
  if(!item || item.category==='certificate')return 0;
  const definition=definitions.get(item.outfitId) ?? definitions.get(item.baseOutfitId) ?? getFittingOutfit(item.outfitId) ?? definitions.get(item.template);
  return Math.max(0,definition?.massKg ?? item.massKg ?? 12);
}
export function storageStatus(pilot,{account=pilot.account,fit=resolvePilotLoadout(pilot)}={}){
  const mounted=new Set(Object.values(account?.hardwareMounts ?? {}).map(binding=>binding.itemId));
  if(account?.installedItemId)mounted.add(account.installedItemId);
  const parked=new Set((account?.parkedShips ?? []).flatMap(ship=>Object.values(ship.hardwareMounts ?? {}).map(binding=>binding.itemId)));
  for(const ship of account?.parkedShips??[])if(ship.installedItemId)parked.add(ship.installedItemId);
  const items=[...(account?.items ?? [])];
  if(account?.tradeEscrow?.item && !items.some(item=>item.id===account.tradeEscrow.item.id))items.push(account.tradeEscrow.item);
  const storedKg=items.reduce((sum,item)=>sum+(mounted.has(item.id)||parked.has(item.id)?0:itemMass(item)),0);
  const usedKg=storedKg;
  const capacityKg=fit?.hull.salvageCapacityKg ?? Infinity;
  return {usedKg,capacityKg,remainingKg:Math.max(0,capacityKg-usedKg),overKg:Math.max(0,usedKg-capacityKg),fittedKg:fit?.massKg??0,fittingCapacityKg:fit?.hull.outfitMassKg??Infinity};
}
export function canStore(pilot,item){
  return storageStatus(pilot).remainingKg+1e-6>=itemMass(item);
}
export function storageChangeAllowed(pilot,account=pilot.account,fit=resolvePilotLoadout(pilot)){
  const prior=storageStatus(pilot);
  const after=storageStatus(pilot,{account,fit});
  const sameHull=fit?.hullId===resolvePilotLoadout(pilot)?.hullId;
  return after.usedKg<=after.capacityKg+1e-6 || sameHull&&prior.overKg>0&&after.usedKg<=prior.usedKg+1e-6;
}
export function storageRequirement(pilot,item){
  return 'Salvage locker needs '+itemMass(item).toLocaleString('en-US',{maximumFractionDigits:1})+' kg; '+
    storageStatus(pilot).remainingKg.toLocaleString('en-US',{maximumFractionDigits:1})+' kg available. Deposit loose outfits into Bonded Storage when landed, or trade/jettison them to make room.';
}
