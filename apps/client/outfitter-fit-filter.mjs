import {getFittingOutfit,isWeaponMount,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {fittedPlace} from '../../packages/sim/hardware-inventory.mjs';
import {beaconAmmoId} from '../../packages/sim/hyperspace-beacons.mjs';

// The resolved mount carries the feed even when the installed item is a rolled or named variant.
export function slotAmmo(fit,slotId){
  if(!slotId)return;
  const gun=fit?.weaponGroups.secondary.find(entry=>entry.mountId===slotId);
  if(gun)return gun.ammo;
  const installed=fit?.installed.find(entry=>entry.mountId===slotId);
  if(installed&&getFittingOutfit(installed.id)?.navBeacons)return beaconAmmoId;
}

// Everything loose aboard. An item the last storage view does not know yet (a prize that just arrived) is listed at once.
export function lockerItems(account,options){
  return (account.items??[]).filter(item=>(options?.[item.id]?.source??'ship')==='ship'&&!fittedPlace(account,item.id));
}

// What fitting this outfit in this slot would give: the sim's own replacement preview, aimed at the slot.
export function slotPreview(fit,outfitId,slotId){
  const mount=fit.hull.mounts.find(entry=>entry.id===slotId);
  return replacementPreview(fit,outfitId,true,mount&&(isWeaponMount(mount)||mount.socket==='reactor')?slotId:undefined);
}
// "15" when the fitting mass is all that stands in the way: the kg to free first.
export const overMassKg=preview=>preview.fit||preview.installed?undefined:
  preview.limits?.map(reason=>/^Mass exceeds capacity by ([\d,.]*\d) kg/.exec(reason)?.[1]).find(Boolean);

export function compatibleWithOutfitterSlot(fit,pilot,item,slotId){
  if(fittedPlace(pilot?.account,item.id))return false;
  // Loose personal components (loot) carry no outfit id and no mount socket. Dealer catalog outfits have no outfit id either
  // but always declare a socket (gun, launcher, ...), so they never belong to the auxiliary interface (owner report 2026-11-27).
  if(slotId==='auxiliary')return item.category==='auxiliary'||!item.outfitId&&!item.socket&&['weapon','outfit'].includes(item.category);
  const mount=fit.hull.mounts.find(entry=>entry.id===slotId);
  if(!mount)return false;
  if(item.category==='ammunition'){
    return slotAmmo(fit,slotId)===item.id;
  }
  const outfitId=item.outfitId||item.id;
  if(!outfitId)return false;
  // Every weapon mount takes every weapon; the Dealer lists whatever the fitting mass allows.
  const preview=slotPreview(fit,outfitId,slotId);
  // Owner report 2026-11-28: an upgraded Meridian (195 kg free) saw "No dealer stock fits" on its retrofit mount because every
  // weapon (lightest 300 kg) was over the mass budget. A slot lists what fits the MOUNT; an item over the mass budget still shows,
  // and its card says why it cannot be installed (the preview's limits), instead of vanishing.
  const placed=preview.fit??preview.projected;
  return placed?.fit?.some(entry=>entry.mount===slotId&&entry.outfit===outfitId)===true;
}

// What choosing a ship slot does to the Outfitter view. A slot supersedes a category chosen earlier (a leftover category used
// to leave the Dealer empty with no way to tell why). Only "All equipment" (no slot) leaves the slot's list.
export const slotChoiceView=slotId=>({mountFilter:slotId,category:'all'});
