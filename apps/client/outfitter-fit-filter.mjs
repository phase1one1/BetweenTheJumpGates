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

export function lockerItems(account,options){
  return (account.items??[]).filter(item=>options?.[item.id]?.source==='ship'&&!fittedPlace(account,item.id));
}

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
  const preview=replacementPreview(fit,outfitId,true,isWeaponMount(mount)||mount.socket==='reactor'?slotId:undefined);
  // Owner report 2026-11-28: an upgraded Meridian (195 kg free) saw "No dealer stock fits" on its retrofit mount because every
  // weapon (lightest 300 kg) was over the mass budget. A slot lists what fits the MOUNT; an item over the mass budget still shows,
  // and its card says why it cannot be installed (the preview's limits), instead of vanishing.
  const placed=preview.fit??preview.projected;
  return placed?.fit?.some(entry=>entry.mount===slotId&&entry.outfit===outfitId)===true;
}

// What choosing a ship slot does to the Outfitter view. Choosing the selected slot again clears the filter. A slot
// supersedes a category chosen earlier (a leftover category used to leave the Dealer empty with no way to tell why),
// the Fitted inspector remains available even when a magazine takes the pilot straight to the Dealer.
export function slotChoiceView(selection,slotId,plan,fit){
  const mountFilter=slotId&&slotId===selection.mountFilter?undefined:slotId;
  if(!mountFilter)return {mountFilter,category:'all',source:selection.source==='fitted'?'ship':selection.source};
  if(slotAmmo(fit,slotId))return {mountFilter,category:'ammunition',source:'dealer'};
  return {mountFilter,category:'all',source:plan&&plan.kind!=='empty'?'fitted':'dealer'};
}
