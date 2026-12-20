// Boarding loot screen. Same parts as the Outfitter: the tile grid (equipment-browser.js), the stat card (outfit-card.js)
// and the capacity bars of the ship view. Hover previews an item on the card, a click or the arrow keys select it.
// boarding-loot-model.mjs decides what everything says; the orders sent to the host are unchanged.
import {lootTileSignature} from './port-key.mjs';
import {noteRedraw} from './redraw-watch.js';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {hardwareInstalled} from '../../packages/sim/hardware-inventory.mjs';
import {canJettisonStoredItem} from '../../packages/sim/property-protection.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {lootAvailable} from '../../packages/sim/boarding-loot.mjs';
import {ammunition} from '../../packages/sim/flight-content.mjs';
import {ammoReserveLimit} from '../../packages/sim/boarding-ammo.mjs';
import {inventoryArtwork} from './loot-desk.js';
import {equipmentTile} from './equipment-browser.js';
import {renderOutfitCard} from './outfit-card.js';
import {massBar} from './ship-view-layout.mjs';
import {cargoState,columnsOf,fmt,lootCardModel,lootTile,moveSelection,settleSelection,shownEntry,takeAllPreview,takeState,twoPress} from './boarding-loot-model.mjs';
import './equipment-browser.css';
import './outfitter-ship-view.css';
import './boarding-loot.css';
const make=(parent,tag,text,className)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;parent.append(node);return node;};
const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const goodOf=id=>commodities.goods[id]||{name:'Ore',hold:1};
const CONFIRM_MS=4000;
export function createBoardingLoot(send,release){
 const dialog=make(document.body,'dialog','','boarding-loot');
 let state,pilot,target,chosen,layoutTarget,view,ctx,cardSignature='',armTimer,rebuilt=false;
 const seen=new Set(),ui={selected:undefined,hovered:undefined,previous:[]},confirm=twoPress(),tiles=new Map(),cargoRows=new Map(),ammoRows=new Map();
 const button=(parent,label,action,className)=>{const node=make(parent,'button',label,className);node.type='button';node.onclick=action;return node;};
 function open(id){chosen=id;ui.selected=ui.hovered=undefined;confirm.reset();release();if(!dialog.open)dialog.showModal();}
 function layout(){
  dialog.replaceChildren();tiles.clear();cargoRows.clear();ammoRows.clear();cardSignature='';ui.previous=[];layoutTarget=target.id;
  const heading=make(dialog,'div','','boarding-loot-heading');make(heading,'h2','Aboard '+target.name);
  const close=button(heading,'Close · Esc',()=>dialog.close());close.setAttribute('aria-keyshortcuts','Escape');
  const receipt=make(dialog,'p');receipt.setAttribute('aria-live','polite');
  const main=make(dialog,'div','','bl-main');
  const prize=make(main,'section','','bl-prize');
  const prizeHead=make(prize,'div','','bl-head');make(prizeHead,'h3','Prize hold');
  const takeAll=button(prizeHead,'Take all that fits',()=>send({action:'takeLoot',allThatFits:true,targetId:target.id,revision:target.lootManifest.revision}),'bl-take-all');takeAll.dataset.control='take-all';
  const preview=make(prize,'small','','bl-preview');
  make(prize,'small','Cargo and ammunition are shared with your wing. Your outfit roll is reserved for you.','bl-note');
  const ready=make(prize,'p','Approach within 100 m of the hull at 12 m/s or slower to transfer.','boarding-warning');
  const cargo=make(prize,'div','','bl-cargo'),cargoNote=make(prize,'p','','boarding-warning bl-cargo-note');
  const ammoGroup=make(prize,'div');const ammoTitle=make(ammoGroup,'h4','Ammunition');const ammo=make(ammoGroup,'div','','bl-cargo');
  const prizeGrid=grid(prize,'Prize hold outfits');
  const empty=make(prize,'p','No loot remains for your pilot.','bl-empty');
  const card=make(main,'aside','','bl-card');card.setAttribute('aria-label','Item stats');card.setAttribute('aria-live','polite');
  const bar=make(card,'div','','bl-card-bar');button(bar,'Back to loot',()=>{dialog.dataset.cardOpen='false';},'bl-card-close');
  const cardBody=make(card,'div','','bl-card-body');
  const own=make(main,'section','','bl-own');
  make(own,'h3','Your ship');
  const bars=make(own,'div','','ship-bars');
  const locker=meter(bars,'locker'),hold=meter(bars,'hold');
  const ownGrid=grid(own,'Your salvage locker and cargo hold');
  const ownEmpty=make(own,'p','Nothing loose aboard.','bl-empty');
  make(own,'small','Loose outfits use the salvage locker. Cargo uses separate hold units. Installed equipment has its own fitting limits.','bl-note');
  make(dialog,'p','Leave remaining loot aboard and return later. Destroying the ship destroys what remains.');
  const leave=button(dialog,'Leave remaining aboard · Esc',()=>dialog.close(),'boarding-leave');leave.setAttribute('aria-keyshortcuts','Escape');
  view={close,receipt,ready,takeAll,preview,cargo,cargoNote,ammo,ammoTitle,prizeGrid,empty,card,cardBody,locker,hold,ownGrid,ownEmpty};
  dialog.dataset.cardOpen='false';
 }
 function grid(parent,label){
  const browser=make(parent,'div','','eq-browser'),node=make(browser,'div','','eq-grid bl-grid');
  node.setAttribute('role','listbox');node.setAttribute('aria-label',label);
  node.onkeydown=event=>gridKey(node,event);
  return node;
 }
 function meter(parent,name){
  const element=make(parent,'div','','ship-bar');element.dataset.bar=name;
  const label=make(element,'span','','ship-bar-label'),track=make(element,'span','','ship-bar-track');track.setAttribute('role','img');
  return {element,label,track,fill:make(track,'span','','ship-bar-fill')};
 }
 function setMeter(m,name,used,capacity,unit,extra=''){
  const {percent,over}=massBar(used,capacity);
  m.element.dataset.over=over?'true':'false';
  setText(m.label,name+' '+fmt(used)+' / '+fmt(capacity)+' '+unit+(over?' · over':extra));
  m.track.setAttribute('aria-label',name+' '+fmt(used)+' of '+fmt(capacity)+' '+unit);
  m.fill.style.width=percent+'%';
 }
 const allKeys=()=>[...view.prizeGrid.children,...view.ownGrid.children].filter(el=>el.classList.contains('eq-tile')).map(el=>el.dataset.itemId);
 function select(key,{focus=false,openCard=false}={}){
  if(ui.selected!==key){confirm.reset();clearTimeout(armTimer);}
  ui.selected=key;if(openCard)dialog.dataset.cardOpen='true';
  paintSelection();refreshCard();
  if(focus)tiles.get(key)?.element.focus({preventScroll:false});
 }
 function paintSelection(){
  for(const gridNode of [view.prizeGrid,view.ownGrid]){
   const els=[...gridNode.children].filter(el=>el.classList.contains('eq-tile'));
   const stop=els.find(el=>el.dataset.itemId===ui.selected)??els[0];
   for(const el of els){el.setAttribute('aria-selected',String(el.dataset.itemId===ui.selected));el.tabIndex=el===stop?0:-1;}
  }
 }
 function gridKey(gridNode,event){
  const els=[...gridNode.children].filter(el=>el.classList.contains('eq-tile'));
  if(event.key==='Enter'){
   const entry=tiles.get(event.target.dataset?.itemId);if(!entry||entry.side!=='prize'||entry.kind!=='item')return;
   event.preventDefault();takeItem(entry);return;
  }
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)||!els.length)return;
  event.preventDefault();
  const next=moveSelection(els.map(el=>el.dataset.itemId),ui.selected,event.key,columnsOf(els.map(el=>el.offsetTop)));
  if(next)select(next,{focus:true});
 }
 function takeItem(entry){
  if(!ctx||!takeState(entry.item,ctx).enabled)return;
  send({action:'takeLoot',targetId:target.id,revision:target.lootManifest.revision,itemId:entry.item.id});
 }
 // Tiles ------------------------------------------------------------------------------------------------------------
 function syncTiles(gridNode,side,entries){
  const live=new Set(),keys=[];
  for(const [index,entry] of entries.entries()){
   const key=entry.key;live.add(key);keys.push(key);
   let held=tiles.get(key);
   if(!held||held.signature!==entry.signature){
    const tile=entry.tile(),art=entry.art;
    rebuilt=true;
    const element=equipmentTile(document.createDocumentFragment(),{...tile,id:key,art},{tag:'div'});
    element.onclick=()=>select(key,{openCard:true});
    element.onpointerenter=()=>{ui.hovered=key;refreshCard();};
    element.onpointerleave=()=>{if(ui.hovered===key){ui.hovered=undefined;refreshCard();}};
    if(held)held.element.replaceWith(element);
    held={key,element,signature:entry.signature,side,kind:entry.kind,item:entry.item,commodityId:entry.commodityId,quantity:entry.quantity};
    tiles.set(key,held);
   }else Object.assign(held,{item:entry.item,quantity:entry.quantity});
   if(gridNode.children[index]!==held.element)gridNode.insertBefore(held.element,gridNode.children[index]??null);
  }
  for(const [key,held] of tiles)if(held.side===side&&!live.has(key)){held.element.remove();tiles.delete(key);}
  return keys;
 }
 // Cargo row of the prize hold ---------------------------------------------------------------------------------------
 function syncCargo(entries,context){
  const live=new Set();let anyFull=false;
  for(const [index,entry] of entries.entries()){
   const id=entry.commodityId;live.add(id);let row=cargoRows.get(id);
   if(!row){
    const element=make(document.createDocumentFragment(),'div','','boarding-loot-row');const good=goodOf(id);
    make(element,'strong',good.name);const detail=make(element,'small');
    const input=make(element,'input');input.type='number';input.min='1';input.value='1';input.setAttribute('aria-label','Quantity of '+good.name);
    const take=button(element,'Take',()=>send({action:'takeLoot',targetId:target.id,revision:target.lootManifest.revision,commodityId:id,quantity:Number(input.value)}));take.dataset.control='cargo-'+id;
    const warning=make(element,'small','','boarding-warning');
    row={element,detail,input,take,warning,good,entry};input.oninput=()=>updateCargo(row,row.entry,ctx);
    cargoRows.set(id,row);
   }
   row.entry=entry;if(updateCargo(row,entry,context).full)anyFull=true;
   if(view.cargo.children[index]!==row.element)view.cargo.insertBefore(row.element,view.cargo.children[index]??null);
  }
  for(const [id,row] of cargoRows)if(!live.has(id)){row.element.remove();cargoRows.delete(id);}
  setText(view.cargoNote,anyFull?'Cargo hold full — jettison cargo to make room.':'');view.cargoNote.hidden=!anyFull;
 }
 function updateCargo(row,entry,context){
  const state=cargoState(entry,row.good,{ready:context.ready,holdUsed:context.holdUsed,capacity:pilot.cargoCapacity,quantity:row.input.valueAsNumber});
  setText(row.detail,entry.quantity+' aboard · '+row.good.hold+' hold units each');
  row.input.max=String(Math.max(1,state.max));row.take.disabled=!state.enabled;
  // A full hold is said once for the whole cargo block, not on every row.
  setText(row.warning,state.full?'':state.note);row.warning.hidden=!row.warning.textContent;
  return state;
 }
 function syncAmmo(entries,ready){
  const live=new Set();
  for(const [index,entry] of entries.entries()){
   const id=entry.ammoId,round=ammunition[id];if(!round)continue;live.add(id);let row=ammoRows.get(id);
   if(!row){
    const element=make(document.createDocumentFragment(),'div','','boarding-loot-row');make(element,'strong',round.name);
    const detail=make(element,'small'),input=make(element,'input');input.type='number';input.min='1';input.value='1';input.setAttribute('aria-label','Rounds of '+round.name);
    const take=button(element,'Take',()=>send({action:'takeLoot',targetId:target.id,revision:target.lootManifest.revision,ammoId:id,quantity:Number(input.value)}));
    row={element,detail,input,take};ammoRows.set(id,row);input.oninput=()=>syncAmmo((target.lootManifest.ammo??[]).filter(item=>item.quantity>0),ctx.ready);
   }
   const held=pilot.account.ammoReserve?.[id]??0,max=Math.max(0,Math.min(entry.quantity,ammoReserveLimit(id)-held));
   setText(row.detail,entry.quantity+' aboard · '+held+' in your reserve'+(max?'':' · reserve full'));
   row.input.max=String(Math.max(1,max));row.take.disabled=!ready||!Number.isSafeInteger(row.input.valueAsNumber)||row.input.valueAsNumber<1||row.input.valueAsNumber>max;
   if(view.ammo.children[index]!==row.element)view.ammo.insertBefore(row.element,view.ammo.children[index]??null);
  }
  for(const [id,row] of ammoRows)if(!live.has(id)){row.element.remove();ammoRows.delete(id);}
 }
 // Stat card ----------------------------------------------------------------------------------------------------------
 function cargoCardModel(entry){
  const good=goodOf(entry.commodityId);
  return {id:'c:'+entry.commodityId,name:good.name,grade:'regular',gradeLabel:'Common',installed:false,type:'Cargo',slot:'',massKg:0,massText:good.hold+' hold unit'+(good.hold===1?'':'s')+' each',boostLabel:'',
   stats:[{key:'aboard',label:'Aboard',num:String(entry.quantity),unit:'',decimals:0}],boosts:[],props:[],reqs:[],about:{rows:[]}};
 }
 function refreshCard(){if(view&&ctx)drawCard();}
 function drawCard(){
  const keys=allKeys(),shown=shownEntry(keys,{selected:ui.selected,hovered:ui.hovered}),entry=shown.key&&tiles.get(shown.key);
  const signature=JSON.stringify([shown,entry&&[entry.signature,entry.quantity],ctx.ready,Math.round(ctx.storage.remainingKg*10),confirm.armed,pilot.account.installedItemId]);
  if(signature===cardSignature)return;cardSignature=signature;
  const focusedAction=view.cardBody.contains(document.activeElement)?document.activeElement.dataset.control:undefined;
  view.cardBody.replaceChildren();
  if(!entry){make(view.cardBody,'p','Hover an item to see its stats. Click it, or use the arrow keys, to select it.','bl-placeholder');return;}
  const card=entry.kind==='cargo'?renderOutfitCard(view.cardBody,cargoCardModel(entry),{about:false}):
   renderOutfitCard(view.cardBody,lootCardModel(entry.item,pilot),{art:()=>inventoryArtwork(entry.item)});
  if(shown.preview){make(card.foot,'span','Click to select · Enter takes it','bl-hint');return;}
  const reason=make(view.cardBody,'div','','bl-reason');reason.setAttribute('role','status');
  const actions=card.actions;
  if(entry.side==='prize'&&entry.kind==='item'){
   const taking=takeState(entry.item,ctx);
   const take=button(actions,'Take outfit',()=>takeItem(entry));take.dataset.control='item-'+entry.item.id;take.disabled=!taking.enabled;
   button(actions,'Leave it',()=>leaveIt(entry.key)).dataset.control='leave-'+entry.item.id;
   setText(reason,taking.enabled?'':taking.reason);if(!taking.enabled)take.setAttribute('aria-describedby',reasonId(reason));
  }else if(entry.side==='own'){
   const isItem=entry.kind==='item',id=isItem?entry.item.id:entry.commodityId;
   const allowed=isItem?canJettisonStoredItem(pilot,entry.item)&&!(pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds):!(pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds);
   const armed=confirm.armed===entry.key;
   const drop=button(actions,armed?'Press again to jettison':isItem?'Jettison':'Jettison one',()=>jettison(entry));
   drop.dataset.control=(isItem?'drop-item-':'drop-')+id;drop.disabled=!allowed;if(armed)drop.dataset.armed='true';
   setText(reason,!allowed?'This item cannot be jettisoned.':armed?'Releases it beside your ship. You or another pilot can recover it while the supplies remain in this system.':'');
  }
  reason.hidden=!reason.textContent;
  if(focusedAction){const again=view.cardBody.querySelector('[data-control="'+CSS.escape(focusedAction)+'"]');if(again&&!again.disabled)again.focus({preventScroll:true});}
 }
 let reasonSerial=0;
 const reasonId=node=>node.id||(node.id='bl-reason-'+(++reasonSerial));
 function leaveIt(key){
  const keys=[...view.prizeGrid.children].filter(el=>el.classList.contains('eq-tile')).map(el=>el.dataset.itemId),at=keys.indexOf(key);
  dialog.dataset.cardOpen='false';
  const next=keys[at+1]??keys[at-1];
  select(next&&next!==key?next:key,{focus:true});
 }
 function jettison(entry){
  const isItem=entry.kind==='item';
  if(!confirm.press(entry.key)){clearTimeout(armTimer);armTimer=setTimeout(()=>{confirm.reset();refreshCard();},CONFIRM_MS);refreshCard();return;}
  clearTimeout(armTimer);
  send({action:'jettison',...(isItem?{itemId:entry.item.id}:{commodityId:entry.commodityId,quantity:1})});
  refreshCard();
 }
 // Whole screen ---------------------------------------------------------------------------------------------------------
 function render(){
  target=[...state.targets,...state.traffic].find(ship=>ship.id===chosen);if(!target?.lootManifest||pilot.docked||pilot.jump){if(dialog.open)dialog.close();return;}
  if(layoutTarget!==target.id)layout();
  const focused=document.activeElement,wasInside=dialog.contains(focused),scroll=dialog.scrollTop;
  const ready=lootAvailable(pilot,target),storage=storageStatus(pilot),holdUsed=occupiedHold(pilot.account);
  ctx={ready,storage,holdUsed};
  const receipt=pilot.account.receipt||'Credits are paid on boarding. Unclaimed cargo, ammunition and outfits remain aboard this ship.';
  setText(view.receipt,receipt);view.ready.hidden=ready;view.receipt.classList.toggle('prize-crew',/Prize crew:/.test(receipt)); // G'Kar's Last Watch: the extra roll line is gold
  setMeter(view.locker,'Salvage locker',storage.usedKg,storage.capacityKg,'kg',' · '+fmt(storage.remainingKg)+' kg free');
  if(storage.overKg>0)setText(view.locker.label,'Salvage locker '+fmt(storage.usedKg)+' / '+fmt(storage.capacityKg)+' kg · over by '+fmt(storage.overKg)+' kg. Existing items are safe.');
  setMeter(view.hold,'Cargo hold',holdUsed,pilot.cargoCapacity,'units',' · '+fmt(Math.max(0,pilot.cargoCapacity-holdUsed))+' free');
  const cargo=target.lootManifest.cargo.filter(item=>item.quantity>0),items=target.lootManifest.items;
  const ammo=(target.lootManifest.ammo??[]).filter(item=>item.quantity>0);view.ammoTitle.hidden=!ammo.length;syncAmmo(ammo,ready);
  syncCargo(cargo,ctx);
  const preview=takeAllPreview(items,cargo,{ready,storage,holdUsed,capacity:pilot.cargoCapacity,goods:commodities.goods,ammo,reserve:pilot.account.ammoReserve});
  view.takeAll.disabled=!preview.enabled;setText(view.preview,preview.text);
  const signatureOf=item=>lootTileSignature(item,pilot);
  const itemEntry=(item,side)=>({key:(side==='prize'?'p:':'o:')+item.id,kind:'item',item,signature:signatureOf(item),tile:()=>lootTile(item,pilot),art:()=>inventoryArtwork(item)});
  const prizeKeys=syncTiles(view.prizeGrid,'prize',items.map(item=>itemEntry(item,'prize')));
  view.empty.hidden=!!items.length||!!cargo.length||!!ammo.length;
  const ownCargo=[{commodityId:'pressure-seals',quantity:pilot.account.crates},{commodityId:'ore',quantity:pilot.account.ore},...Object.entries(pilot.account.commodityCargo||{}).map(([commodityId,quantity])=>({commodityId,quantity}))].filter(c=>c.quantity>0);
  const ownItems=(pilot.account.items||[]).filter(item=>item&&item.category!=='certificate'&&item.id!==pilot.account.installedItemId&&!hardwareInstalled(pilot.account,item.id));
  const cargoEntry=entry=>{
   const good=goodOf(entry.commodityId);
   return {key:'c:'+entry.commodityId,kind:'cargo',commodityId:entry.commodityId,quantity:entry.quantity,signature:JSON.stringify(['cargo',entry.commodityId,entry.quantity]),
    tile:()=>({name:good.name,detail:entry.quantity+' aboard',value:fmt(entry.quantity*good.hold)+' hold units',rarity:'regular'}),
    art:()=>{const glyph=document.createElement('span');glyph.className='bl-cargo-art';glyph.textContent='×'+entry.quantity;return glyph;}};
  };
  const ownKeys=syncTiles(view.ownGrid,'own',[...ownItems.map(item=>itemEntry(item,'own')),...ownCargo.map(cargoEntry)]);
  view.ownEmpty.hidden=!!ownKeys.length;
  const keys=[...prizeKeys,...ownKeys];
  ui.selected=settleSelection(keys,ui.selected,ui.previous);ui.previous=keys;
  if(ui.hovered&&!keys.includes(ui.hovered))ui.hovered=undefined;
  paintSelection();drawCard();
  if(rebuilt){rebuilt=false;noteRedraw('loot-screen');}// one report per render that rebuilt tiles, not one per tile
  dialog.scrollTop=scroll;
  if(wasInside&&!focused.isConnected)(tiles.get(ui.selected)?.element??view.close).focus({preventScroll:true});
 }
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 dialog.addEventListener('close',()=>{confirm.reset();clearTimeout(armTimer);});
 return{open,update(next,p){state=next;pilot=p;if(!pilot)return;for(const ship of[...state.targets,...state.traffic])if(ship.lootManifest&&!seen.has(ship.id)&&ship.boardingState==='plundered'&&ship.kind!=='salvage'&&lootAvailable(pilot,ship)){seen.add(ship.id);open(ship.id);}if(dialog.open)render();}};
}
