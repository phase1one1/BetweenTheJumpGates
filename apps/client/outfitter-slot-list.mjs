// The one list a ship slot opens: what is fitted, then everything that fits it from the ship locker, Bonded Storage and the dealer.
// Rows, groups, order and selection only. No page code: outfitter-slot-panel.js draws it.
import {isWeaponMount} from '../../packages/sim/flight-content.mjs';
import {auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';
import {cardModel} from './outfit-card-model.mjs';
import {mountLabel} from './mount-labels.mjs';
import {overMassKg,slotPreview} from './outfitter-fit-filter.mjs';
import {internalLabel} from './ship-view-layout.mjs';

const numeric=value=>new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(value);

/** "Chin mount", "Shield", "Auxiliary interface": the slot's name as the list's heading says it, the same word as on the ship picture. */
export function slotTitle(fit,slotId){
  if(slotId==='auxiliary')return 'Auxiliary interface';
  const mount=fit.hull.mounts.find(entry=>entry.id===slotId);
  if(mount&&isWeaponMount(mount))return mountLabel(mount)+' mount';
  return slotId===auxiliaryReactorSlot?mountLabel(mount??slotId)+' bay':internalLabel(slotId);
}

// One row. Its figure is the big number of the outfit's own card, taken from the same card model, so the two never disagree.
// `extra`: {fitted, price, own, locked, fittedAux, testMode}
export function slotRow(item,{fit,pilot,slotId,fitted=false,price='',priceCr=0,own=false,locked,fittedAux,testMode=false}){
  const model=cardModel(item,{fit,pilot,mountId:slotId==='auxiliary'?undefined:slotId,installed:fitted,fittedAux,testMode});
  const pick=rows=>rows?.find(row=>row.key==='dps')??rows?.[0],first=pick(model.stats),trained=pick(model.skillStats)??first;
  const figure=first&&{key:first.key,label:first.label,num:first.num,skillNum:trained.num,value:first.value,skillValue:trained.value,change:first.delta,skillChange:trained.delta};
  const outfitId=item.outfitId||item.id,overKg=fitted||slotId==='auxiliary'?undefined:overMassKg(slotPreview(fit,outfitId,slotId));
  const range=model.weapon&&model.stats.find(row=>row.key==='range')?.text;
  const heavy=overKg&&'Too heavy: free '+overKg+' kg first';
  return {name:model.name,rarity:model.grade,weapon:model.weapon,figure,heavy,locked:!!locked,
    detail:locked||heavy||[range||first?.label,model.massText].filter(Boolean).join(' · '),
    warn:!!(locked||heavy),dim:!!(locked||heavy),price:locked?'Locked':price,priceCr,own,fitted};
}

export const slotSorts=weapon=>[...(weapon?[['dps','Damage per second']]:[]),['price','Price'],['name','Name']];
/** Rows in the pilot's chosen order. Weapons start with the most damage per second, other parts with the cheapest. Locked rows stay last. */
export function sortRows(rows,sort,trained=false){
  const dps=row=>row.figure?.key==='dps'?(trained?row.figure.skillValue:row.figure.value):-1;
  const by=sort??(rows.some(row=>row.weapon)?'dps':'price');
  return [...rows].sort((a,b)=>a.locked-b.locked||(by==='dps'?dps(b)-dps(a):by==='price'?a.priceCr-b.priceCr:0)||a.name.localeCompare(b.name));
}

// `rows`: {fitted,locker,bonded,dealer}, each a list of slot rows with an id. `sameInLocker`: the locker's only match is a copy of the fitted part.
export function slotGroups({fitted=[],locker=[],bonded=[],dealer=[]},{credits=0,sort,trained,sameInLocker}={}){
  const order=rows=>sortRows(rows,sort,trained),groups=[];
  if(fitted.length)groups.push({id:'fitted',title:'Fitted now',items:fitted});
  const none=!locker.length&&!bonded.length&&!dealer.length;
  if(none)return [...groups,{id:'none',title:'',items:[],empty:fitted.length?'Nothing else here fits this slot.':'Nothing here fits this slot.',guide:true}];
  groups.push({id:'locker',title:'In your ship locker'+(locker.length?' · '+locker.length:''),note:locker.length?'fit for free':'',items:order(locker),
    empty:sameInLocker?'Only another '+sameInLocker+' in your locker':'Nothing in your locker fits'});
  if(bonded.length)groups.push({id:'bonded',title:'In Bonded Storage · '+bonded.length,note:'fit for free',items:order(bonded)});
  groups.push({id:'dealer',title:'At the dealer'+(dealer.length?' · '+dealer.length:''),note:numeric(credits)+' cr available',items:order(dealer),empty:'Nothing at this dealer fits'});
  return groups;
}

// Which row is selected after a redraw. `view` is {slot,fittedKey,selectedId,index,scrollTop}, kept between redraws.
// A new slot or a new fitted part starts at the top with that part selected. Otherwise the selection stays, or moves to the row that took its place.
export function slotSelection(groups,view,slot,fittedKey){
  const ids=groups.flatMap(group=>group.items.map(row=>row.id)),first=id=>groups.find(group=>group.id===id)?.items[0]?.id;
  const start=first('fitted')??first('locker')??first('dealer')??first('bonded');
  const opened=view.slot!==slot,swapped=!opened&&view.fittedKey!==fittedKey&&!!first('fitted');
  if(opened||swapped||view.selectedId===undefined)return {slot,fittedKey,selectedId:start,index:ids.indexOf(start),scrollTop:0,fresh:true};
  const kept=ids.includes(view.selectedId)?view.selectedId:ids[Math.min(view.index??0,ids.length-1)];
  return {slot,fittedKey,selectedId:kept,index:ids.indexOf(kept),scrollTop:view.scrollTop??0,fresh:false};
}
