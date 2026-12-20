import {storageStatus,storageChangeAllowed} from '../../packages/sim/outfit-storage.mjs';
import {describeCatalogItem} from '../../packages/sim/catalog-presentation.mjs';
import {rarityLabel} from './rarity-label.mjs';
import {sponsorFor} from '../../packages/sim/faction-benefits.mjs';
import {dealerSummary,lockedOutfits,dealerHonorStatus,factionHonors} from '../../packages/sim/faction-dealer.mjs';
import {dealerShelf,dealerStanding,honorStanding} from './dealer-display.mjs';
import {ammunition,describePilotFit,getFittingOutfit,isWeaponMount,outfitStock,replacementPreview,retrofitOffers,retrofitOptions,retrofitRecordPositions,weaponCatalog} from '../../packages/sim/flight-content.mjs';
import {dealerOutfits} from '../../packages/sim/ship-shop.mjs';
import {ammoUnitPrice,beaconQuote,rearmQuote} from '../../packages/sim/port-services.mjs';
import {beaconAmmoId,beaconKit} from '../../packages/sim/hyperspace-beacons.mjs';
import {chooseOutfitMount,mountName} from './outfit-mount-picker.js';
import {auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';
import {mountMagazine} from '../../packages/sim/mount-controls.mjs';
import {ammoOrderDefault} from './ammo-order.mjs';
import {equipmentArt} from './equipment-art.js';
import {equipmentBrowser} from './equipment-browser.js';
import {storageItemReason} from '../../packages/sim/property-protection.mjs';
import {compatibleWithOutfitterSlot,slotChoiceView,slotAmmo} from './outfitter-fit-filter.mjs';
import {retrofitCapacity,retrofitPrice} from './retrofit-presentation.mjs';
import {retrofitPositionLabel} from './mount-labels.mjs';
import {shipView} from './outfitter-ship-view.js';
import {dealerAuxiliaryInstall,factoryDisplacement,noFreeMountReason,unfitPlan} from './outfitter-slot-actions.mjs';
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

function confirmFactionHonor(root,lot,trigger,send){
  const dialog=line(root,'dialog');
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

// Summary and slot data for the ship view's next retrofit position "+" slot and toggle.
function retrofitSummary(fit,currentPort,pilot) {
  const offers=retrofitOffers(fit.hullId);
  if(!offers.length)return;
  const bought=retrofitRecordPositions(pilot.account.activeRetrofit,pilot.account).length,next=offers[bought];
  const testMode=Boolean(currentPort.services.hangar?.testMode);
  if(!next)return {option:undefined,summary:'All retrofit positions installed · Manage'};
  const name=offers.length>1?`Retrofit position ${bought+1} of ${offers.length}`:'Hardpoint retrofit';
  return {option:next,summary:`${name} · ${numeric(retrofitPrice(next,testMode))} cr · +${next.massKg} kg · ${bought?'View offer · Manage':'View offer'}`};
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
      remove.disabled=!item;
      if(item)warrantControl(remove);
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

export function outfitterCatalog(desk,currentPort,pilot,send,selection,warrantControl=()=>{},consignments) {
  selection.refreshMountFilter=()=>{};selection.dealerCount=()=>0;
  const hangar=currentPort.services.hangar;
  const fit=describePilotFit(pilot), account=pilot.account;
  const summary=line(desk,'section');summary.className='outfitter-summary';
  line(summary,'p',Object.values(fit.weaponGroups).flat().map(w=>w.name).join(' · '));
  const weaponMounts=fit.hull.mounts.filter(isWeaponMount);
  const occupied=new Set(fit.installed.filter(item=>weaponMounts.some(mount=>mount.id===item.mountId)).map(item=>item.mountId));
  line(summary,'small',`Free weapon mounts · ${weaponMounts.length-occupied.size} of ${weaponMounts.length}`);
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
  line(catalogTitle,'h4','Dealer stock');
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
  for(const category of new Set(items.map(outfitCategory)))filter.add(new Option(groups[category] || category,category));
  function setCategory(category){
    if(!hangar.rearm){
      filter.querySelector('option[value="ammunition"]')?.remove();
      if(category==='ammunition'&&slotAmmo(fit,selection.mountFilter))filter.add(new Option(groups.ammunition,'ammunition'));
    }
    filter.value=[...filter.options].some(option=>option.value===category)?category:'all';
  }
  setCategory(selection.category);
  const sortLabel=line(toolbar,'label','Sort equipment');
  const sort=line(sortLabel,'select');
  sort.add(new Option('Price: low to high','price-asc'));
  sort.add(new Option('Price: high to low','price-desc'));
  sort.add(new Option('Name: A to Z','name'));
  sort.value=selection.sort ?? 'price-asc';

  const shortcuts=new Map();
  if(dealer||offers.size){
    const strip=line(catalog,'div');strip.className='dealer-standing';
    if(dealer)line(strip,'span',dealerStanding(dealer,choiceCount));
    function shortcut(category,label){
      const button=line(strip,'button',label);button.type='button';
      button.onclick=()=>{setCategory(filter.value===category?'all':category);list();};
      shortcuts.set(category,button);
    }
    if(choiceCount)shortcut('requisition','Requisition · '+choiceCount+' options');
    if(honors.length)shortcut('honors','Standing honor · '+honors.length+(honors.length===1?' option':' options'));
    if(factionCount)shortcut('faction','Faction stock · '+factionCount+(lockCount?' ('+lockCount+' locked)':''));
    if(lotCount)shortcut('lots','Consignments · '+lotCount);
    for(const row of honorStatus)line(strip,'small',honorStanding(row,honors.some(lot=>lot.faction===row.faction))).className='dealer-honor-status';
  }
  const host=line(catalog,'div');host.className='outfitter-browser-host';
  const view=selection.dealerView ??= {};
  function stockItem(item) {
    const category=outfitCategory(item);
    const baseId=item.baseOutfitId || item.baseId || item.id;
    const base=outfitStock.find(entry=>entry.id===baseId) || item;
    const unique=(item.rarity || item.tier)==='Unique' || item.unique;
    const quantity=counts.get(item.id)?.quantity;
    const tile=category==='ammunition'?{title:entries.get(item.id).name,grade:'regular'}:tileModel(item);
    const offer=offers.get(item.id);
    return {
      id:item.id,stock:item,category,baseId,base,unique,
      name:tile.title,
      ribbon:offer?.ribbon,
      detail:offer?.detail??[groups[category] || 'Outfit',tile.roll].filter(Boolean).join(' · '),
      value:offer?.lot?.honor?'No charge':numeric(item.price)+(category==='ammunition'?' cr / round':' cr'),
      badge:quantity?'Installed':undefined,installed:Boolean(quantity),
      rarity:tile.grade,
      art:()=>equipmentArt(category==='ammunition'?item.id:baseId,category==='ammunition'?'missile':category,
        category==='ammunition'?{base:item}:{base,variant:item,modifiedId:unique?item.id:undefined}),
    };
  }
  function inspect({stock:item,category,art},parts) {
    const {body}=parts;
    const quantity=counts.get(item.id)?.quantity ?? 0;
    const cardHost=line(body,'div'),extra=line(body,'div');extra.className='oc-extra';
    const fieldGuide=import.meta.env.BASE_URL+'outfit-catalog.html';
    if(category==='ammunition'){
      const matches=fit.weaponGroups.secondary.filter(gun=>gun.ammo===item.id&&(!selection.mountFilter||gun.mountId===selection.mountFilter));
      const launches=weaponCatalog.filter(gun=>gun.ammo===item.id).map(gun=>gun.name);
      const model=cardModel(item,{fit,pilot,testMode:hangar.testMode,price:numeric(item.price)+' cr / '+(item.id===beaconAmmoId?'beacon':'round')});
      const card=renderOutfitCard(cardHost,model,{art,fieldGuide});
      if(item.id===beaconAmmoId){
        const kit=beaconKit(pilot);
        const offer=beaconQuote(pilot,hangar,undefined);
        line(extra,'p',kit.carried+' of '+kit.max+' beacons carried');
        if(kit.stored)line(extra,'p',kit.stored+' stored beyond the launcher capacity');
        if(!offer)line(extra,'p',kit.launcher?'The beacon rack is full.':'Requires a fitted nav beacon launcher.').className='fit-warning';
        else{
          const buy=line(card.actions,'button','Buy '+offer.quantity+' · '+numeric(offer.price)+' cr');buy.type='button';buy.dataset.action='buy-beacons';
          buy.disabled=pilot.account.credits<offer.price;buy.onclick=()=>send({action:'buyBeacons',quantity:offer.quantity});
        }
        return;
      }
      if(matches.length){
        for(const fitted of matches)showMagazine({body:extra,actions:card.actions},pilot,hangar,send,fit,fitted,warrantControl,matches.length>1);
      }else{
        line(extra,'p',(pilot.account.ammoReserve?.[item.id]??0)+' rounds in reserve');
        line(extra,'p','Requires an installed compatible launcher or weapon.').className='fit-warning';
        line(extra,'p','Compatible weapons: '+launches.join(' · '));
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
    const heritage=weaponCatalog.find(entry=>entry.id===item.weapon);
    const preferredSlot=selection.mountFilter&&fit.hull.mounts.find(mount=>mount.id===selection.mountFilter&&mount.group)?.id;
    const reactorFilter=category==='reactor'&&fit.hull.mounts.find(mount=>mount.id===selection.mountFilter&&mount.socket==='reactor')?.id;
    const mountId=reactorFilter||chooseOutfitMount(extra,fit,item.id,selection.mounts?.[item.id] ?? (heritage?preferredSlot:undefined),id=>{
      (selection.mounts ??= {})[item.id]=id;
      parts.redraw();
    });
    const preview=item.category==='auxiliary'?{limits:['Equip in the auxiliary interface from stored equipment.']}:replacementPreview(fit,item.id,true,mountId),next=preview.fit;
    const model=cardModel(item,{fit,pilot,mountId,testMode:hangar.testMode,installed:category==='reactor'?preview.installed===true:quantity>0,price:honor?'No charge':numeric(item.price)+' cr'});
    model.reqs=model.reqs.filter(req=>!(item.category==='auxiliary'&&!req.met));
    if(offer?.locked){
      line(cardHost,'strong','Locked · '+offer.requirement.text).className='fit-warning';
      line(cardHost,'p',offer.requirement.reason);
    }
    else if(offer?.sponsor)model.reqs.push({met:true,text:offer.sponsor+' · faction access'});
    const card=renderOutfitCard(cardHost,model,{art,fieldGuide});
    if(offer?.locked)return;
    const actions=card.actions;
    const storeOnly=hangar.testMode && !next;
    const noMount=!next&&!consigned&&!storeOnly?noFreeMountReason(fit,item.id):undefined;
    // Owner 2026-11-28: show items that fit the mount but not the mass budget, and say how much to free up.
    const overMass=!next&&!preview.installed&&preview.projected?preview.limits.find(reason=>/^Mass exceeds capacity by/.test(reason)):undefined;
    const overKg=overMass?.match(/by ([\d,.]+) kg/)?.[1];
    const order=line(actions,'button',honor?'Claim Unique':storeOnly?'Buy for inventory · 0 cr':consigned?'Buy for inventory · '+numeric(item.price)+' cr':overMass?'Too heavy to install':noMount?'No free weapon mount':!next && preview.installed?'Already installed':'Buy and install · '+numeric(item.price)+' cr');
    order.type='button';order.dataset.action=honor?'claim-faction-honor':'buy';order.disabled=(!storeOnly && !consigned && !next) || account.credits<item.price;
    warrantControl(order);
    order.onclick=()=>honor?confirmFactionHonor(catalog,lot,order,send):
      send(consigned?{action:'buyConsignment',itemId:lot.id}:{action:'buyOutfit',outfitId:item.id,...(mountId && {mountId})});
    const storedPurchase=consigned || storeOnly || item.category==='auxiliary';
    const candidate={...account,items:[...(account.items ?? []),{...item,outfitId:item.id}]};
    const massReady=storedPurchase ? storageChangeAllowed(pilot,candidate) :
      !next || storageChangeAllowed(pilot,account,next);
    if(!massReady)order.disabled=true;
    // Owner 2026-11-28: an auxiliary part could only be bought into the locker. It uses the same slot rule as the locker's Install.
    if(!consigned&&dealerAuxiliaryInstall(fit,pilot,item)){
      const install=line(actions,'button','Buy and install · '+numeric(item.price)+' cr');
      install.type='button';install.dataset.action='buy-install';install.disabled=account.credits<item.price;
      warrantControl(install);
      install.onclick=()=>send({action:'buyOutfit',outfitId:item.id,install:true});
      actions.insertBefore(install,order);
      order.textContent='Buy for inventory · '+numeric(item.price)+' cr';order.disabled=account.credits<item.price;
      warrantControl(order);
    }
    // The card already states slot, mass and permit requirements; what is left are reasons it cannot.
    const reasons=consigned?preview.limits.map(reason=>'Fitting: '+reason):[];
    if(noMount)reasons.unshift(noMount);
    if(overMass)reasons.unshift('Too heavy for this ship as fitted: free up '+overKg+' kg of fitted mass (remove or swap a heavier outfit), or convert hold space with Mass expansion.');
    if(!massReady){
      const afterStorage=storageStatus(pilot,{account:candidate});
      const shortfall=numeric(afterStorage.overKg || 0);
      reasons.push(`Loose outfit storage is over capacity by ${shortfall} kg. Deposit outfits into Bonded Storage or trade/jettison loose outfits to make room.`);
    }
    // Fitting over the hull's own weapon moves that weapon into the ship locker, which needs room.
    const landing=!storedPurchase&&next&&next.fit.find(m=>m.outfit===item.id&&fit.fit.find(old=>old.mount===m.mount)?.outfit!==m.outfit);
    const displaced=landing&&factoryDisplacement(pilot,fit,landing.mount);
    if(displaced&&!displaced.enabled){order.disabled=true;reasons.push(displaced.reason);}
    if((consigned || !preview.installed) && account.credits<item.price)reasons.push('Insufficient credits. You need '+numeric(item.price-account.credits)+' cr more.');
    if(reasons.length){
      const warning=line(extra,'p',reasons.join(' '));warning.className='fit-warning';warning.id='outfit-fit-warning';
      order.setAttribute('aria-describedby',warning.id);
    }
    if(landing&&fit.fit.find(old=>old.mount===landing.mount)){
      const factory=fit.installed.find(entry=>entry.mountId===landing.mount);
      const part=factory&&getFittingOutfit(factory.id);
      if(part?.factory||part?.weapon&&!account.hardwareMounts?.[landing.mount])line(extra,'p','The '+factory.name+' now fitted moves to your ship locker.').className='oc-note';
    }
  }
  function list() {
    selection.category=filter.value;
    selection.sort=sort.value;
    const compatible=selection.mountFilter?items.filter(item=>compatibleWithOutfitterSlot(fit,pilot,item,selection.mountFilter)):items;
    for(const [category,button] of shortcuts)button.setAttribute('aria-pressed',String(filter.value===category));
    const visible=compatible.filter(item=>{
      const offer=offers.get(item.id);
      if(filter.value==='honors')return offer?.lot?.honor;
      if(filter.value==='requisition')return offer?.lot?.required===90;
      if(filter.value==='faction')return offer?.sponsor&&!offer.lot?.honor;
      if(filter.value==='lots')return offer?.lot&&!offer.lot.honor;
      return filter.value==='all'||outfitCategory(item)===filter.value;
    });
    const round=filter.value==='ammunition'&&ammunition[slotAmmo(fit,selection.mountFilter)];
    if(round)view.selectedId=round.id;
    visible.sort((a,b)=>{
      const byName=entries.get(a.id).name.localeCompare(entries.get(b.id).name);
      if(sort.value==='name')return byName;
      return (sort.value==='price-desc'?b.price-a.price:a.price-b.price) || byName;
    });
    host.replaceChildren();
    const emptyAction=[];
    if(!visible.length){
      if(filter.value!=='all'&&compatible.length)emptyAction.push({label:'Clear the category filter · '+compatible.length+(selection.mountFilter?' fit this slot':' items'),onClick:()=>{setCategory('all');list();}});
      emptyAction.push(...(selection.hints?.('dealer')??[]));
    }
    equipmentBrowser(host,{
      source:'dealer',label:'Dealer components',items:visible.map(stockItem),view,card:true,emptyAction,
      emptyText:round?'This dealer does not stock '+round.name+'.':selection.mountFilter?'No dealer stock fits the selected slot'+(filter.value!=='all'?' in this category.':'.'):'No equipment matches these filters.',
      placeholder:'Select a component to see its details and purchase options.',
      inspect:(entry,parts)=>inspect(entry,parts),
    });
  }
  sort.onchange=list;
  filter.onchange=()=>{setCategory(filter.value);list();};
  // Choosing a slot supersedes a category chosen earlier, which used to leave the list empty with no way to tell why.
  selection.refreshMountFilter=category=>{setCategory(category);list();};
  selection.dealerCount=slotId=>items.filter(item=>!offers.get(item.id)?.locked&&compatibleWithOutfitterSlot(fit,pilot,item,slotId)).length;
  list();
}

export function outfitterWorkspace(root,currentPort,pilot,send,selection,warrantControl,consignments,bondedStorage) {
  const workspace=line(root,'div');workspace.className='outfitter-workspace';
  const preview=line(workspace,'div');preview.className='outfitter-training-toggle';preview.setAttribute('role','group');preview.setAttribute('aria-label','Stat view');
  const fittedView=line(preview,'button','As fitted'),trainedView=line(preview,'button','With pilot skills');
  function setTrainingPreview(enabled){selection.trainingPreview=enabled;root.classList.toggle('outfitter-skill-preview',enabled);fittedView.setAttribute('aria-pressed',String(!enabled));trainedView.setAttribute('aria-pressed',String(enabled));}
  fittedView.type=trainedView.type='button';fittedView.onclick=()=>setTrainingPreview(false);trainedView.onclick=()=>setTrainingPreview(true);setTrainingPreview(!!selection.trainingPreview);
  const keepKeys=event=>event.stopPropagation();
  workspace.onkeydown=keepKeys;
  const trackFocus=event=>{
    const target=event.target,tab=target.closest('.outfitter-source-tabs [role="tab"]'),tile=target.closest('.eq-tile'),inspector=target.closest('.eq-inspector'),inspectorAction=target.closest('.eq-inspector [data-action]'),retrofitAction=target.closest('.outfitter-retrofit [data-action]'),serviceAction=target.closest('.service-fits [data-action],.service-fits-toggle');
    selection.focused=tab?{kind:'tab',panel:tab.getAttribute('aria-controls')}:
      tile?{kind:'tile',source:tile.closest('[data-source]')?.dataset.source,itemId:tile.dataset.itemId}:
      inspectorAction?{kind:'inspector',source:inspector?.closest('[data-source]')?.dataset.source,itemId:inspector?.dataset.itemId,action:inspectorAction.dataset.action}:
      retrofitAction?{kind:'retrofit',action:retrofitAction.dataset.action}:
      serviceAction?{kind:'service',action:serviceAction.dataset.action,fitId:serviceAction.dataset.fitId}:selection.focused;
  };
  workspace.onfocusin=trackFocus;
  const fitted=line(workspace,'div');fitted.className='outfitter-fitted';
  // The port desk moves this column under the art and balance, outside the workspace, so it needs its own handlers.
  fitted.onkeydown=keepKeys;fitted.onfocusin=trackFocus;
  const fit=describePilotFit(pilot);
  if(selection.mountFilter&&selection.mountFilter!=='auxiliary'&&!fit.hull.mounts.some(mount=>mount.id===selection.mountFilter))
    Object.assign(selection,slotChoiceView(selection,undefined));
  const retrofit=retrofitSummary(fit,currentPort,pilot);
  let view,slotChip;
  // The ship view's own "Show all equipment" button sits below the slot rows and is often out of view,
  // so the source tabs carry a visible chip, and clicking the selected slot again clears the filter.
  function showSlotChip(){
    if(!slotChip)return;
    const id=selection.mountFilter;slotChip.hidden=!id;
    buttons.get('fitted').hidden=!id||unfitPlan(pilot,fit,id).kind==='empty';
    if(!id)return;
    slotChip.querySelector('span').textContent='Showing outfits for the '+(id==='auxiliary'?'auxiliary interface':id===auxiliaryReactorSlot?'auxiliary reactor bay':id.replaceAll('-',' ')+' slot');
  }
  function applyMountFilter(id){
    const plan=id&&id!==selection.mountFilter?unfitPlan(pilot,fit,id):undefined;
    const next=slotChoiceView(selection,id,plan,fit);
    selection.mountFilter=id=next.mountFilter;view.setFilter(id);showSlotChip();
    bondedStorage?.filterMount(id);
    select(next.source);
    selection.refreshMountFilter?.(next.category);
  }
  function toggleRetrofit(){
    const panel=fitted.querySelector('.outfitter-retrofit');if(!panel)return;
    panel.hidden=!panel.hidden;selection.retrofitOpen=!panel.hidden;view.setRetrofitOpen(!panel.hidden);
    if(!panel.hidden)panel.scrollIntoView({block:'nearest'});
  }
  view=shipView(fitted,{fit,pilot,selection,storage:storageStatus(pilot),retrofit,onSlot:applyMountFilter,onRetrofitToggle:toggleRetrofit,onDrop:(itemId,slotId)=>bondedStorage?.fitFromLocker(itemId,slotId),retrofitOpen:selection.retrofitOpen});
  outfitterRetrofit(fitted,fit,currentPort,pilot,send,warrantControl);
  // Service loadouts opened by a credential permit; drawn only when this hull has any.
  serviceFitsPanel(fitted,{pilot,currentPort,send,warrantControl,selection});
  const retrofitPanel=fitted.querySelector('.outfitter-retrofit');
  if(retrofitPanel)retrofitPanel.hidden=!selection.retrofitOpen;else selection.retrofitOpen=false;
  const tabs=line(workspace,'nav');tabs.className='outfitter-source-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Equipment source');
  slotChip=line(workspace,'div');slotChip.className='outfitter-slot-filter';slotChip.setAttribute('role','status');
  line(slotChip,'span');
  const showAll=line(slotChip,'button','Show all outfits');showAll.type='button';showAll.onclick=()=>applyMountFilter(undefined);
  const dealer=line(workspace,'section');dealer.className='outfitter-source-panel';dealer.id='outfitter-dealer-panel';
  const owned=line(workspace,'section');owned.className='outfitter-source-panel outfitter-owned-panel';owned.id='outfitter-owned-panel';
  const choices=[['dealer','Dealer'],['ship','Ship locker'],['bonded','Bonded Storage'],['fitted','Fitted']];
  const buttons=new Map();
  function select(value,focus=false){
    if(value==='fitted'&&buttons.get('fitted').hidden)value='ship';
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
      const visible=choices.filter(([name])=>!buttons.get(name).hidden);
      const i=visible.findIndex(([name])=>name===selection.source);
      const next=e.key==='Home'?0:e.key==='End'?visible.length-1:(i+(e.key==='ArrowRight'?1:-1)+visible.length)%visible.length;
      select(visible[next][0],true);
    };buttons.set(key,b);
  }
  showSlotChip();
  outfitterCatalog(dealer,currentPort,pilot,send,selection,warrantControl,consignments);
  // Where the matching items are, for an empty list: a button per other source that has some.
  const sourceNames={dealer:['the Dealer','at'],ship:['your locker','in'],bonded:['Bonded Storage','in']};
  selection.hints=current=>{
    const slot=selection.mountFilter;if(!slot)return [];
    const counts={dealer:selection.dealerCount?.(slot)??0,...(bondedStorage?.counts?.(slot)??{ship:0,bonded:0})};
    return Object.keys(sourceNames).filter(key=>key!==current&&counts[key]>0).map(key=>({
      label:'None '+sourceNames[current][1]+' '+sourceNames[current][0]+' · '+counts[key]+' '+sourceNames[key][1]+' '+sourceNames[key][0],
      onClick:()=>select(key,true),
    }));
  };
  bondedStorage?.mountWorkspace(owned,send,warrantControl,source=>selection.hints?.(source)??[]);
  bondedStorage?.filterMount(selection.mountFilter);
  select(choices.some(([key])=>key===selection.source)?selection.source:'ship');
}

const factionNames={earth:'Earth Alliance',ea:'Earth Alliance',minbari:'Minbari Federation',centauri:'Centauri Republic',narn:'Narn Regime',drazi:'Drazi Freehold',vorlon:'Vorlon Empire',shadow:'Shadow service yards'};

function showMagazine(parts,pilot,hangar,send,fit,fitted,warrantControl,labelMount=false){
  const {body,actions}=parts;
  const offer=rearmQuote(pilot,hangar,undefined,fitted.mountId);
  const loaded=mountMagazine(pilot,fit,fitted);
  line(body,'p',fitted.name+' · '+mountName(fitted.mountId)+' · '+loaded+' / '+fitted.rounds+' rounds loaded');
  const carried=pilot.account.ammoReserve?.[fitted.ammo]??0;
  line(body,'p',carried+' matching rounds in reserve');
  if(carried>0 && loaded<fitted.rounds && offer){
    const amount=Math.min(carried,fitted.rounds-loaded);
    const load=line(actions,'button','Load '+amount+' from reserve');load.type='button';load.dataset.action='load-reserve';
    warrantControl(load);
    load.onclick=()=>send({action:'loadReserve',ammoId:fitted.ammo,quantity:amount,mountId:fitted.mountId});
  }
  if(!offer) {
    line(body,'small',loaded>=fitted.rounds?'Magazine full.':'Ammunition is unavailable here.');
    return;
  }
  const form=line(body,'form');form.className='ammo-order';form.id='ammo-order-'+fitted.mountId;
  const label=line(form,'label','Rounds to load');
  const quantity=line(label,'input');
  const start=ammoOrderDefault({free:offer.quantity,unitPrice:offer.unitPrice,credits:pilot.account.credits});
  quantity.type='number';quantity.min='1';quantity.max=String(Math.max(1,start.max));quantity.step='1';quantity.value=start.quantity||'';
  const button=line(actions,'button');button.type='submit';button.dataset.action='buy-ammo';button.setAttribute('form',form.id);
  warrantControl(button);
  const restricted=button.disabled;
  const cost=line(body,'small',numeric(offer.unitPrice)+' cr per round');
  function quote() {
    const result=quantity.validity.valid && quantity.value ? rearmQuote(pilot,hangar,quantity.valueAsNumber,fitted.mountId) : undefined;
    button.textContent=result?'Buy '+result.quantity+' '+(result.quantity===1?'round':'rounds')+' · '+numeric(result.price)+' cr'+(labelMount?' · '+mountName(fitted.mountId):''):'Buy ammunition';
    button.disabled=restricted || !result || pilot.account.credits<result.price;
    button.title=start.quantity?'':start.reason;
    cost.textContent=numeric(offer.unitPrice)+' cr per round'+(!start.quantity?' · '+start.reason:result && pilot.account.credits<result.price?' · Insufficient credits':'');
    return result;
  }
  quantity.oninput=quote;
  form.onsubmit=event=>{
    event.preventDefault();
    const result=quote();
    if(result && !button.disabled)send({action:'rearm',quantity:result.quantity,mountId:fitted.mountId});
  };
  quote();
}
