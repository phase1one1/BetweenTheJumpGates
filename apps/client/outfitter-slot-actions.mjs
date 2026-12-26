// Pure rules the Outfitter ship view uses for slot actions: why an item does or
// does not fit a slot, what unfitting a slot would do, and whether a weapon has
// any free mount. The server remains authoritative; these only explain.
import {describePilotFit,getFittingOutfit,isWeaponMount,replacementPreview,selectableOutfitMounts,weapons} from '../../packages/sim/flight-content.mjs';
import {canStore,itemMass,storageChangeAllowed,storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {compatibleWithOutfitterSlot,overMassKg,slotPreview} from './outfitter-fit-filter.mjs';
import {storageItemReason} from '../../packages/sim/property-protection.mjs';
import {mountMagazine} from '../../packages/sim/mount-controls.mjs';
import {mountLabel as slotName} from './mount-labels.mjs';
import {hardwareInstalled,fittedPlace} from '../../packages/sim/hardware-inventory.mjs';
import {isCoreSlot,factoryPartId} from '../../packages/sim/factory-parts.mjs';
import {coreSlotRefusal,tryBuyOutfit} from '../../packages/sim/ship-shop.mjs';
import {auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';

const numeric=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);
const mountLabel=id=>id.replaceAll('-',' ');

// Weapons only: is there a weapon mount that is empty and can take it? Every weapon mount takes every weapon.
// Returns undefined when one exists (or the outfit is not a weapon), otherwise the reason.
export function noFreeMountReason(fit,outfitId) {
  const outfit=getFittingOutfit(outfitId);
  if(!outfit?.weapon)return;
  const group='weapon';
  const mounts=fit.hull.mounts.filter(isWeaponMount);
  const free=mounts.filter(mount=>!fit.installed.some(item=>item.mountId===mount.id) && replacementPreview(fit,outfitId,false,mount.id).fit);
  if(free.length)return;
  const holders=mounts.map(mount=>{
    const held=fit.installed.find(item=>item.mountId===mount.id);
    return held?mountLabel(mount.id)+' holds '+held.name:mountLabel(mount.id)+' cannot take it';
  });
  return 'No free '+group+' mount'+(holders.length?' ('+holders.join('; ')+')':'')+'. Unfit one or add a hardpoint retrofit.';
}

// Would the server take this Dealer order? Credits and warrants stay with the button; everything about the ship and
// locker is the server's own answer. A consignment or standing honor goes to the locker and follows its rule (canStore).
export function dealerPurchase(pilot,item,{mountId,install,lot}={}){
  if(!lot)return tryBuyOutfit(pilot,{outfitId:item.id,mountId,install});
  const stored={template:'hardware',outfitId:lot.outfitId,massKg:item.massKg};
  if(canStore(pilot,stored))return {ok:true};
  const locker=storageStatus(pilot);
  return {ok:false,code:'locker',kg:locker.usedKg+itemMass(stored)-locker.capacityKg};
}
// The short button label and the one reason under it for a purchase the ship or locker refuses. Only ways this screen has are named.
export function purchaseBlock(pilot,refusal){
  if(refusal.code==='cargo')return {label:'Cargo would not fit',reason:'Cargo aboard ('+refusal.need+' units) would not fit the converted hold ('+refusal.capacity+' units). Sell or unload cargo first.'};
  if(refusal.code!=='locker')return;
  const {kg,part,mountId}=refusal;
  const slot=mountId&&slotName({id:mountId,retrofit:/^retrofit/.test(mountId)})+(isCoreSlot(mountId)||mountId===auxiliaryReactorSlot?' bay':' mount');
  const ways=[];
  if(storageStatus(pilot).usedKg+1e-6>=kg||!part)ways.push('use Sell or Store on something in the Ship locker tab');
  if(part&&!isCoreSlot(mountId))ways.push('select the '+slot+' on the ship and use Unfit and sell or Unfit and store');
  if(!ways.length)ways.push('use Sell or Store on items in the Ship locker tab');
  return {label:'Ship locker full',reason:'Free '+numeric(kg)+' kg in the ship locker: '+
    (part?'the '+part+' in the '+slot+' moves there.':'this goes there.')+' To make room, '+ways.join(', or ')+'.'};
}

// Dealer stock that can be bought straight into the auxiliary interface: the same rule the ship locker uses for its Install.
export const dealerAuxiliaryInstall=(fit,pilot,item)=>item.category==='auxiliary'&&compatibleWithOutfitterSlot(fit,pilot,item,'auxiliary');

// Can this stored item go into this slot, and if not, why not?
export function slotFitCheck(fit,pilot,item,slotId) {
  if(compatibleWithOutfitterSlot(fit,pilot,item,slotId)){
    if(slotId===auxiliaryReactorSlot){
      const preview=replacementPreview(fit,item.outfitId||item.id,true,slotId);
      if(!preview.fit)return {ok:false,reason:preview.limits.join(' ')||'This bay already holds equivalent equipment.'};
    }
    const overKg=slotId!=='auxiliary'&&overMassKg(slotPreview(fit,item.outfitId||item.id,slotId));
    if(overKg)return {ok:false,reason:'Too heavy: free '+overKg+' kg of fitted mass first.'};
    const displaced=factoryDisplacement(pilot,fit,slotId,item);
    return displaced&&!displaced.enabled?{ok:false,reason:displaced.reason}:{ok:true};
  }
  if(hardwareInstalled(pilot.account,item.id)||item.id===pilot.account?.installedItemId)return {ok:false,reason:'This item is already fitted.'};
  if(slotId==='auxiliary')return {ok:false,reason:'Only stored auxiliary components fit the auxiliary interface.'};
  const mount=fit.hull.mounts.find(entry=>entry.id===slotId);
  if(!mount)return {ok:false,reason:'This slot is not on the active ship.'};
  if(item.category==='ammunition')return {ok:false,reason:'Ammunition is loaded from the Dealer, not fitted to a slot.'};
  const outfitId=item.outfitId||item.id,outfit=getFittingOutfit(outfitId);
  if(!outfit)return {ok:false,reason:'This item cannot be fitted to a ship slot.'};
  const weaponMount=isWeaponMount(mount),slotName=weaponMount?'weapon mount':mount.socket+' bay';
  if(outfit.weapon&&!weaponMount)return {ok:false,reason:'A weapon needs a weapon mount; this is the '+slotName+'.'};
  if(!outfit.weapon&&weaponMount)return {ok:false,reason:'Only weapons fit a weapon mount.'};
  if(!outfit.weapon&&outfit.socket!==mount.socket)return {ok:false,reason:'Needs a '+outfit.socket+' mount; this slot is a '+mount.socket+' mount.'};
  const preview=replacementPreview(fit,outfitId,true,weaponMount||mount.socket==='reactor'?slotId:undefined);
  if(preview.limits?.length)return {ok:false,reason:preview.limits.join(' ')};
  return {ok:false,reason:'This item does not fit the '+slotName+'.'};
}

// Rounds in the magazine that go with the weapon when it is unfitted, sold or replaced. Only a replacement that fires the same type keeps them.
export function roundsLost(pilot,fit,slotId,replacementId){
  const gun=Object.values(fit.weaponGroups).flat().find(entry=>entry.mountId===slotId);
  if(!gun?.ammo||replacementId&&weapons[getFittingOutfit(replacementId)?.weapon]?.ammo===gun.ammo)return '';
  const loaded=mountMagazine(pilot,fit,gun);
  return loaded?(replacementId?'Replacing the '+(fit.installed.find(entry=>entry.mountId===slotId)?.name??gun.name):'Unfitting')+' loses the '+(loaded===1?'round':numeric(loaded)+' rounds')+' loaded.':'';
}

// Where the part in this slot goes when another takes its place: {text,kept}, or nothing for an empty slot. An owned part, the hull's own
// core part and any weapon become a locker item; the yard discards other equipment the ship came with.
export function oldPartNote(pilot,fit,slotId){
  const held=fit.installed.find(entry=>entry.mountId===slotId),part=held&&getFittingOutfit(held.id);
  if(!part)return;
  const kept=!!(pilot.account?.hardwareMounts?.[slotId]||part.factory||part.weapon);
  return {kept,text:kept?'The '+held.name+' moves to your ship locker.':'The '+held.name+' came with the ship and is not kept.'};
}

// What happens if the player unfits this slot into the ship locker?
// Returns {kind:'empty'|'stock'|'item', itemId?, name?, enabled, reason?}
export function unfitPlan(pilot,fit,slotId) {
  const account=pilot.account??{};
  if(slotId==='auxiliary'){
    const item=account.items?.find(entry=>entry.id===account.installedItemId);
    return item?lockerPlan(pilot,item):{kind:'empty',enabled:false,reason:'Nothing is fitted in the auxiliary interface.'};
  }
  const mount=fit.hull.mounts.find(entry=>entry.id===slotId);
  if(!mount)return {kind:'empty',enabled:false,reason:'This slot is not on the active ship.'};
  const installed=fit.installed.find(entry=>entry.mountId===slotId);
  if(!installed)return {kind:'empty',enabled:false,reason:isWeaponMount(mount)?'Empty hardpoint. Fit a weapon from the locker or the Dealer.':'Nothing is fitted here.'};
  // The drive, reactor and thrusters are never left empty: replace them instead (the old part goes to the locker).
  const binding=account.hardwareMounts?.[slotId];
  const item=binding&&account.items?.find(entry=>entry.id===binding.itemId);
  if(isCoreSlot(slotId))return {kind:'core',name:installed.name,mountId:slotId,...(item&&{itemId:item.id}),enabled:false,reason:coreSlotRefusal(installed.name,slotId)};
  if(!item){
    // The hull's own weapon: unfitting moves it into the ship locker as an ordinary item and leaves the hardpoint empty.
    const factory=factoryDisplacement(pilot,fit,slotId);
    if(factory)return {kind:'factory',name:installed.name,mountId:slotId,massKg:factory.massKg,enabled:factory.enabled,...(!factory.enabled&&{reason:factory.reason})};
    return {kind:'stock',name:installed.name,enabled:false,reason:'This is factory-fitted equipment, not a stored item. Replace it by installing another.'};
  }
  return lockerPlan(pilot,item);
}

// Fitting a weapon over (or unfitting) the hull's own weapon moves that weapon into the ship locker.
// With an item that is leaving the locker to take the slot, its mass is freed first. Undefined when the slot holds no factory weapon.
export function factoryDisplacement(pilot,fit,slotId,leaving){
  const account=pilot.account??{},held=fit.installed.find(entry=>entry.mountId===slotId),mount=fit.hull.mounts.find(entry=>entry.id===slotId);
  const outfit=held&&getFittingOutfit(held.id);
  if(!outfit?.weapon||!isWeaponMount(mount)||account.hardwareMounts?.[slotId])return;
  const massKg=itemMass({template:'hardware',category:'weapon',outfitId:held.id}),locker=storageStatus(pilot);
  const free=locker.remainingKg+(leaving?itemMass(leaving):0);
  return {name:held.name,massKg,enabled:free+1e-6>=massKg,
    reason:'The ship locker is full: the factory '+held.name+' moves there and needs '+numeric(massKg)+' kg; only '+numeric(free)+' kg is free. Sell, store in Bonded Storage or jettison something first.'};
}
// Swap: replacing what sits in a core slot (it can never be left empty). One entry per replacement the pilot could choose:
// each owned hardware part of the slot's kind (ship locker or Bonded Storage) and, when none is owned, the hull's own factory part.
// `fit` is the active ship's loadout. The old part goes to the ship locker, so its mass must fit there once the replacement has left it
// (owned from the locker) or been added (factory part, custody); the fitting-mass check is the net one the fit preview already makes.
// Returns [{kind:'owned'|'factory',source:'ship'|'bonded'|'factory',item?,outfitId,name,preview,enabled,reason,lockerKg,oldMassKg}].
export function swapChoices(pilot,fit,slotId,bonded=[]){
  if(!isCoreSlot(slotId)||!fit)return [];
  const account=pilot.account??{},held=fit.installed.find(entry=>entry.mountId===slotId);
  if(!held)return [];
  const binding=account.hardwareMounts?.[slotId],oldItem=binding&&account.items?.find(entry=>entry.id===binding.itemId);
  const oldMassKg=itemMass(oldItem??{template:'hardware',outfitId:held.id}),locker=storageStatus(pilot);
  const choices=[];
  const consider=(item,source)=>{
    if(item.template!=='hardware'||fittedPlace(account,item.id)||item.id===oldItem?.id)return;
    if(getFittingOutfit(item.outfitId)?.socket!==slotId)return;
    const entry={kind:'owned',source,item,outfitId:item.outfitId,name:item.name,massKg:itemMass(item),oldMassKg,enabled:true,reason:''};
    // The replacement leaves the ship locker (if it was there) and the old part arrives: only the difference needs room.
    entry.lockerKg=oldMassKg-(source==='ship'?entry.massKg:0);
    if(item.permit&&account.patrons?.compact!==item.permit){entry.enabled=false;entry.reason='The compact for this equipment is required.';}
    else{
      const preview=replacementPreview(fit,item.outfitId,true);
      entry.preview=preview;
      if(!preview.fit){entry.enabled=false;entry.reason=preview.installed?'This part is already fitted.':(preview.limits?.join(' ')||'This part does not fit the ship.');}
    }
    entry.lockerFull=entry.lockerKg>locker.remainingKg+1e-6;
    choices.push(entry);
  };
  for(const item of account.items??[])consider(item,'ship');
  for(const item of bonded)consider(item,'bonded');
  const partId=factoryPartId(fit.hullId,slotId);
  if(oldItem&&held.id!==partId&&getFittingOutfit(partId)&&!choices.some(entry=>entry.outfitId===partId)){
    const preview=replacementPreview(fit,partId,true);
    choices.push({kind:'factory',source:'factory',outfitId:partId,name:getFittingOutfit(partId).name,massKg:0,oldMassKg,lockerKg:oldMassKg,lockerFull:oldMassKg>locker.remainingKg+1e-6,
      preview,enabled:!!preview.fit,reason:preview.fit?'':(preview.limits?.join(' ')||'The factory part cannot be fitted.')});
  }
  return choices;
}
export const swapLockerReason=(choice,lockerKg,name='the old part')=>'The ship locker is full: '+name+' needs '+numeric(choice.lockerKg)+' kg there and only '+numeric(lockerKg)+' kg is free. Use Swap and sell old, or sell or store something first.';
export function unfitItemPlan(pilot,item){
  const binding=Object.values(pilot.account?.hardwareMounts??{}).find(entry=>entry.itemId===item.id);
  if(binding&&isCoreSlot(binding.mount))return {kind:'core',itemId:item.id,name:item.name,mountId:binding.mount,enabled:false,reason:coreSlotRefusal(item.name,binding.mount)};
  return lockerPlan(pilot,item);
}
function lockerPlan(pilot,item) {
  const locker=storageStatus(pilot),mass=itemMass(item);
  const base={kind:'item',itemId:item.id,name:item.name,massKg:mass};
  // Removing a weapon never overloads the fit (the hardpoint stays empty), so only locker space can block it.
  if(locker.remainingKg+1e-6<mass)
    return {...base,enabled:false,reason:'The ship locker is full: this needs '+numeric(mass)+' kg and only '+numeric(locker.remainingKg)+' kg is free. Sell, store in Bonded Storage or jettison something first.'};
  return {...base,enabled:true};
}

// Why this item cannot be fitted, or ''. With a slot, only that slot counts. A part in Bonded Storage is not on the ship's own list,
// so whether it may leave storage is the server's answer (its install quote), not this one's.
export function fitReason(pilot,item,slotId,source='ship'){
  if(!['hardware','weapon','outfit'].includes(item.template)&&!['weapon','outfit'].includes(item.category))return 'This item cannot be fitted.';
  const stored=source==='ship'&&storageItemReason(pilot,item,'ship',false);if(stored)return stored;
  if(item.permit&&pilot.account.patrons?.compact!==item.permit)return 'The compact for this equipment is required.';
  if(!item.outfitId)return '';
  const current=describePilotFit(pilot),overKg=slotId&&overMassKg(slotPreview(current,item.outfitId,slotId));let compatible=false,capacity=false;
  if(overKg)return 'Too heavy for this ship as fitted: free '+overKg+' kg of fitted mass first.';
  const previews=slotId?[slotPreview(current,item.outfitId,slotId)]:[undefined,...selectableOutfitMounts(current,getFittingOutfit(item.outfitId)).map(m=>m.id)].map(mountId=>replacementPreview(current,item.outfitId,true,mountId));
  for(const preview of previews){
    if(!preview.fit)continue;compatible=true;
    const changed=preview.fit.fit?.find(entry=>entry.outfit===item.outfitId&&current.fit?.find(old=>old.mount===entry.mount)?.outfit!==entry.outfit);if(!changed)continue;
    const hardwareMounts={...(pilot.account.hardwareMounts??{}),[changed.mount]:{itemId:item.id,mount:changed.mount}};
    if(storageChangeAllowed(pilot,{...pilot.account,hardwareMounts},preview.fit))capacity=true;
  }
  return capacity?'':compatible?'The resulting salvage locker is full; free space for the replaced outfit first.':'No compatible mount fits this outfit on the active hull.';
}
