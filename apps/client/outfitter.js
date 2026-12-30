import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {describeCatalogItem} from '../../packages/sim/catalog-presentation.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {sponsorFor} from '../../packages/sim/faction-benefits.mjs';
import {dealerSummary,lockedOutfits,dealerHonorStatus,factionHonors} from '../../packages/sim/faction-dealer.mjs';
import {dealerShelf,dealerStanding,honorStanding} from './dealer-display.mjs';
import {ammunition,describePilotFit,getFittingOutfit,isWeaponMount,outfitStock,replacementPreview,retrofitOffers,retrofitOptions,retrofitRecordPositions,weaponCatalog} from '../../packages/sim/flight-content.mjs';
import {dealerOutfits} from '../../packages/sim/ship-shop.mjs';
import {ammoUnitPrice} from '../../packages/sim/port-services.mjs';
import {beaconAmmoId} from '../../packages/sim/hyperspace-beacons.mjs';
import {cardMount} from './outfit-mount-picker.js';
import {slotMount} from './outfitter-install-plan.mjs';
import {installedItem} from '../../packages/sim/loot-items.mjs';
import {ammunitionRow} from './outfitter-magazine.js';
import {reloadButton,serviceRow} from './outfitter-service-row.js';
import {createSlotPanel} from './outfitter-slot-panel.js';
import {slotRow} from './outfitter-slot-list.mjs';
import {fittedPlace} from '../../packages/sim/hardware-inventory.mjs';
import {stateKey} from './state-key.js';
import {equipmentArt} from './equipment-art.js';
import {equipmentBrowser} from './equipment-browser.js';
import {storageItemReason} from '../../packages/sim/property-protection.mjs';
import {compatibleWithOutfitterSlot,overMassKg,slotAmmo,slotChoiceView} from './outfitter-fit-filter.mjs';
import {retrofitCapacity,retrofitPrice} from './retrofit-presentation.mjs';
import {retrofitPositionLabel} from './mount-labels.mjs';
import {shipView} from './outfitter-ship-view.js';
import {unfitItemPlan,dealerAuxiliaryInstall,dealerPurchase,noFreeMountReason,oldPartNote,purchaseBlock,roundsLost} from './outfitter-slot-actions.mjs';
import {cardModel,tileModel} from './outfit-card-model.mjs';
import {renderOutfitCard} from './outfit-card.js';
import {serviceFitsPanel} from './service-fits-panel.js';
import './equipment-browser.css';
import './outfitter-workspace.css';

const groups={
  ammunition:'Ammunition',primary:'Primary weapon',secondary:'Secondary weapon',shield:'Shield generator',
  thrusters:'Maneuvering thrusters',reactor:'Reactor',drive:'Drive',plating:'Armor plating',scanner:'Nav scanner',marines:'Boarding marines',hold:'Mass expansion',ammunition:'Ammunition',
  auxiliary:'Auxiliary component','mage-utility':'Mage service tool',adapter:'Bridge interface',
};
const outfitNumbers=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const numeric=value=>outfitNumbers.format(value);

function line(parent,tag,value) {
  const element=document.createElement(tag);
  if(value!==undefined)element.textContent=value;
  parent.append(element);
  return element;
}

function confirmFactionHonor(lot,trigger,send){
  const dialog=line(document.body,'dialog');
  dialog.className='bonded-confirm';
  dialog.setAttribute('aria-labelledby','standing-honor-confirm-title');
  const heading=line(dialog,'h3',lot.honor);
  heading.id='standing-honor-confirm-title';
  line(dialog,'p','Claim '+lot.label+' for your ship locker. This uses your one lifetime choice with '+lot.factionName+'. There is no charge.');
  const controls=line(dialog,'div');
  const cancel=line(controls,'button','Cancel'),confirm=line(controls,'button','Confirm claim');
  cancel.type=confirm.type='button';
  cancel.dataset.action='cancel';confirm.dataset.action='confirm';
  cancel.onclick=()=>dialog.close();
  confirm.onclick=()=>{
    dialog.close();
    send({action:'claimFactionHonor',itemId:lot.id});
  };
  dialog.onclose=()=>{dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});};
  dialog.showModal();
  cancel.focus();
}

export function outfitCategory(item) {
  if(!item)return 'outfit';
  return item.weapon ? item.group || 'primary' : item.category || (item.shield?'shield':'outfit');
}

// The next retrofit position for the ship view's "+" slot, and the words on its button in the service row.
function retrofitSummary(fit,currentPort,pilot) {
  const offers=retrofitOffers(fit.hullId);
  if(!offers.length)return;
  const bought=retrofitRecordPositions(pilot.account.activeRetrofit,pilot.account).length,next=offers[bought];
  const testMode=Boolean(currentPort.services.hangar?.testMode);
  if(!next)return {option:undefined,label:'Weapon mounts',caption:'All added · Manage',title:'All retrofit positions are installed. Manage them here.'};
  const price=numeric(retrofitPrice(next,testMode))+' cr',name=offers.length>1?`Retrofit position ${bought+1} of ${offers.length}`:'Hardpoint retrofit';
  return {option:next,label:'+ Weapon mount',caption:price+(bought?' · Manage':''),title:`${name} · ${price} · +${next.massKg} kg. ${bought?'View the offer or manage the ones you have.':'View the offer.'}`};
}

function outfitterRetrofit(parent,fit,currentPort,pilot,send,warrantControl) {
  const offers=retrofitOffers(fit.hullId);
  if(!offers.length)return;
  const account=pilot.account,record=account.activeRetrofit;
  const testMode=Boolean(currentPort.services.hangar?.testMode);
  const shipOrderContext={expectedShipId:account.activeShipId,expectedShipGeneration:account.activeShipGeneration};
  const panel=line(parent,'section');panel.className='outfitter-retrofit';
  panel.id='outfitter-retrofit-offer';
  line(panel,'h4','Paid hardpoint retrofit');
  line(panel,'p','Each position is bought separately, sits at one fixed place on the hull and takes any weapon. The frame adds mass and does not include a weapon or ammunition.').className='outfitter-mount-help';
  const revision=record?.revision ?? 0;
  const positions=retrofitRecordPositions(record,account);
  const candidates=(account.items??[]).filter(item=>{
    if(item.template!=='hardware'||item.category!=='weapon'||!item.outfitId||storageItemReason(pilot,item,'ship',false)||item.permit&&account.patrons?.compact!==item.permit)return false;
    return Boolean(getFittingOutfit(item.outfitId)?.weapon); // every weapon mount takes every weapon
  });
  positions.forEach((position,index)=>{
    const option=retrofitOptions(fit.hullId).find(entry=>entry.id===position.optionId&&entry.mountId===position.mountId);
    const section=line(panel,'div');section.className='outfitter-retrofit-position';section.dataset.position=String(index+1);
    if(!option){line(section,'p','This ship has a retrofit record that this outfitter cannot inspect.');return;}
    const installedId=position.itemId;
    line(section,'strong',`${retrofitPositionLabel(index+1,offers.length)} · Weapon mount · ${option.massKg} kg`);
    line(section,'p',installedId ? 'Weapon fitted · '+(account.items?.find(item=>item.id===installedId)?.name ?? 'owned weapon') : 'Frame installed · Empty');
    if(installedId){
      const item=account.items?.find(entry=>entry.id===installedId);
      const remove=line(section,'button','Remove weapon to ship locker');remove.type='button';remove.dataset.action='remove-retrofit-weapon';
      const plan=item&&unfitItemPlan(pilot,item);
      remove.disabled=!plan?.enabled;
      if(plan?.reason){remove.title=plan.reason;line(section,'small',plan.reason);}
      if(plan?.enabled)warrantControl(remove);
      remove.onclick=()=>item&&send({action:'storeItem',itemId:item.id,...shipOrderContext});
    }
    if(index===positions.length-1){ // positions come off from the last bought backwards
      const removeFrame=line(section,'button','Remove empty retrofit position');removeFrame.type='button';removeFrame.dataset.action='remove-retrofit-frame';
      removeFrame.disabled=!!installedId;
      if(installedId){removeFrame.title='Remove the fitted weapon to the ship locker first.';line(section,'small','Remove the mounted weapon to the ship locker before removing this empty position.');}
      warrantControl(removeFrame);
      removeFrame.onclick=()=>send({action:'removeRetrofit',...shipOrderContext,expectedRevision:revision});
    }
    if(!installedId){
      if(!candidates.length){line(section,'p','No compatible, unmounted weapons are available in the ship locker.');return;}
      const label=line(section,'label','Owned compatible weapon');const select=line(label,'select');select.setAttribute('aria-label','Owned compatible weapon for retrofit position '+(index+1));
      for(const item of candidates)select.add(new Option(item.name+' · '+rarityLabel(item.rarity??'Regular')+' · '+numeric(item.massKg??getFittingOutfit(item.outfitId).massKg)+' kg',item.id));
      const install=line(section,'button','Fit selected weapon');install.type='button';install.dataset.action='fit-retrofit-weapon';
      const previewText=line(section,'p','Choose a weapon to preview fitted mass.');previewText.setAttribute('aria-live','polite');
      install.disabled=true;select.onchange=()=>{
        const item=candidates.find(entry=>entry.id===select.value);
        if(!item){install.disabled=true;previewText.textContent='Choose a weapon to preview fitted mass.';return;}
        const preview=replacementPreview(fit,item.outfitId,true,position.mountId);
        install.disabled=!preview.fit;
        previewText.textContent=preview.fit
          ? `Fitted mass with this weapon · ${numeric(preview.fit.massKg)} / ${numeric(fit.hull.outfitMassKg)} kg.`
          : (preview.limits?.join(' ')||'This weapon cannot be fitted to this retrofit position.');
      };
      install.onclick=()=>select.value&&send({action:'installRetrofitWeapon',itemId:select.value,mountId:position.mountId,...shipOrderContext,expectedRevision:revision});
      select.value='';
    }
  });
  const selected=offers[positions.length];
  if(!selected)return;
  const buy=line(panel,'div');buy.className='outfitter-retrofit-buy';
  line(buy,'strong',`${retrofitPositionLabel(positions.length+1,offers.length)} · Weapon mount · ${selected.massKg} kg`);
  const quote=line(buy,'div');quote.className='outfitter-retrofit-quote';
  const install=line(buy,'button');install.type='button';install.dataset.action='install-retrofit-frame';
  const projection=retrofitCapacity(fit,selected),price=retrofitPrice(selected,testMode);
  line(quote,'p',`Price · ${price} cr`);
  line(quote,'p',`Frame mass · +${selected.massKg} kg`);
  line(quote,'p',`Resulting fitted mass · ${numeric(projection.resultingKg)} / ${numeric(projection.capacityKg)} kg`);
  const reasons=[];
  if(projection.overKg)reasons.push(`Over the fitting mass limit by ${numeric(projection.overKg)} kg. Remove fitted equipment before installing this position.`);
  if(account.credits<price)reasons.push(`Need ${numeric(price-account.credits)} cr more.`);
  install.textContent=`Install · ${price} cr`;
  install.disabled=Boolean(reasons.length);
  if(reasons.length)line(quote,'p',reasons.join(' ')).className='fit-warning';
  warrantControl(install);
  install.onclick=()=>send({action:'installRetrofit',optionId:selected.id,...shipOrderContext,expectedRevision:revision});
}

// The Dealer: its own list under "All equipment", and its rows for the slot list. Returns {key,slotRows(slotId),show(category)}.
// `ammoRow(parent,slotId,labelMount)` draws a fitted weapon's ammunition; `statView()` is the card's pilot skills switch.
export function outfitterCatalog(desk,currentPort,pilot,send,selection,warrantControl=()=>{},consignments,{ammoRow=()=>{},statView}={}) {
  const hangar=currentPort.services.hangar;
  const fit=describePilotFit(pilot), account=pilot.account;
  const counts=new Map();
  for(const {id,name} of fit.installed) {
    counts.set(id,{name,quantity:(counts.get(id)?.quantity ?? 0)+1});
  }
  const stock=dealerOutfits(pilot,hangar,currentPort.systemId);
  const dealer=!hangar.testMode&&dealerSummary(pilot,currentPort);
  const {items,offers,factionCount,lotCount,lockCount,choiceCount,honors}=dealerShelf(stock,consignments,
    hangar.testMode?[]:lockedOutfits(pilot,currentPort),id=>!hangar.testMode&&sponsorFor(pilot,id));
  const honorStatus=dealer?dealerHonorStatus(pilot,currentPort).filter(row=>row.standing>=90||row.claimed):[];
  if(hangar.rearm)items.push(...Object.values(ammunition).map(round=>({...round,category:'ammunition',price:ammoUnitPrice(round,hangar)})));
  const catalog=line(desk,'section');catalog.className='outfitter-catalog';
  const entries=new Map(items.map(item=>[item.id,describeCatalogItem(item)]));
  const catalogTitle=line(catalog,'div');catalogTitle.className='outfitter-title';
  if(dealer)line(catalogTitle,'span',dealerStanding(dealer,choiceCount)).className='dealer-standing';
  const guide=line(catalogTitle,'a','Equipment field guide ↗');
  guide.href=import.meta.env.BASE_URL+'outfit-catalog.html';guide.target='_blank';guide.rel='noopener';
  const toolbar=line(catalog,'div');toolbar.className='outfitter-toolbar';
  const filterLabel=line(toolbar,'label','Category');
  const filter=line(filterLabel,'select');
  filter.add(new Option('All equipment','all'));
  if(honors.length)filter.add(new Option('Standing honor','honors'));
  if(choiceCount)filter.add(new Option('Requisition','requisition'));
  if(factionCount)filter.add(new Option('Faction stock','faction'));
  if(lotCount)filter.add(new Option('Consignments','lots'));
  // Ammunition comes last here and in the list.
  const categories=new Set(items.map(outfitCategory));
  if(categories.delete('ammunition'))categories.add('ammunition');
  for(const category of categories)filter.add(new Option(groups[category] || category,category));
  function setCategory(category){
    filter.value=[...filter.options].some(option=>option.value===category)?category:'all';
  }
  setCategory(selection.category);
  const sortLabel=line(toolbar,'label','Sort');
  const sort=line(sortLabel,'select');
  sort.add(new Option('Price: low to high','price-asc'));
  sort.add(new Option('Price: high to low','price-desc'));
  sort.add(new Option('Damage per second','dps'));
  sort.add(new Option('Name: A to Z','name'));
  sort.value=selection.sort ?? 'price-asc';

  const shortcuts=new Map();
  if(dealer||offers.size){
    const strip=line(toolbar,'div');strip.className='dealer-shortcuts';
    function shortcut(category,label){
      const button=line(strip,'button',label);button.type='button';
      button.onclick=()=>{setCategory(filter.value===category?'all':category);list();};
      shortcuts.set(category,button);
    }
    if(choiceCount)shortcut('requisition','Requisition · '+choiceCount+' options');
    if(honors.length)shortcut('honors','Standing honor · '+honors.length+(honors.length===1?' option':' options'));
    if(factionCount)shortcut('faction','Faction stock · '+factionCount+(lockCount?' ('+lockCount+' locked)':''));
    if(lotCount)shortcut('lots','Consignments · '+lotCount);
    for(const row of honorStatus)line(catalogTitle,'small',honorStanding(row,honors.some(lot=>lot.faction===row.faction))).className='dealer-honor-status';
  }
  const host=line(catalog,'div');host.className='outfitter-browser-host';
  const view=selection.dealerView ??= {};
  function stockItem(item) {
    const category=outfitCategory(item);
    const baseId=item.baseOutfitId || item.baseId || item.id;
    const base=outfitStock.find(entry=>entry.id===baseId) || item;
    const unique=(item.rarity || item.tier)==='Unique' || item.unique;
    const quantity=counts.get(item.id)?.quantity;
    const tile=category==='ammunition'?{title:entries.get(item.id).name,grade:'regular'}:tileModel(item,{pilot,fit});
    const offer=offers.get(item.id);
    return {
      id:item.id,stock:item,category,baseId,base,unique,
      name:tile.title,
      ribbon:offer?.ribbon,
      detail:offer?.detail??[groups[category] || 'Outfit',tile.roll].filter(Boolean).join(' · '),figure:tile.weapon?tile.figure:undefined,
      value:offer?.lot?.honor?'No charge':numeric(item.price)+(category==='ammunition'?' cr / round':' cr'),
      badge:quantity?'Fitted':undefined,installed:Boolean(quantity),
      rarity:tile.grade,
      art:()=>equipmentArt(category==='ammunition'?item.id:baseId,category==='ammunition'?'missile':category,
        category==='ammunition'?{base:item}:{base,variant:item,modifiedId:unique?item.id:undefined}),
    };
  }
  // `slotId`: the slot whose list shows this card. It is the only target then; without one the card has the mount picker.
  function inspect({stock:item,category,art},parts,slotId) {
    const {body}=parts;
    const cardHost=line(body,'div'),extra=document.createElement('div'),picker=document.createElement('div');
    const fieldGuide=import.meta.env.BASE_URL+'outfit-catalog.html';
    if(category==='ammunition'){
      const matches=fit.weaponGroups.secondary.filter(gun=>gun.ammo===item.id);
      const launches=weaponCatalog.filter(gun=>gun.ammo===item.id).map(gun=>gun.name);
      const model=cardModel(item,{fit,pilot,testMode:hangar.testMode});
      const card=renderOutfitCard(cardHost,model,{art,fieldGuide}),beacons=item.id===beaconAmmoId;
      const slots=beacons?fit.installed.filter(entry=>slotAmmo(fit,entry.mountId)===beaconAmmoId):matches;
      for(const {mountId} of slots)ammoRow(card.slot,mountId,slots.length>1);
      if(!slots.length){
        line(card.notes,'p',(pilot.account.ammoReserve?.[item.id]??0)+' rounds in reserve');
        line(card.notes,'p',beacons?'Requires a fitted nav beacon launcher.':'Requires an installed compatible launcher or weapon.').className='fit-warning';
        if(!beacons)line(card.notes,'p','Compatible weapons: '+launches.join(' · '));
      }
      return;
    }
    const offer=offers.get(item.id),lot=offer?.lot,consigned=!!lot,honor=lot?.honor;
    if(honor){
      line(extra,'p',factionHonors[lot.faction].purpose);
      line(extra,'p','One lifetime Unique choice with '+lot.factionName+' at +100 standing. The award goes to your ship locker.');
    }
    else if(lot?.required===90)line(extra,'p','Choose one Rare for storage. Buying it closes this port’s requisition for all pilots until 00:00 UTC.');
    else if(consigned)line(extra,'p','One available today. Goes into stored equipment for fitting or trade.');
    const slot=slotMount(fit,item.id,slotId),mountId=slot||(slotId?undefined:cardMount(picker,fit,item.id,selection,parts));
    const preview=item.category==='auxiliary'?{limits:['Equip in the auxiliary interface from stored equipment.']}:replacementPreview(fit,item.id,true,mountId),next=preview.fit;
    const model=cardModel(item,{fit,pilot,mountId:mountId??(slotId==='auxiliary'?undefined:slotId),fittedAux:installedItem(pilot),testMode:hangar.testMode,installed:!!preview.installed,price:honor?'No charge':numeric(item.price)+' cr'});
    model.reqs=model.reqs.filter(req=>!(item.category==='auxiliary'&&!req.met));
    if(offer?.sponsor&&!offer.locked)model.reqs.push({met:true,text:offer.sponsor+' · faction access'});
    const card=renderOutfitCard(cardHost,model,{art,fieldGuide,statView:statView?.()});
    if(picker.childElementCount)card.slot.append(picker);
    if(offer?.locked){
      line(card.notes,'p','Locked · '+offer.requirement.text+'. '+offer.requirement.reason).className='fit-warning';
      return;
    }
    const actions=card.actions;
    const storeOnly=hangar.testMode && !next;
    const noMount=!next&&!consigned&&!storeOnly&&!slot?noFreeMountReason(fit,item.id):undefined;
    // Owner 2026-11-28: show items that fit the mount but not the mass budget, and say how much to free up.
    const overMass=overMassKg(preview);
    const order=line(actions,'button',honor?'Claim Unique':storeOnly?'Buy for inventory · 0 cr':consigned?'Buy for inventory · '+numeric(item.price)+' cr':overMass?'Too heavy to install':noMount?'No free weapon mount':!next && preview.installed?'Already installed':'Buy and install · '+numeric(item.price)+' cr');
    order.type='button';order.dataset.action=honor?'claim-faction-honor':'buy';order.disabled=(!storeOnly && !consigned && !next) || account.credits<item.price;
    warrantControl(order);
    order.onclick=()=>honor?confirmFactionHonor(lot,order,send):
      send(consigned?{action:'buyConsignment',itemId:lot.id}:{action:'buyOutfit',outfitId:item.id,...(mountId && {mountId})});
    const storedPurchase=consigned || storeOnly || item.category==='auxiliary';
    // Owner 2026-11-28: an auxiliary part could only be bought into the locker. It uses the same slot rule as the locker's Install.
    const bought=storedPurchase||next?dealerPurchase(pilot,item,{mountId,lot}):undefined;
    const equip=!consigned&&dealerAuxiliaryInstall(fit,pilot,item)?dealerPurchase(pilot,item,{install:true}):undefined;
    // An auxiliary with neither a place in the locker nor in the interface shows the one blocked button.
    if(equip&&(equip.ok||bought.ok)){
      const install=line(actions,'button','Buy and install · '+numeric(item.price)+' cr');
      install.type='button';install.dataset.action='buy-install';install.disabled=account.credits<item.price;
      warrantControl(install);
      const full=!equip.ok&&purchaseBlock(pilot,equip);
      if(full){install.textContent=full.label;install.disabled=true;}
      install.onclick=()=>send({action:'buyOutfit',outfitId:item.id,install:true});
      actions.insertBefore(install,order);
      order.textContent='Buy for inventory · '+numeric(item.price)+' cr';order.disabled=account.credits<item.price;
      warrantControl(order);
    }
    // The card already states slot, mass and permit requirements; what is left are reasons it cannot.
    const reasons=consigned?preview.limits.map(reason=>'Fitting: '+reason):[];
    if(noMount)reasons.unshift(noMount);
    if(overMass)reasons.unshift('Too heavy for this ship as fitted: free up '+overMass+' kg of fitted mass (remove or swap a heavier outfit), or convert hold space with Mass expansion.');
    // The yard's own answer: the old part (factory or bought) or the new one may not fit the ship locker or hold.
    const refused=[bought,equip].find(result=>result&&!result.ok);
    const block=refused&&purchaseBlock(pilot,refused);
    if(bought&&!bought.ok){order.disabled=true;if(block&&refused===bought)order.textContent=block.label;}
    if(block)reasons.push(block.reason);
    const landing=!storedPurchase&&next&&next.fit.find(m=>m.outfit===item.id&&fit.fit.find(old=>old.mount===m.mount)?.outfit!==m.outfit);
    if((consigned || !preview.installed) && account.credits<item.price)reasons.push('Insufficient credits. You need '+numeric(item.price-account.credits)+' cr more.');
    if(reasons.length){
      const warning=line(extra,'p',reasons.join(' '));warning.className='fit-warning';warning.id='outfit-fit-warning';
      order.setAttribute('aria-describedby',warning.id);
    }
    const target=landing?.mount,old=!consigned&&target&&oldPartNote(pilot,fit,target);
    if(old){const note=line(extra,'p',old.text);if(!old.kept)note.dataset.warn='true';}
    const lost=!consigned&&target&&roundsLost(pilot,fit,target,item.id);
    if(lost)line(extra,'p',lost).dataset.warn='true';
    card.notes.append(...extra.childNodes);
    // A button that names the price is enough; the price stands alone only when no button does.
    if(/\d cr\b/.test(actions.textContent))card.price?.remove();
  }
  function list() {
    selection.category=filter.value;
    selection.sort=sort.value;
    for(const [category,button] of shortcuts)button.setAttribute('aria-pressed',String(filter.value===category));
    const visible=items.filter(item=>{
      const offer=offers.get(item.id);
      if(filter.value==='honors')return offer?.lot?.honor;
      if(filter.value==='requisition')return offer?.lot?.required===90;
      if(filter.value==='faction')return offer?.sponsor&&!offer.lot?.honor;
      if(filter.value==='lots')return offer?.lot&&!offer.lot.honor;
      return filter.value==='all'||outfitCategory(item)===filter.value;
    });
    const rows=visible.map(stockItem),dps=row=>row.figure?(selection.trainingPreview?row.figure.skillValue:row.figure.value):-1;
    rows.sort((a,b)=>{
      const rounds=(a.category==='ammunition')-(b.category==='ammunition'),byName=entries.get(a.id).name.localeCompare(entries.get(b.id).name);
      if(rounds||sort.value==='name')return rounds||byName;
      return (sort.value==='dps'?dps(b)-dps(a):sort.value==='price-desc'?b.stock.price-a.stock.price:a.stock.price-b.stock.price) || byName;
    });
    host.replaceChildren();
    equipmentBrowser(host,{
      source:'dealer',label:'Dealer components',items:rows,view,card:true,emptyText:'No equipment matches these filters.',
      emptyAction:filter.value==='all'?[]:[{label:'Clear the category filter · '+items.length+' items',onClick:()=>{setCategory('all');list();}}],
      placeholder:'Select a component to see its details and purchase options.',
      inspect:(entry,parts)=>inspect(entry,parts),
    });
  }
  sort.onchange=list;
  filter.onchange=()=>{setCategory(filter.value);list();};
  // Rounds are not a row: they are loaded on the fitted weapon's own card.
  const slotRows=slotId=>items.filter(item=>item.category!=='ammunition'&&compatibleWithOutfitterSlot(fit,pilot,item,slotId)).map(item=>{
    const entry=stockItem(item),offer=offers.get(item.id);
    return {id:item.id,...slotRow(item,{fit,pilot,slotId,fittedAux:installedItem(pilot),testMode:hangar.testMode,price:offer?.lot?.honor?'No charge':numeric(item.price)+' cr',priceCr:item.price,locked:offer?.locked&&offer.requirement.text}),
      art:entry.art,inspect:(_,parts)=>inspect(entry,parts,slotId)};
  });
  return {key:stateKey([hangar,items.map(item=>[item.id,item.price]),[...offers]]),slotRows,show(category=selection.category){setCategory(category);list();}};
}

// `services`: {ammo:{start(plan),waiting(),stuck(),answer()}, replay, terms} from the port desk.
export function outfitterWorkspace(root,currentPort,pilot,send,selection,warrantControl,consignments,bondedStorage,{ammo,replay,terms}) {
  const workspace=line(root,'div');workspace.className='outfitter-workspace';
  // "With pilot skills" stands on every card and changes the figures of all rows, tiles and cards at once.
  root.classList.toggle('outfitter-skill-preview',!!selection.trainingPreview);
  const statView=()=>({trained:!!selection.trainingPreview,keepOpen:selection.keepDetails,toggle(open){
    const trained=selection.trainingPreview=!selection.trainingPreview;
    root.classList.toggle('outfitter-skill-preview',trained);
    for(const button of root.querySelectorAll('.oc-stat-view'))button.setAttribute('aria-pressed',String(trained));
    selection.keepDetails=open;selection.slotPanel?.draw(true);selection.keepDetails=false;
    if(selection.sort==='dps'&&!selection.mountFilter)stock.show();
  }});
  const keepKeys=event=>event.stopPropagation();
  workspace.onkeydown=keepKeys;
  const trackFocus=event=>{
    const target=event.target,shipSlot=target.closest('[data-mount-slot]'),service=target.closest('.service-row [data-action],.ship-reload'),tab=target.closest('.outfitter-source-tabs [role="tab"]'),tile=target.closest('.eq-tile'),inspector=target.closest('.eq-inspector'),inspectorAction=target.closest('.eq-inspector [data-action]'),retrofitAction=target.closest('.outfitter-retrofit [data-action]'),serviceAction=target.closest('.service-fits [data-action],.service-fits-toggle');
    selection.focused=tab?{kind:'tab',panel:tab.getAttribute('aria-controls')}:
      tile?{kind:'tile',source:tile.closest('[data-source]')?.dataset.source,itemId:tile.dataset.itemId}:
      inspectorAction?{kind:'inspector',source:inspector?.closest('[data-source]')?.dataset.source,itemId:inspector?.dataset.itemId,action:inspectorAction.dataset.action}:
      retrofitAction?{kind:'retrofit',action:retrofitAction.dataset.action}:
      serviceAction?{kind:'service',action:serviceAction.dataset.action,fitId:serviceAction.dataset.fitId}:
      service?{kind:'row',action:service.dataset.action}:shipSlot?{kind:'slot',slot:shipSlot.dataset.mountSlot}:selection.focused;
  };
  workspace.addEventListener('focusin',trackFocus); // browsers have no onfocusin property
  const fitted=line(workspace,'div');fitted.className='outfitter-fitted';
  // The port desk moves this column to the left side, outside the workspace, so it needs its own handlers.
  fitted.onkeydown=keepKeys;fitted.addEventListener('focusin',trackFocus);
  const fit=describePilotFit(pilot);
  if(selection.mountFilter&&selection.mountFilter!=='auxiliary'&&!fit.hull.mounts.some(mount=>mount.id===selection.mountFilter))
    Object.assign(selection,slotChoiceView(undefined));
  const retrofit=retrofitSummary(fit,currentPort,pilot);
  let view,services;
  // A slot opened with the keyboard hands it on to the list; Escape there brings it back.
  function openSlot(id,event){
    if(id!==selection.mountFilter)selection.slotReceipt=bondedStorage?.status();
    Object.assign(selection,slotChoiceView(id));view.setFilter(id);showLists();
    if(id&&event?.detail===0)slotPanel.focus();
  }
  function toggleRetrofit(){
    const panel=fitted.querySelector('.outfitter-retrofit');if(!panel)return;
    panel.hidden=!panel.hidden;selection.retrofitOpen=!panel.hidden;view.setRetrofitOpen(!panel.hidden);
    services.retrofitToggle?.setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden)panel.scrollIntoView({block:'nearest'});
  }
  view=shipView(fitted,{fit,pilot,selection,storage:storageStatus(pilot),retrofit,onSlot:openSlot,onRetrofitToggle:toggleRetrofit,onDrop:(itemId,slotId)=>bondedStorage?.fitFromLocker(itemId,slotId),retrofitOpen:selection.retrofitOpen});
  reloadButton(view.hull,{pilot,currentPort,fit,ammo,replay});
  services=serviceRow(fitted,{pilot,currentPort,send,terms,retrofit,retrofitOpen:selection.retrofitOpen,onRetrofitToggle:toggleRetrofit});
  outfitterRetrofit(fitted,fit,currentPort,pilot,send,warrantControl);
  // Service loadouts opened by a credential permit; drawn only when this hull has any.
  serviceFitsPanel(fitted,{pilot,currentPort,send,warrantControl,selection});
  const retrofitPanel=fitted.querySelector('.outfitter-retrofit');
  if(retrofitPanel)retrofitPanel.hidden=!selection.retrofitOpen;else selection.retrofitOpen=false;
  const heading=line(workspace,'h3','All equipment ');heading.className='all-title';
  line(heading,'span','click a slot on the ship to see only what fits it').className='slot-sub';
  const tabs=line(workspace,'nav');tabs.className='outfitter-source-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Equipment source');
  const slotHost=line(workspace,'div');slotHost.className='outfitter-slot-host';
  const dealer=line(workspace,'section');dealer.className='outfitter-source-panel';dealer.id='outfitter-dealer-panel';
  const owned=line(workspace,'section');owned.className='outfitter-source-panel outfitter-owned-panel';owned.id='outfitter-owned-panel';
  const loose=(pilot.account.items??[]).filter(item=>!fittedPlace(pilot.account,item.id)).length;
  const choices=[['dealer','Dealer'],['ship','Ship locker · '+loose],['bonded','Bonded Storage · '+(pilot.account.bondedSummary?.count??0)]];
  const buttons=new Map();
  function select(value,focus=false){
    selection.source=value;
    for(const [key,button] of buttons){button.setAttribute('aria-selected',String(key===value));button.tabIndex=key===value?0:-1;}
    const isDealer=value==='dealer';dealer.hidden=!isDealer;owned.hidden=isDealer;
    if(!isDealer)bondedStorage?.selectSource(value);
    if(focus)buttons.get(value)?.focus();
  }
  for(const [key,label] of choices){
    const b=line(tabs,'button',label);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-controls',key==='dealer'?dealer.id:owned.id);
    b.onclick=()=>select(key);b.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();
      const i=choices.findIndex(([name])=>name===selection.source);
      const next=e.key==='Home'?0:e.key==='End'?choices.length-1:(i+(e.key==='ArrowRight'?1:-1)+choices.length)%choices.length;
      select(choices[next][0],true);
    };buttons.set(key,b);
  }
  const ammoRow=(parent,slotId,labelMount)=>ammunitionRow(parent,{pilot,hangar:currentPort.services.hangar,send,fit,warrantControl,ammo,replay},slotId,labelMount);
  const stock=outfitterCatalog(dealer,currentPort,pilot,send,selection,warrantControl,consignments,{ammoRow,statView});
  // A selected slot has one list of everything that fits it. Without one, the three tabs show everything.
  const slotPanel=selection.slotPanel ??= createSlotPanel(()=>selection.leaveSlot());
  selection.leaveSlot=()=>openSlot(undefined);
  function openGuide(){
    const guide=root.querySelector('.equipment-sources');if(!guide)return;
    guide.open=true;guide.scrollIntoView({block:'start'});guide.querySelector('summary').focus({preventScroll:true});
  }
  const slotSource={
    key(){
      const status=bondedStorage?.status()??'';
      return {slotId:selection.mountFilter,pilot,dealer:stock.key,trained:selection.trainingPreview,ammoStuck:ammo.stuck(),status:[selection.slotReceipt,ammo.answer()].includes(status)?'':status,...bondedStorage?.slotKey()};
    },
    build(){
      const slotId=selection.mountFilter,own=bondedStorage?.slotRows(slotId)??{fitted:[],locker:[],bonded:[],factory:[]};
      return {fit,slotId,fittedKey:own.fittedKey,sameInLocker:own.sameInLocker,credits:pilot.account.credits,
        rows:{fitted:own.fitted,locker:own.locker,bonded:own.bonded,dealer:[...own.factory,...stock.slotRows(slotId)]},openGuide};
    },
    drawn(root){bondedStorage?.wireDrag(root);},
    toSlot(){fitted.querySelector('[data-mount-slot="'+CSS.escape(selection.mountFilter??'')+'"]')?.focus({preventScroll:true});},
  };
  function showLists(){
    const open=!!selection.mountFilter;
    heading.hidden=tabs.hidden=open;slotHost.hidden=!open;
    if(open){dealer.hidden=owned.hidden=true;slotPanel.mount(slotHost,slotSource);return;}
    slotPanel.close();stock.show();select(selection.source);
  }
  bondedStorage?.mountWorkspace(owned,{send,warrant:warrantControl,pilot,selection,slot:{open:()=>!!selection.mountFilter,draw:force=>slotPanel.draw(force)},
    ammo:(slotId,parent)=>ammoRow(parent,slotId),statView});
  if(!choices.some(([key])=>key===selection.source))selection.source='ship';
  showLists();
}
