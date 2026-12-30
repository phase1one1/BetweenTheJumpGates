import {stateKey} from './state-key.js';import {bondedStorageParts} from './port-key.mjs';import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {itemMass} from '../../packages/sim/outfit-storage.mjs';
import {inspectForPilot,inventoryArtwork} from './loot-desk.js';
import {describePilotFit,getFittingOutfit,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {installPlan,slotMount} from './outfitter-install-plan.mjs';
import {fittedPlace} from '../../packages/sim/hardware-inventory.mjs';
import {compatibleWithOutfitterSlot,lockerItems} from './outfitter-fit-filter.mjs';
import {fitReason,oldPartNote,roundsLost,unfitPlan,unfitItemPlan,swapChoices,swapLockerReason} from './outfitter-slot-actions.mjs';
import {cardMount} from './outfit-mount-picker.js';
import {slotRow} from './outfitter-slot-list.mjs';
import {pressHeld} from './press-hold.mjs';
import {installedItem} from '../../packages/sim/loot-items.mjs';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {isCoreSlot} from '../../packages/sim/factory-parts.mjs';
import {slotIcon} from './loadout-map.js';
import equipment from '../../packages/sim/flight-equipment.json' with {type:'json'};
import {stackGroups} from '../../packages/sim/outfit-stacks.mjs';
import {rarityMatches} from './rarity-label.mjs';
import {equipmentBrowser} from './equipment-browser.js';
import {cardModel,tileModel} from './outfit-card-model.mjs';
import {renderOutfitCard} from './outfit-card.js';
import {refusalFrom} from './bonded-refusal.mjs';
import './equipment-browser.css';
import './bonded-storage.css';

const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const node=(parent,tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;parent.append(e);return e;};
export function createBondedStorage({send,release,openTrade}={}){
 const dialog=node(document.body,'dialog');dialog.className='bonded-storage';dialog.setAttribute('aria-label','Bonded Storage');
 const chrome=node(dialog,'div');chrome.className='bonded-chrome';const header=node(chrome,'header'),title=node(header,'div');node(title,'h2','Bonded Storage');const account=node(title,'p');
 const close=node(header,'button','Close');close.type='button';close.onclick=()=>dialog.close();
 const summary=node(chrome,'section');summary.className='bonded-summary';const stats=node(summary,'p');node(summary,'small','1 cr per deposited outfit · Free withdrawal · No rent. Cargo stays aboard.');
 const status=node(summary,'p');status.setAttribute('role','status');const bulk=node(summary,'button','Store all unequipped');bulk.type='button';
 const bulkReason=node(summary,'small');bulkReason.className='bonded-reason';
 const tabs=node(chrome,'nav');tabs.className='bonded-tabs';tabs.setAttribute('aria-label','Inventory location');
 const shipTab=node(tabs,'button','Ship'),bankTab=node(tabs,'button','Bonded');shipTab.type=bankTab.type='button';
 const searchLabel=node(summary,'label','Find outfit '),search=node(searchLabel,'input');search.type='search';search.placeholder='Name or rarity';
 const grid=node(dialog,'div');grid.className='bonded-grid';const ship=node(grid,'section'),bank=node(grid,'section');ship.dataset.source='ship';bank.dataset.source='bonded';
 let tradeModel,pilot,model,pending,seq=0,requestKey,modelVersion=0,tab='ship',confirm,renderKey,workspaceActive=false,workspaceRoot,warrantControl=()=>{},views={ship:{},bonded:{}},refusal,desk={};const listeners=new Set();
 // While docked at an Outfitter: {selection, slot:{open,draw}, ammo(slotId,parent), statView()} from outfitter.js. The slot list draws itself; this module only supplies rows.
 function setTab(value){
  tab=value;dialog.dataset.tab=tab;
  if(chrome.parentElement?.classList.contains('bonded-inline'))chrome.parentElement.dataset.tab=tab;
  shipTab.setAttribute('aria-pressed',String(tab==='ship'));bankTab.setAttribute('aria-pressed',String(tab==='bonded'));
 }
 shipTab.onclick=()=>setTab('ship');bankTab.onclick=()=>setTab('bonded');setTab(tab);
 function quoteKey(state){const a=pilot?.account??{};return JSON.stringify([pilot?.portId,pilot?.loadoutId,pilot?.training?.ranks,a.bondedSummary,a.credits,a.items?.map(item=>item.id),a.hardwareMounts,a.installedItemId,a.localHeat,a.patrons?.compact,a.missionStanding,state?.exchange?.id,state?.exchange?.revision]);}
 let snapshot;
 function refresh(){if(pilot?.docked){requestKey=quoteKey(snapshot);send({action:'view'});}}
 function mutate(order,reportedIds=order.itemIds){if(pending||!pilot?.docked||!model?.available)return;refusal=undefined;pending={seq:++seq,itemIds:reportedIds};send({...order,seq,revision:order.revision??model.revision});render(true);}
 function immediate(button,order,inspectedId){
  button.onclick=event=>{
   if(event.detail>1||button.disabled||!button.isConnected)return;
   mutate(order,inspectedId?[inspectedId]:order.itemIds);
  };
 }
 function review(heading,description,order,buttonText){
  if(pending||confirm?.open)return;const returnFocus=document.activeElement,captured=structuredClone(order);confirm=node(document.body,'dialog');confirm.className='bonded-confirm';node(confirm,'h3',heading);
  node(confirm,'p',description);
  const cancel=node(confirm,'button','Cancel');cancel.type='button';cancel.onclick=()=>confirm.close();const accept=node(confirm,'button',buttonText);accept.type='button';accept.onclick=()=>{mutate(captured);confirm.close();};
  confirm.onclose=()=>{confirm.remove();confirm=undefined;setTimeout(()=>{if(document.querySelector('dialog:modal'))return;if(workspaceActive){const root=workspaceRoot?.closest('.outfitter-workspace'),target=returnFocus?.isConnected&&workspaceRoot?.contains(returnFocus)?returnFocus:root?.querySelector('.outfitter-source-tabs [aria-selected="true"]')||root?.querySelector('.eq-tile');target?.focus({preventScroll:true});}else if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});else if(dialog.open)bulk.focus({preventScroll:true});},0);};confirm.addEventListener('keydown',e=>e.stopPropagation());confirm.showModal();cancel.focus();
 }
 bulk.onclick=()=>{const quote=model?.depositAll;if(!quote?.enabled||pending)return;review('Store '+quote.count+' outfits?','Custody fee: '+fmt.format(quote.feeCr)+' cr total. Only the quoted unequipped outfits will move. Installed equipment and cargo stay aboard.',{action:'deposit',all:true,depositToken:quote.token,expectedCount:quote.count,revision:model.revision},'Store '+quote.count+' · '+fmt.format(quote.feeCr)+' cr');};
 function install(item,source='bonded',preferredMount){
  if(pending||confirm?.open)return;const fit=describePilotFit(pilot),revision=model?.revision;// a part from the locker needs no answer about the storage
  // One click, one prompt: a chosen or unambiguous mount goes straight to the order; the dialog is only the mount picker or the refusal reason.
  const plan=installPlan(fit,item,preferredMount),lockMount=item.outfitId&&slotMount(fit,item.outfitId,preferredMount);
  if(plan.kind==='direct'){if(source==='ship'){desk.send?.({action:'fitItem',itemId:item.id,...(plan.mountId&&{mountId:plan.mountId})});refresh();}else mutate({action:'install',itemIds:[item.id],mountId:plan.mountId,revision});return;}
  confirm=node(document.body,'dialog');confirm.className='bonded-confirm bonded-install';node(confirm,'h3',(source==='ship'?'Fit ':'Withdraw and install ')+inventoryDisplayName(item));const body=node(confirm,'div');let mountId;const buttons=node(confirm,'div');
  const cancel=node(buttons,'button','Cancel');cancel.type='button';cancel.onclick=()=>confirm.close();const accept=node(buttons,'button',source==='ship'?'Fit from ship locker':'Withdraw and install · Free');accept.type='button';
  function draw(preferred){body.replaceChildren();mountId=inspectForPilot(body,item,pilot,{preferred,redraw:draw,lockMount});const preview=item.outfitId&&replacementPreview(fit,item.outfitId,true,mountId);if(preview){if(!preview.fit)node(body,'p',preview.limits.join(' ')||'This mount already has equivalent equipment.');}accept.disabled=!!preview&&!preview.fit;if(source==='ship'){if(accept.nextElementSibling?.classList.contains('warrant-warning'))accept.nextElementSibling.remove();warrantControl(accept);}}
  draw(preferredMount);accept.onclick=()=>{if(source==='ship'){desk.send?.({action:'fitItem',itemId:item.id,...(mountId&&{mountId})});refresh();}else mutate({action:'install',itemIds:[item.id],mountId,revision});confirm.close();};confirm.onclose=()=>{confirm.remove();confirm=undefined;const root=workspaceActive?workspaceRoot:dialog;const tile=root?.querySelector('.eq-tile[data-item-id="'+CSS.escape(item.id)+'"]');(tile||root?.querySelector('.eq-tile'))?.focus({preventScroll:true});};confirm.addEventListener('keydown',e=>e.stopPropagation());confirm.showModal();cancel.focus();
 }
 function sellOffer(item,source){const options=model.options?.[item.id],option=Number.isFinite(options?.unfitSell?.priceCr)?options.unfitSell:options?.sell;return !Number.isFinite(option?.priceCr)?'':option.priceCr?'Sell '+fmt.format(option.priceCr)+' cr':'No sale value';}
 // A part worth nothing can still be got rid of: the same order as a sale, named for what it does.
 const saleLabel=(prefix,price,tag='')=>price?prefix+(prefix?'sell ':'Sell ')+tag+'\u00B7 '+fmt.format(price)+' cr':(prefix?prefix+'scrap':'Scrap')+(tag?' '+tag.trim():'');
 // Decided by the exact item id: 'active' is fitted to this ship, 'parked' to another ship of the fleet.
 const isInstalled=item=>fittedPlace(pilot.account,item.id)==='active';
 function stackSell(units){let total=0;for(const unit of units){const price=model.options?.[unit.id]?.sell?.priceCr;if(!Number.isFinite(price))return undefined;total+=price;}return total;}
 function browserItem(item,source,units=[item]){
  const tile=tileModel(item,{pilot,fit:describePilotFit(pilot)}),installed=source==='ship'&&isInstalled(item),count=units.length,mass=itemMass(item);
  const total=count>1?stackSell(units):undefined;
  return{id:item.id,name:tile.title+(count>1?' \u00D7'+count:''),detail:[tile.type,tile.roll,count>1?fmt.format(mass)+' kg each \u00B7 '+fmt.format(mass*count)+' kg':fmt.format(mass)+' kg'].filter(Boolean).join(' \u00B7 '),value:count>1?(total!==undefined?'Sell all '+fmt.format(total)+' cr':''):sellOffer(item,source),figure:tile.weapon?tile.figure:undefined,rarity:tile.grade,installed,badge:installed?'Fitted':count>1?'Stack of '+count:undefined,art:()=>inventoryArtwork(item),source:item,units};
 }
 // A core slot (drive, reactor, thrusters) is never left empty, so its fitted part has no Unfit. The replacement's own card swaps the two in
 // one order: the old part goes to the ship locker, or is sold or stored.
 function drawSwap(actions,notes,choice,slotId,entryId){
  const fit=describePilotFit(pilot),held=fit.installed.find(part=>part.mountId===slotId),locker=storageStatus(pilot);
  const oldId=pilot.account.hardwareMounts?.[slotId]?.itemId,oldItem=pilot.account.items?.find(item=>item.id===oldId);
  const options=oldItem?model?.options?.[oldItem.id]:model?.stockOptions?.[slotId],sell=options?.swapSell,store=options?.swapDeposit;
  const expectedOutfitId=fit.fit?.find(part=>part.mount===slotId)?.outfit,id=choice.item?.id,revision=model?.revision;
  const moveReason=model?.options?.[id]?.moveReason,full=choice.lockerFull?swapLockerReason(choice,locker.remainingKg,held.name):'';
  const swap=actionButton(actions,'swap','Swap · free',choice.reason||full);
  swap.onclick=event=>{
   if(event.detail>1||swap.disabled||pending)return;
   if(choice.kind==='factory'){desk.send?.({action:'swapFactory',mountId:slotId});refresh();}
   else if(choice.source==='ship'){desk.send?.({action:'fitItem',itemId:id});refresh();}
   else mutate({action:'install',itemIds:[id],revision},[entryId]);
  };
  if(choice.source!=='bonded')warrantControl(swap);
  if(choice.reason||full)node(notes,'small',choice.reason||full).className='bonded-reason';
  else node(notes,'p','The '+held.name+' moves to your ship locker.').className='bonded-note';
  if(!sell||!store)return;
  const fee=store.feeCr,custodyReason=choice.source!=='bonded'&&model.count>=model.capacityItems?'Bonded Storage is full.':model.credits<fee?'You need '+fee+' cr for custody.':'';
  const order={itemIds:id?[id]:[],mountId:slotId,expectedOutfitId,expectedItemId:oldItem?.id??null,expectedShipId:pilot.account.activeShipId??null,revision,...(!id&&{useFactory:true})};
  immediate(actionButton(actions,'swapSell',saleLabel('Swap and ',sell.priceCr).replace(/sell|scrap/,'$& old'),choice.reason||moveReason||sell.reason),{...order,action:'swapSell'},entryId);
  immediate(actionButton(actions,'swapDeposit','Swap and store old · '+fmt.format(fee)+' cr',choice.reason||moveReason||store.reason||custodyReason),{...order,action:'swapDeposit'},entryId);
 }
 function actionButton(parent,action,label,reason){
  const button=node(parent,'button',label);button.type='button';button.dataset.action=action;
  button.disabled=!!pending||!!reason;if(reason)button.title=reason;
  return button;
 }
 function drawUnfitActions(actions,notes,options,order,inspectedId){
  for(const [action,label] of [['unfitSell',saleLabel('Unfit and ',options.unfitSell?.priceCr)],['unfitDeposit','Unfit and store · '+fmt.format(options.unfitDeposit?.feeCr??0)+' cr']]){
   const option=options[action];if(!option)continue;
   const button=actionButton(actions,action,label,option.reason);
   if(!option.enabled&&!notes.querySelector('.bonded-reason'))node(notes,'small',option.reason).className='bonded-reason';
   immediate(button,{...order,action,expectedShipId:pilot.account.activeShipId??null,revision:model.revision},inspectedId);
  }
 }
 function drawRefusal(card,entry){
  if(!refusal||!(refusal.itemIds.includes(entry.id)||entry.units?.some(unit=>refusal.itemIds.includes(unit.id))))return;
  const line=node(card.notes,'small','Refused: '+refusal.text);
  line.className='bonded-reason bonded-refusal';line.setAttribute('role','alert');card.notes.prepend(line);
 }
 function lossNote(notes,slotId,replacementId){
  const lost=roundsLost(pilot,describePilotFit(pilot),slotId,replacementId);
  if(lost){const line=node(notes,'p',lost);line.className='bonded-note oc-loss';line.dataset.warn='true';}
 }
 // The card of a part in the ship locker or Bonded Storage, or fitted to the ship. `slotId` is the slot whose list shows it; in the
 // locker and storage lists there is none, and a weapon's card has the mount picker instead.
 function renderInspector(entry,parts,source,slotId){
  if(entry.stock){renderStockInspector(entry,parts,slotId);return;}
  const item=entry.source,fit=describePilotFit(pilot),options=model?.options?.[item.id]??{},fitted=source==='ship'&&isInstalled(item);
  const cardHost=node(parts.body,'div'),picker=document.createElement('div');
  const fittedMount=fitted&&Object.values(pilot.account.hardwareMounts??{}).find(binding=>binding.itemId===item.id)?.mount;
  const mountId=fittedMount||(slotId?slotId==='auxiliary'?undefined:slotId:!fitted&&item.outfitId?cardMount(picker,fit,item.outfitId,desk.selection??views,parts):undefined);
  const card=renderOutfitCard(cardHost,cardModel(item,{fit,pilot,mountId,installed:fitted,fittedAux:installedItem(pilot)}),{art:()=>inventoryArtwork(item),fieldGuide:import.meta.env.BASE_URL+'outfit-catalog.html',statView:desk.statView?.()});
  const {actions,notes}=card;if(picker.childElementCount)card.slot.append(picker);
  if(fitted){
   if(fittedMount&&isCoreSlot(fittedMount))coreNote(notes);
   else{
    const plan=unfitItemPlan(pilot,item),unfit=actionButton(actions,'store','Unfit \u00B7 move to locker',plan.reason);
    if(plan.reason)node(notes,'small',plan.reason).className='bonded-reason';
    unfit.onclick=()=>{desk.send?.({action:'storeItem',itemId:item.id});refresh();};
    if(fittedMount)lossNote(notes,fittedMount);
    drawUnfitActions(actions,notes,options,{itemIds:[item.id]});
   }
   desk.ammo?.(fittedMount,card.slot);
   drawRefusal(card,entry);return;
  }
  const choice=slotId&&isCoreSlot(slotId)&&swapChoices(pilot,fit,slotId,model?.items??[]).find(row=>row.item?.id===item.id);
  if(choice){drawSwap(actions,notes,choice,slotId,entry.id);drawRefusal(card,entry);return;}
  if(slotId&&slotId!=='auxiliary'){
   const old=oldPartNote(pilot,fit,slotId);
   if(old){const note=node(notes,'p',old.text);note.className='bonded-note';if(!old.kept)note.dataset.warn='true';}
   lossNote(notes,slotId,item.outfitId);
  }
  for(const action of source==='ship'?['install','deposit','sell']:['install','withdraw','sell']){
   const local=action==='install'&&(source==='ship'||mountId&&options.install?.enabled)?fitReason(pilot,item,mountId,source):'';
   const option=action==='install'&&(source==='ship'||local)?{enabled:!local,reason:local}:options[action];if(!option)continue;
   // A stack of identical regular items gets "1" and "all (N)" buttons; the single unit sold or moved is the last, so the stack's tile id stays put.
   const stack=action!=='install'&&entry.units?.length>1?entry.units:undefined;
   const variants=stack?[{units:[stack[stack.length-1]],tag:'1 '},{units:stack,tag:'all ('+stack.length+') '}]:[{units:[item],tag:''}];
   for(const {units,tag} of variants){
   const n=units.length;
   const price=action==='sell'?stackSell(units)??option.priceCr:undefined,fee=(option.feeCr??1)*n;
   const blocked=action==='install'?(option.enabled?undefined:option):units.map(unit=>model?.options?.[unit.id]?.[action]??{enabled:false}).find(quote=>!quote.enabled);
   const batchReason=n>1&&action==='deposit'?(n>(model.capacityItems-model.count)?'This stack does not fit in Bonded Storage.':fee>model.credits?'You need '+fee+' cr for custody.':''):'';
   const reason=blocked?(blocked.reason||'This action is unavailable.'):batchReason;
   const label=action==='deposit'?'Store '+tag+'\u00B7 '+fmt.format(fee)+' cr':action==='sell'?(Number.isFinite(price)?saleLabel('',price,tag):'Sell unavailable'):action==='withdraw'?'Withdraw '+tag+'\u00B7 free':/^Too heavy/.test(reason)?'Too heavy to install':'Install \u00B7 free';
   const button=actionButton(actions,action,label,reason);if(tag)button.dataset.count=n===1?'one':'all';if(action==='install'&&source==='ship')warrantControl(button);
   if(reason&&!notes.querySelector('.bonded-reason'))node(notes,'small',reason).className='bonded-reason';
   if(action==='install')button.onclick=()=>install(item,source,mountId);
   else immediate(button,{action,itemIds:units.map(unit=>unit.id),...(action==='sell'&&{source}),revision:model?.revision});
   }
  }
  drawRefusal(card,entry);
 }
 const coreNote=notes=>{node(notes,'p','Can\u2019t be empty: choose a replacement.').className='bonded-note oc-core-note';};
 // Everything the slot list shows from the pilot's own gear: the fitted part, matching parts in the ship locker and in Bonded Storage, and
 // the hull's own part when it could come back. `key` changes when the storage view does.
 function slotRows(slotId){
  if(!pilot?.account)return{fitted:[],locker:[],bonded:[],factory:[]};
  const fit=describePilotFit(pilot),fittedAux=installedItem(pilot),plan=unfitPlan(pilot,fit,slotId),fits=item=>compatibleWithOutfitterSlot(fit,pilot,item,slotId);
  const row=(id,item,more,inspect,art)=>({id,...slotRow(item,{fit,pilot,slotId,fittedAux,...more}),art,inspect});
  const owned=(group,source,fitted)=>{
   const [item]=group.items,entry={id:item.id,source:item,units:group.items};
   const made=row(item.id,item,{fitted,own:!fitted,priceCr:getFittingOutfit(item.outfitId)?.price??0},(_,parts)=>renderInspector(entry,parts,source,slotId),()=>inventoryArtwork(item));
   return group.items.length>1?{...made,name:made.name+' \u00D7'+group.items.length}:made;
  };
  const list=(items,source)=>stackGroups(items,()=>false).map(group=>owned(group,source,false));
  const item=plan.itemId&&pilot.account.items?.find(entry=>entry.id===plan.itemId),stock=!item&&plan.kind!=='empty'&&fit.installed.find(entry=>entry.mountId===slotId);
  const fitted=item?[owned({items:[item]},'ship',true)]:[];
  if(stock){
   const entry={id:'fitted-stock:'+slotId,stock:{plan,installed:stock}};
   fitted.push(row(entry.id,{id:stock.id,outfitId:stock.id,name:stock.name},{fitted:true},(_,parts)=>renderInspector(entry,parts,'ship',slotId),()=>slotIcon({id:stock.id,design:equipment.outfits[stock.id],name:stock.name})));
  }
  const factory=swapChoices(pilot,fit,slotId,model?.items??[]).filter(choice=>choice.kind==='factory').map(choice=>{
   const id='factory-part:'+slotId,part={id:choice.outfitId,outfitId:choice.outfitId,name:choice.name},art=()=>slotIcon({id:part.id,design:equipment.outfits[part.id],name:part.name});
   return row(id,part,{price:'Free'},(_,parts)=>{
    const card=renderOutfitCard(node(parts.body,'div'),cardModel(part,{fit,pilot,mountId:slotId}),{art,statView:desk.statView?.()});
    node(card.notes,'p','The part this ship was built with.').className='bonded-note';
    drawSwap(card.actions,card.notes,choice,slotId,id);drawRefusal(card,{id});
   },art);
  });
  // An item the last storage view does not know yet (just unfitted) is listed at once; its Store and Sell buttons follow with the view.
  const aboard=(pilot.account.items??[]).filter(entry=>!fittedPlace(pilot.account,entry.id)&&(model?.options?.[entry.id]?.source??'ship')==='ship');
  const aboardIds=new Set(aboard.map(entry=>entry.id)),loose=aboard.filter(fits),held=item?.outfitId??stock?.id;
  return{fitted,locker:list(loose,'ship'),bonded:list((model?.items??[]).filter(entry=>!aboardIds.has(entry.id)&&!fittedPlace(pilot.account,entry.id)&&fits(entry)),'bonded'),factory,
   fittedKey:(item?.id??'')+'|'+(stock?.id??item?.outfitId??''),sameInLocker:held&&!loose.length&&aboard.some(entry=>entry.outfitId===held)?item?.name??stock.name:undefined};
 }
 // What the slot list redraws on, besides the pilot's account: the quotes it shows, an order in progress, a refusal.
 const slotKey=()=>({storage:[!!pilot,model?.available,model?.revision,model?.options,model?.stockOptions,model?.count],pending:!!pending,refusalText:refusal&&[refusal.text,refusal.itemIds]});
 const receiptText=()=>model?.receipt?.message??(typeof model?.receipt==='string'?model.receipt:'')??'';
 function render(force=false){
  if(!dialog.open&&!workspaceActive||!force&&pressHeld())return;account.textContent=(pilot?.name??'Pilot')+' · '+fmt.format(model?.credits??pilot?.account?.credits??0)+' cr';const ready=!!model?.available&&!!pilot?.docked;
  stats.textContent=ready?'Ship locker '+fmt.format(model.shipLocker.usedKg)+' / '+fmt.format(model.shipLocker.capacityKg)+' kg · Bonded '+(model.count??model.items.length)+' / '+(model.capacityItems??500)+' outfits':'';
  status.textContent=pending?'Saving storage change…':receiptText();if(!ready)status.textContent=model?.reason??(pilot?.docked?'Loading station custody…':'Land at a port to access Bonded Storage.');
  bulk.disabled=!ready||!!pending||!model?.depositAll?.enabled;bulk.textContent=model?.depositAll?.count?'Store all '+model.depositAll.count+' · '+fmt.format(model.depositAll.feeCr)+' cr':'Store all unequipped';bulk.title=model?.depositAll?.reason??'';
  bulkReason.textContent=ready&&!model?.depositAll?.enabled&&model?.depositAll?.count?model.depositAll.reason??'':'';bulkReason.hidden=!bulkReason.textContent;
  const key=stateKey(bondedStorageParts({ready,modelVersion,pilot,search:search.value,pending,refusalText:refusal?.text}));if(!force&&key===renderKey)return;renderKey=key;
   if(workspaceActive&&desk.slot?.open()){desk.slot.draw(force);return;}
   const focused=document.activeElement,focusId=focused?.closest('[data-item-id]')?.dataset.itemId,focusAction=focused?.dataset.action,scroll=(workspaceActive?ownedScroll():dialog).scrollTop;
  ship.replaceChildren();bank.replaceChildren();node(ship,'h3','Aboard your ship');node(bank,'h3','Station custody');if(!ready)return;
  const query=search.value.trim().toLowerCase(),match=item=>!query||inventoryDisplayName(item).toLowerCase().includes(query)||rarityMatches(item.rarity,query);
   drawSource(ship,lockerItems(pilot.account,model.options).filter(match),'ship',query?'No matching outfits in the locker.':'No loose outfits in the locker.');
   drawSource(bank,model.items.filter(match),'bonded',query?'No matching outfits in custody.':'Nothing in custody yet.');
  if(openTrade){const trade=node(bank,'button','Trade outfits with another pilot');trade.type='button';trade.onclick=()=>{dialog.close();openTrade();};}
   const restoreTarget=focusId&&focusAction&&(workspaceActive?workspaceRoot:dialog).querySelector('[data-item-id="'+CSS.escape(focusId)+'"][data-action="'+CSS.escape(focusAction)+'"], [data-item-id="'+CSS.escape(focusId)+'"] [data-action="'+CSS.escape(focusAction)+'"]');
   if(restoreTarget)restoreTarget.focus({preventScroll:true});else if(workspaceActive&&focusId&&focusAction&&!document.querySelector('dialog:modal'))workspaceRoot?.closest('.outfitter-workspace')?.querySelector('.outfitter-source-tabs [aria-selected="true"]')?.focus({preventScroll:true});
   (workspaceActive?ownedScroll():dialog).scrollTop=scroll;
 }
 function ownedScroll(){return grid;}
 // A part that came with the ship and is not an item of its own yet.
 function renderStockInspector(entry,parts,slotId){
  const {plan,installed}=entry.stock,fit=describePilotFit(pilot),design=equipment.outfits[installed.id];
  const card=renderOutfitCard(node(parts.body,'div'),cardModel({id:installed.id,outfitId:installed.id,name:installed.name},{fit,pilot,mountId:installed.mountId,installed:true}),{art:()=>slotIcon({id:installed.id,design,name:installed.name}),fieldGuide:import.meta.env.BASE_URL+'outfit-catalog.html',statView:desk.statView?.()}),{notes}=card;
  const origin=()=>{node(notes,'p','Came with the ship.').className='bonded-note';};
  if(plan.kind!=='factory')origin();
  if(plan.kind==='core')coreNote(notes);
  else if(plan.kind!=='factory')node(notes,'p','Choose a replacement to change it.').className='bonded-note';
  else{
   lossNote(notes,plan.mountId);
   const unfit=actionButton(card.actions,'unfit','Unfit \u00B7 move to locker',plan.reason),options=model?.stockOptions?.[plan.mountId];
   if(plan.enabled)unfit.onclick=()=>{desk.send?.({action:'storeFactory',mountId:plan.mountId});refresh();};
   else node(notes,'p',plan.reason).className='bonded-reason';
   if(options?.outfitId===installed.id)drawUnfitActions(card.actions,notes,options,{mountId:plan.mountId,expectedOutfitId:installed.id,expectedItemId:null,itemIds:[]},entry.id);
   origin();
  }
  desk.ammo?.(slotId,card.slot);
  drawRefusal(card,entry);
 }
 function dragStart(item,event){
  event.dataTransfer.setData('text/plain',item.id);event.dataTransfer.effectAllowed='move';
  document.dispatchEvent(new CustomEvent('b5-locker-drag',{detail:{item,active:true}}));
 }
 function drawSource(section,items,source,emptyText){
  const all=stackGroups(items,()=>false).map(group=>browserItem(group.items[0],source,group.items));
  equipmentBrowser(section,{source,label:source==='ship'?'Ship locker equipment':'Bonded Storage equipment',items:all,view:views[source],emptyText,card:true,
   placeholder:'Select an item to see its details and actions.',inspect:(entry,parts)=>renderInspector(entry,parts,source)});
  if(source!=='ship')return;
  wireDrag(section);
 }
 // Locker parts can be dragged onto a ship slot; Install on the card is the keyboard path.
 function wireDrag(section){
  for(const tile of section.querySelectorAll('.eq-tile')){
   const item=pilot?.account.items?.find(entry=>entry.id===tile.dataset.itemId);
   if(!item||fittedPlace(pilot.account,item.id))continue;
   tile.draggable=true;tile.title='Drag onto a ship slot to install, or select and choose Install';
   tile.addEventListener('dragstart',event=>dragStart(item,event));
   tile.addEventListener('dragend',()=>document.dispatchEvent(new CustomEvent('b5-locker-drag',{detail:{item,active:false}})));
  }
 }
 search.oninput=()=>render();dialog.addEventListener('keydown',e=>e.stopPropagation());
 return{open(source='ship'){if(workspaceActive){workspaceActive=false;workspaceRoot=undefined;dialog.append(chrome,grid);close.hidden=false;}release?.();setTab(source);if(!dialog.open)dialog.showModal();refresh();render(true);},// `next`: {send,warrant,pilot,selection,slot,ammo,statView}, see `desk` above.
 mountWorkspace(parent,next){desk=next;if(next.pilot&&next.pilot.id===pilot?.id)pilot=next.pilot;workspaceActive=true;workspaceRoot=parent;warrantControl=next.warrant??(()=>{});dialog.close();close.hidden=true;parent.replaceChildren();parent.classList.add('bonded-storage','bonded-inline');parent.append(chrome,grid);refresh();render(true);},
 slotRows,slotKey,wireDrag,status(){return pending?'Saving storage change\u2026':receiptText();},selectSource(source){setTab(source);render(true);},fitFromLocker(itemId,slotId){const item=pilot?.account?.items?.find(entry=>entry.id===itemId);if(item&&!pending)install(item,'ship',slotId==='auxiliary'?undefined:slotId);},close(){dialog.close();confirm?.close();},isOpen(){return dialog.open;},reset(){dialog.close();confirm?.close();confirm=undefined;tradeModel=undefined;pilot=snapshot=model=pending=requestKey=renderKey=undefined;seq=0;modelVersion++;views={ship:{},bonded:{}};search.value='';ship.replaceChildren();bank.replaceChildren();for(const fn of listeners)fn(undefined);},refresh,view(){return model;},requestTrade(){if(pilot)send({action:'tradeView'});},tradeView(){return tradeModel;},receiveTrade(next){tradeModel=next;for(const fn of listeners)fn(model);},
  perform(order){if(!pilot?.docked||!model?.available)return false;if(order.action==='install'){const item=(order.source==='bonded'?model.items:pilot.account.items??[]).find(entry=>entry.id===order.itemId);if(item){install(item,order.source==='bonded'?'bonded':'ship',order.mountId);return true;}}mutate({...order,revision:model.revision});return true;},
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},receive(next){if(!pilot?.account)return;if(!model)refusal=undefined;if(pending&&next.requestSeq===pending.seq){refusal=refusalFrom(next,pending);pending=undefined;}seq=Math.max(seq,next.lastSeq??0);if(!model||next.revision>=model.revision||!next.available){model=next;modelVersion++;}render();for(const fn of listeners)fn(model);},update(next,p){snapshot=next;const changed=pilot?.id!==p?.id;pilot=p;if(changed){model=undefined;pending=undefined;seq=0;requestKey=undefined;renderKey=undefined;views={ship:{},bonded:{}};}if((dialog.open||workspaceActive)&&pilot?.docked&&requestKey!==quoteKey(next))refresh();if(!pilot?.docked)confirm?.close();render();}};
}
