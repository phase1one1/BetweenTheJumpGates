import {canReceiveHardware,hardwareInstalled,bindHardware} from './hardware-inventory.mjs';
import {addRetrofitLoadoutId,baseLoadoutId,describePilotFit,replacementFit,resolvePilotLoadout,retrofitOffers,retrofitOptions,retrofitRecordPositions} from './flight-content.mjs';
import {storageStatus} from './outfit-storage.mjs';
import {isProtectedProperty} from './property-protection.mjs';
import {combatSystems,carryAmmo,carryMountAmmo} from './loadout-swap.mjs';
import {clampCapacitor} from './pilot-training-power.mjs';
import {stocked} from './ship-shop.mjs';

const optionFor=(hullId,id)=>retrofitOptions(hullId).find(option=>option.id===id);
const receipt=(account,text)=>{account.receipt=text;return true;};
function setFit(pilot,fit){
  const next=combatSystems(fit,pilot.account);
  for(const [field,max] of [['shield','maxShield'],['armor','maxArmor'],['hull','maxHull']])
    next[field]=next[max]*(pilot[max]>0?Math.max(0,Math.min(1,pilot[field]/pilot[max])):0);
  next.ammo=carryAmmo(pilot,fit);next.mountAmmo=carryMountAmmo(pilot,fit);
  next.capacitor=clampCapacitor(pilot.capacitor,next.maxCapacitor);
  Object.assign(pilot,next);
}
function recordFits(pilot,record){
  return record?.version===1&&record.shipId===pilot.account?.activeShipId&&record.hullId===pilot.hullId&&
    Number.isSafeInteger(record.revision)&&record.revision>=1&&!!resolvePilotLoadout(pilot);
}
export function retrofitOrder(pilot,order,services,systemId){
  if(!['installRetrofit','removeRetrofit','installRetrofitWeapon','swapRetrofitWeapon'].includes(order?.action))return false;
  const a=pilot.account,hangar=services?.hangar;
  if(!pilot.docked||!hangar||!stocked(hangar,'outfitter'))return receipt(a,'Dock at an outfitter to manage this retrofit.');
  if((a.localHeat?.[systemId]??0)>=2)return receipt(a,'Local warrant: yard services suspended.');
  if(typeof a.activeShipId!=='string'||order.expectedShipId!==a.activeShipId||
    !Number.isSafeInteger(a.activeShipGeneration)||order.expectedShipGeneration!==a.activeShipGeneration)
    return receipt(a,'Your active ship changed since this order was prepared. Refresh the shipyard.');
  const old=a.activeRetrofit,revision=old?.revision??0;
  if(!Number.isSafeInteger(order.expectedRevision)||order.expectedRevision!==revision)
    return receipt(a,'Retrofit changed since this panel was opened. Refresh the shipyard.');
  if(old&&!recordFits(pilot,old))return receipt(a,'Retrofit record does not match this ship fit. Contact the host before changing equipment.');
  const positions=retrofitRecordPositions(old,a);
  if(order.action==='installRetrofit'){
    const option=optionFor(pilot.hullId,order.optionId);
    if(!option)return receipt(a,'This hull has no retrofit position for that mount.');
    if(option.legacy)return receipt(a,'That frame is no longer offered for this hull. Buy the retrofit position instead.');
    if(option.position!==positions.length+1)
      return receipt(a,positions.length>=retrofitOffers(pilot.hullId).length?'Every retrofit position on this ship is already bought.':'Buy the retrofit positions in order.');
    const fitId=addRetrofitLoadoutId(pilot.loadoutId,option.fitMarker,option.id,option.mountId),fit=describePilotFit(pilot,fitId);
    if(!fit||fit.hullId!==pilot.hullId||fit.massKg>fit.hull.outfitMassKg)
      return receipt(a,'The retrofit would exceed this ship’s fitting mass.');
    const price=hangar.testMode?0:option.price;
    if(a.credits<price)return receipt(a,'Insufficient credits for this retrofit.');
    a.activeRetrofit=old?{...old,fitId,revision:revision+1,more:[...(old.more??[]),{mountId:option.mountId,optionId:option.id}]}
      :{version:1,shipId:a.activeShipId,hullId:pilot.hullId,mountId:option.mountId,optionId:option.id,fitId,revision:1,itemId:null};
    pilot.loadoutId=fitId;a.credits-=price;
    return receipt(a,'Retrofit position '+option.position+' installed for '+price+' cr.');
  }
  if(!old)return receipt(a,'This ship has no purchased retrofit position.');
  if(order.action==='removeRetrofit'){
    // Positions come off from the last bought backwards.
    const last=positions.at(-1);
    if(last.itemId||Object.values(a.hardwareMounts??{}).some(binding=>binding.mount===last.mountId))
      return receipt(a,'Return the installed weapon to inventory before removing this position.');
    if(positions.length>1){
      const fitId=pilot.loadoutId.slice(0,pilot.loadoutId.indexOf('@')+1)+pilot.loadoutId.slice(pilot.loadoutId.indexOf('@')+1).split(',').filter(entry=>entry.split('=')[0]!==last.mountId).join(',');
      const fit=describePilotFit(pilot,fitId);
      if(!fit||fit.hullId!==pilot.hullId)return receipt(a,'The retrofit position could not be removed safely.');
      pilot.loadoutId=fitId;a.activeRetrofit={...old,fitId,revision:revision+1,more:old.more.slice(0,-1)};
      return receipt(a,'Empty retrofit position removed. No refund issued.');
    }
    const baseId=baseLoadoutId(pilot.loadoutId);
    const fit=describePilotFit(pilot,baseId);
    if(!fit||fit.hullId!==pilot.hullId)return receipt(a,'The original ship fit could not be restored safely.');
    pilot.loadoutId=fit.id;delete a.activeRetrofit;
    return receipt(a,'Empty retrofit position removed. No refund issued.');
  }
  const position=positions.find(p=>p.mountId===order.mountId);
  if(!position)return receipt(a,'Choose a retrofit position.');
  if(order.action==='installRetrofitWeapon'&&position.itemId)return receipt(a,'Return or atomically swap the installed weapon before fitting another.');
  const swapping=order.action==='swapRetrofitWeapon';
  if(!swapping&&order.action!=='installRetrofitWeapon')return false;
  const item=a.items?.find(candidate=>candidate.id===order.itemId&&candidate.template==='hardware'&&candidate.category==='weapon');
  if(!item)return receipt(a,'That weapon is not in this ship’s stored inventory.');
  if(isProtectedProperty(item)||item.bound||item.sealed||item.missionBound||a.tradeEscrow?.item?.id===item.id)
    return receipt(a,'Protected or reserved equipment cannot be fitted here.');
  const mountId=position.mountId,first=mountId===old.mountId;
  const displacedId=swapping?position.itemId:null;
  const displaced=a.items?.find(candidate=>candidate.id===displacedId);
  if(swapping&&(!displaced||!Object.values(a.hardwareMounts??{}).some(binding=>binding.mount===mountId&&binding.itemId===displacedId)))
    return receipt(a,'The currently fitted retrofit weapon could not be recovered safely.');
  if(hardwareInstalled(a,item.id))return receipt(a,'That exact weapon instance is already mounted on a ship.');
  if(!canReceiveHardware(pilot,item))return receipt(a,'The required permit is not available at this outfitter.');
  const current=resolvePilotLoadout(pilot),mount=current?.hull.mounts.find(m=>m.id===mountId);
  const next=mount&&replacementFit(current,item.outfitId,mountId);
  if(!next)return receipt(a,'That weapon does not fit this retrofit position.');
  if(next.massKg>next.hull.outfitMassKg)return receipt(a,'The installed weapon would exceed fitting mass.');
  const plannedAccount={...a,hardwareMounts:{...(a.hardwareMounts??{})}};
  if(swapping)delete plannedAccount.hardwareMounts[mountId];
  plannedAccount.hardwareMounts[mountId]={itemId:item.id,mount:mountId};
  const plannedStorage=storageStatus(pilot,{account:plannedAccount,fit:next});
  if(plannedStorage.usedKg>plannedStorage.capacityKg+1e-6)
    return receipt(a,'The displaced weapon would exceed this ship’s stored equipment capacity.');
  const nextRecord={...old,fitId:next.id,revision:revision+1,...(first&&{itemId:item.id})};
  const before=structuredClone(pilot);
  setFit(pilot,next);
  if(swapping){
    const existing=a.hardwareMounts[mountId];
    a.hardwareMounts[mountId]={...existing,itemId:item.id};
  }else if(!bindHardware(pilot,current,next,item)){
    for(const key of Object.keys(pilot))if(!Object.hasOwn(before,key))delete pilot[key];
    Object.assign(pilot,before);
    return receipt(pilot.account,'The weapon could not be bound to the retrofit mount.');
  }
  pilot.account.activeRetrofit=nextRecord;
  a.activeRetrofit={...nextRecord,shipId:a.activeShipId};
  return receipt(a,item.name+' installed on the retrofit mount.');
}
