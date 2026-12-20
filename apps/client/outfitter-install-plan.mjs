// One click, at most one prompt (owner 2026-12-05). Decides whether "Install…", a drag onto a slot or "Retrieve and fit"
// can go straight to the order, or needs the one dialog: a mount picker (more than one mount fits and none is
// chosen yet) or the reason the item cannot be fitted. The card has already shown the comparison, so a chosen mount or
// an unambiguous fit never opens a dialog.
import {getFittingOutfit,replacementPreview,selectableOutfitMounts} from '../../packages/sim/flight-content.mjs';

// {kind:'direct',mountId?} or {kind:'dialog',reason:'pick'|'refused'}
export function installPlan(fit,item,preferredMount) {
  if(!item?.outfitId)return {kind:'direct'}; // an auxiliary part has no mount to choose
  const outfit=getFittingOutfit(item.outfitId);
  const mounts=selectableOutfitMounts(fit,outfit);
  if(!mounts.length)return replacementPreview(fit,item.outfitId,true).fit?{kind:'direct'}:{kind:'dialog',reason:'refused'};
  let mountId=mounts.some(mount=>mount.id===preferredMount)?preferredMount:undefined;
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
