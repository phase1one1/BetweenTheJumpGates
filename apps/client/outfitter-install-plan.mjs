// One click, at most one prompt (owner 2026-12-05). Decides whether "Install…", a drag onto a slot or "Retrieve and fit"
// can go straight to the order, or needs the one dialog: a mount picker (more than one mount fits and none is
// chosen yet) or the reason the item cannot be fitted. The card has already shown the comparison, so a chosen mount or
// an unambiguous fit never opens a dialog.
import {getFittingOutfit,isWeaponMount,replacementPreview,selectableOutfitMounts} from '../../packages/sim/flight-content.mjs';

// The ship slot the pilot selected, when this outfit can go there. It is the only target then: a part that does not fit it is refused,
// never sent to another mount (owner 2026-12-24).
export const slotMount=(fit,outfitId,slotId)=>selectableOutfitMounts(fit,getFittingOutfit(outfitId)).find(mount=>mount.id===slotId)?.id;

// With no slot selected, every weapon card compares with one and the same mount: the one the pilot picked on a card, else the
// first empty weapon mount, else the first one.
export function compareMount(fit,picked){
  const mounts=fit.hull.mounts.filter(isWeaponMount);
  return (mounts.find(mount=>mount.id===picked)??mounts.find(mount=>!fit.installed.some(entry=>entry.mountId===mount.id))??mounts[0])?.id;
}

// {kind:'direct',mountId?} or {kind:'dialog',reason:'pick'|'refused'}
export function installPlan(fit,item,preferredMount) {
  if(!item?.outfitId)return {kind:'direct'}; // an auxiliary part has no mount to choose
  const outfit=getFittingOutfit(item.outfitId);
  const mounts=selectableOutfitMounts(fit,outfit);
  if(!mounts.length)return replacementPreview(fit,item.outfitId,true).fit?{kind:'direct'}:{kind:'dialog',reason:'refused'};
  let mountId=slotMount(fit,item.outfitId,preferredMount);
  if(!mountId){
    const fitting=mounts.filter(mount=>replacementPreview(fit,item.outfitId,true,mount.id).fit);
    // A unique valid mount is unambiguous. Weapons also prefer the only empty hardpoint.
    const empty=fitting.filter(mount=>!fit.installed.some(entry=>entry.mountId===mount.id));
    const only=fitting.length===1?fitting[0]:outfit.weapon&&empty.length===1?empty[0]:undefined;
    if(!only)return {kind:'dialog',reason:fitting.length?'pick':'refused'};
    mountId=only.id;
  }
  return replacementPreview(fit,item.outfitId,true,mountId).fit?{kind:'direct',mountId}:{kind:'dialog',reason:'refused',mountId};
}
