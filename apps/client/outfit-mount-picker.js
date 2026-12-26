import {getFittingOutfit,replacementPreview,selectableOutfitMounts} from '../../packages/sim/flight-content.mjs';
import {mountLabel} from './mount-labels.mjs';
import {compareMount} from './outfitter-install-plan.mjs';

// Readable mount names come from the one label table (no raw ids such as "retrofit port").
export const mountName=id=>mountLabel({id,retrofit:/^retrofit/.test(id)});

// The picker on a card while no ship slot is selected. Every weapon card uses the same mount, so two cards side by side compare
// with the same fitted weapon. `selection` keeps the choice, `parts` is the inspector the card is drawn in.
export function cardMount(parent,fit,outfitId,selection,parts){
  const redraw=()=>{parts.redraw();parts.body.querySelector('.oc-slot select')?.focus({preventScroll:true});};
  const weapon=!!getFittingOutfit(outfitId)?.weapon,key=weapon?'compareMount':'compareBay';
  return chooseOutfitMount(parent,fit,outfitId,weapon?compareMount(fit,selection.compareMount):selection.compareBay,id=>{selection[key]=id;redraw();});
}

export function chooseOutfitMount(parent,fit,outfitId,preferred,onChange){
  const item=getFittingOutfit(outfitId);
  const mounts=selectableOutfitMounts(fit,item);
  if(mounts.length<2)return mounts[0]?.id;
  const options=mounts.map(mount=>{
    const installed=fit.installed.find(i=>i.mountId===mount.id);
    const preview=replacementPreview(fit,outfitId,true,mount.id);
    const tooHeavy=!preview.fit&&preview.limits?.some(reason=>/^Mass exceeds capacity/.test(reason));
    return {mount,installed,fits:Boolean(preview.fit),tooHeavy};
  });
  const selected=options.find(o=>o.mount.id===preferred) ??
    (item.weapon?options.find(o=>o.fits && !o.installed):undefined) ?? options.find(o=>o.fits) ?? options[0];
  const label=document.createElement('label');
  label.textContent=item.weapon?'Weapon mount':'Reactor bay';
  const menu=document.createElement('select');
  for(const {mount,installed,fits,tooHeavy} of options){
    const suffix=!fits && installed?.id!==outfitId?(tooHeavy?' · too heavy':' · unavailable'):'';
    menu.add(new Option(mountName(mount.id)+' · '+(installed?.name ?? 'Empty')+suffix,mount.id));
  }
  menu.value=selected.mount.id;
  menu.onchange=()=>{onChange(menu.value);parent.querySelector('select')?.focus({preventScroll:true});};
  label.append(menu);parent.append(label);
  return selected.mount.id;
}
