import {stateKey} from './state-key.js';import {bondedStorageParts} from './port-key.mjs';import {inventoryDisplayName} from '../../packages/sim/catalog-presentation.mjs';
import {itemMass} from '../../packages/sim/outfit-storage.mjs';
import {inspectForPilot,inventoryArtwork} from './loot-desk.js';
import {describePilotFit,getFittingOutfit,replacementPreview,selectableOutfitMounts} from '../../packages/sim/flight-content.mjs';
import {installPlan} from './outfitter-install-plan.mjs';
import {hardwareInstalled,fittedPlace} from '../../packages/sim/hardware-inventory.mjs';
import {storageItemReason} from '../../packages/sim/property-protection.mjs';
import {storageChangeAllowed} from '../../packages/sim/outfit-storage.mjs';
import {compatibleWithOutfitterSlot,lockerItems} from './outfitter-fit-filter.mjs';
import {unfitPlan,unfitItemPlan,swapChoices,swapLockerReason} from './outfitter-slot-actions.mjs';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {isCoreSlot} from '../../packages/sim/factory-parts.mjs';
import {slotIcon} from './loadout-map.js';
import equipment from '../../packages/sim/flight-equipment.json' with {type:'json'};
import {stackGroups} from '../../packages/sim/outfit-stacks.mjs';
import {describeCatalogItem} from '../../packages/sim/catalog-presentation.mjs';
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
 let tradeModel,pilot,model,pending,seq=0,requestKey,modelVersion=0,tab='ship',confirm,renderKey,workspaceActive=false,workspaceRoot,portFit,warrantControl=()=>{},views={ship:{},bonded:{}},mountFilter,refusal;let emptyHints;const listeners=new Set();
 function setTab(value){
  tab=value;
  const panel=tab==='fitted'?'ship':tab;
  dialog.dataset.tab=panel;
  if(chrome.parentElement?.classList.contains('bonded-inline'))chrome.parentElement.dataset.tab=panel;
  shipTab.setAttribute('aria-pressed',String(panel==='ship'));bankTab.setAttribute('aria-pressed',String(panel==='bonded'));
  searchLabel.hidden=tab==='fitted';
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
  if(pending||confirm?.open)return;const returnFocus=document.activeElement,captured=typeof order==='function'?order:structuredClone(order);confirm=node(document.body,'dialog');confirm.className='bonded-confirm';node(confirm,'h3',heading);
  // `description` may be several lines (Swap shows the mass change); `order` may be a function for orders that go through the port (plain Swap).
  for(const line of String(description).split('\n'))node(confirm,'p',line);
  const cancel=node(confirm,'button','Cancel');cancel.type='button';cancel.onclick=()=>confirm.close();const accept=node(confirm,'button',buttonText);accept.type='button';accept.onclick=()=>{if(typeof captured==='function')captured();else mutate(captured);confirm.close();};
  confirm.onclose=()=>{confirm.remove();confirm=undefined;setTimeout(()=>{if(document.querySelector('dialog:modal'))return;if(workspaceActive){const root=workspaceRoot?.closest('.outfitter-workspace'),target=returnFocus?.isConnected&&workspaceRoot?.contains(returnFocus)?returnFocus:root?.querySelector('.outfitter-source-tabs [aria-selected="true"]')||root?.querySelector('.eq-tile');target?.focus({preventScroll:true});}else if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});else if(dialog.open)bulk.focus({preventScroll:true});},0);};confirm.addEventListener('keydown',e=>e.stopPropagation());confirm.showModal();cancel.focus();
 }
 bulk.onclick=()=>{const quote=model?.depositAll;if(!quote?.enabled||pending)return;review('Store '+quote.count+' outfits?','Custody fee: '+fmt.format(quote.feeCr)+' cr total. Only the quoted unequipped outfits will move. Installed equipment and cargo stay aboard.',{action:'deposit',all:true,depositToken:quote.token,expectedCount:quote.count,revision:model.revision},'Store '+quote.count+' · '+fmt.format(quote.feeCr)+' cr');};
 function install(item,source='bonded',preferredMount){
  if(pending||confirm?.open)return;const fit=describePilotFit(pilot),revision=model.revision;
  // One click, one prompt: a chosen or unambiguous mount goes straight to the order; the dialog is only the mount picker or the refusal reason.
  const plan=installPlan(fit,item,preferredMount);
  if(plan.kind==='direct'){if(source==='ship'){portFit?.({action:'fitItem',itemId:item.id,...(plan.mountId&&{mountId:plan.mountId})});refresh();}else mutate({action:'install',itemIds:[item.id],mountId:plan.mountId,revision});return;}
  confirm=node(document.body,'dialog');confirm.className='bonded-confirm bonded-install';node(confirm,'h3',(source==='ship'?'Fit ':'Withdraw and install ')+inventoryDisplayName(item));const body=node(confirm,'div');let mountId;const buttons=node(confirm,'div');
  const cancel=node(buttons,'button','Cancel');cancel.type='button';cancel.onclick=()=>confirm.close();const accept=node(buttons,'button',source==='ship'?'Fit from ship locker':'Withdraw and install · Free');accept.type='button';
  function draw(preferred){body.replaceChildren();mountId=inspectForPilot(body,item,pilot,{preferred,redraw:draw});const preview=item.outfitId&&replacementPreview(fit,item.outfitId,true,mountId);if(preview){if(!preview.fit)node(body,'p',preview.limits.join(' ')||'This mount already has equivalent equipment.');}accept.disabled=!!preview&&!preview.fit;if(source==='ship'){if(accept.nextElementSibling?.classList.contains('warrant-warning'))accept.nextElementSibling.remove();warrantControl(accept);}}
  draw(preferredMount);accept.onclick=()=>{if(source==='ship'){portFit?.({action:'fitItem',itemId:item.id,...(mountId&&{mountId})});refresh();}else mutate({action:'install',itemIds:[item.id],mountId,revision});confirm.close();};confirm.onclose=()=>{confirm.remove();confirm=undefined;const root=workspaceActive?workspaceRoot:dialog;const tile=root?.querySelector('.eq-tile[data-item-id="'+CSS.escape(item.id)+'"]');(tile||root?.querySelector('.eq-tile'))?.focus({preventScroll:true});};confirm.addEventListener('keydown',e=>e.stopPropagation());confirm.showModal();cancel.focus();
 }
 function fitReason(item){
  if(!['hardware','weapon','outfit'].includes(item.template)&&!['weapon','outfit'].includes(item.category))return 'This item cannot be fitted.';
  const stored=storageItemReason(pilot,item,'ship',false);if(stored)return stored;
  if(item.permit&&pilot.account.patrons?.compact!==item.permit)return 'The compact for this equipment is required.';
  if(!item.outfitId)return '';
  const current=describePilotFit(pilot);let compatible=false,capacity=false;
  for(const mountId of [undefined,...selectableOutfitMounts(current,getFittingOutfit(item.outfitId)).map(m=>m.id)]){
   const preview=replacementPreview(current,item.outfitId,true,mountId);if(!preview.fit)continue;compatible=true;
   const changed=preview.fit.fit?.find(entry=>entry.outfit===item.outfitId&&current.fit?.find(old=>old.mount===entry.mount)?.outfit!==entry.outfit);if(!changed)continue;
   const hardwareMounts={...(pilot.account.hardwareMounts??{}),[changed.mount]:{itemId:item.id,mount:changed.mount}};
   if(storageChangeAllowed(pilot,{...pilot.account,hardwareMounts},preview.fit))capacity=true;
  }
  return capacity?'':compatible?'The resulting salvage locker is full; free space for the replaced outfit first.':'No compatible mount fits this outfit on the active hull.';
 }
 function sellOffer(item,source){const options=model.options?.[item.id],option=Number.isFinite(options?.unfitSell?.priceCr)?options.unfitSell:options?.sell;return Number.isFinite(option?.priceCr)?'Sell '+fmt.format(option.priceCr)+' cr':'';}
 // Decided by the exact item id: 'active' is fitted to this ship, 'parked' to another ship of the fleet.
 const isInstalled=item=>fittedPlace(pilot.account,item.id)==='active';
 const isFitted=item=>fittedPlace(pilot.account,item.id)!=='';
 function stackSell(units){let total=0;for(const unit of units){const price=model.options?.[unit.id]?.sell?.priceCr;if(!Number.isFinite(price))return undefined;total+=price;}return total;}
 function browserItem(item,source,units=[item]){
  const tile=tileModel(item),installed=source==='ship'&&isInstalled(item),count=units.length,mass=itemMass(item);
  const total=count>1?stackSell(units):undefined;
  return{id:item.id,name:tile.title+(count>1?' \u00D7'+count:''),detail:[tile.type,tile.roll,count>1?fmt.format(mass)+' kg each \u00B7 '+fmt.format(mass*count)+' kg':fmt.format(mass)+' kg'].filter(Boolean).join(' \u00B7 '),value:count>1?(total!==undefined?'Sell all '+fmt.format(total)+' cr':''):sellOffer(item,source),rarity:tile.grade,installed,badge:installed?'Installed':count>1?'Stack of '+count:undefined,art:()=>inventoryArtwork(item),source:item,units};
 }
 // Swap: a core slot (drive, reactor, thrusters) is never left empty, so Unfit is replaced by one atomic order that fits the chosen
 // replacement and sends the old part to the ship locker (or sells or stores it in the same order). Mass shown is the net fit.
 function drawSwap(parent,slotId,oldItem,oldName){
  const fit=describePilotFit(pilot),choices=swapChoices(pilot,fit,slotId,model?.items??[]);
  if(!choices.length)return;
  const section=node(parent,'div'),locker=storageStatus(pilot),slot=slotId.replaceAll('-',' ');
  const stock=model.stockOptions?.[slotId],options=oldItem?model.options?.[oldItem.id]:stock;
  const expectedOutfitId=fit.fit?.find(part=>part.mount===slotId)?.outfit,expectedItemId=oldItem?.id??null;
  section.className='oc-swap';node(section,'h4','Swap · replace this '+slot);
  const sell=options?.swapSell,store=options?.swapDeposit;
  for(const choice of choices){
   const row=node(section,'div'),after=choice.preview?.fit?.massKg;row.className='oc-swap-row';row.dataset.outfit=choice.outfitId;
   node(row,'span',choice.name+(choice.source==='bonded'?' (Bonded)':choice.source==='factory'?' (factory part)':'')+(Number.isFinite(after)?' · fitted '+fmt.format(fit.massKg)+' → '+fmt.format(after)+' kg':'')).className='oc-swap-name';
   const lockerReason=choice.lockerFull?swapLockerReason(choice,locker.remainingKg,oldName):'';
   const moveReason=model.options?.[choice.item?.id]?.moveReason;
   const label='Swap for '+choice.name,button=actionButton(row,'swap',label,choice.reason||lockerReason,choice.outfitId);
   const id=choice.item?.id,revision=model.revision;
   button.onclick=()=>{
    const lockerAfter=locker.usedKg+choice.lockerKg,lines=['Fit '+choice.name+' in the '+slot+' slot.',oldName+' goes to your ship locker.'];
    if(Number.isFinite(after))lines.push('Fitted mass '+fmt.format(fit.massKg)+' → '+fmt.format(after)+' kg of '+fmt.format(fit.hull.outfitMassKg)+' kg.');
    lines.push('Ship locker '+fmt.format(locker.usedKg)+' → '+fmt.format(Math.max(0,lockerAfter))+' kg of '+fmt.format(locker.capacityKg)+' kg.');
    const run=choice.kind==='factory'?()=>{portFit?.({action:'swapFactory',mountId:slotId});refresh();}:choice.source==='ship'?()=>{portFit?.({action:'fitItem',itemId:id});refresh();}:{action:'install',itemIds:[id],revision};
    review('Swap '+oldName+' for '+choice.name+'?',lines.join('\n'),run,label);
   };
   if(sell&&store){
    const fee=store.feeCr,bankFull=choice.source!=='bonded'&&model.count>=model.capacityItems;
    const custodyReason=bankFull?'Bonded Storage is full.':model.credits<fee?'You need '+fee+' cr for custody.':'';
    const order={itemIds:id?[id]:[],mountId:slotId,expectedOutfitId,expectedItemId,expectedShipId:pilot.account.activeShipId??null,revision,...(!id&&{useFactory:true})};
    const inspectedId=oldItem?.id??'fitted-stock:'+slotId;
    immediate(actionButton(row,'swapSell','Swap and sell old · '+fmt.format(sell.priceCr)+' cr',choice.reason||moveReason||sell.reason,choice.outfitId),{...order,action:'swapSell'},inspectedId);
    immediate(actionButton(row,'swapDeposit','Swap and store old · '+fmt.format(fee)+' cr',choice.reason||moveReason||store.reason||custodyReason,choice.outfitId),{...order,action:'swapDeposit'},inspectedId);
   }
  }
 }
 function actionButton(parent,action,label,reason,outfitId){
  const button=node(parent,'button',label);button.type='button';button.dataset.action=action;
  button.disabled=!!pending||!!reason;if(reason)button.title=reason;if(outfitId)button.dataset.outfit=outfitId;
  return button;
 }
 function drawUnfitActions(actions,notes,options,order,inspectedId){
  for(const [action,label,value] of [['unfitSell','Unfit and sell',options.unfitSell?.priceCr],['unfitDeposit','Unfit and store',options.unfitDeposit?.feeCr]]){
   const option=options[action];if(!option)continue;
   const button=actionButton(actions,action,label+' · '+fmt.format(value)+' cr',option.reason);
   if(!option.enabled&&!notes.querySelector('.bonded-reason'))node(notes,'small',option.reason).className='bonded-reason';
   immediate(button,{...order,action,expectedShipId:pilot.account.activeShipId??null,revision:model.revision},inspectedId);
  }
 }
 function drawRefusal(actions,entry){
  if(!refusal||!(refusal.itemIds.includes(entry.id)||entry.units?.some(unit=>refusal.itemIds.includes(unit.id))))return;
  const line=node(actions.parentElement,'small','Refused: '+refusal.text);
  line.className='bonded-reason bonded-refusal';line.setAttribute('role','alert');actions.after(line);
 }
 function renderInspector(entry,parts,source){
  if(entry.stock){renderStockInspector(entry,parts);return;}
  const item=entry.source,fit=describePilotFit(pilot);
  const options=model.options?.[item.id]??{};const activeHardware=source==='ship'&&item.template==='hardware'&&isInstalled(item),activeAux=source==='ship'&&pilot.account.installedItemId===item.id;
  const cardHost=node(parts.body,'div'),notes=node(parts.body,'div');notes.className='oc-extra';
  const card=renderOutfitCard(cardHost,cardModel(item,{fit,pilot,mountId:activeHardware?Object.values(pilot.account.hardwareMounts??{}).find(binding=>binding.itemId===item.id)?.mount:mountFilter,installed:activeHardware||activeAux}),{art:()=>inventoryArtwork(item),fieldGuide:import.meta.env.BASE_URL+'outfit-catalog.html'});
  const actions=card.actions;
  let canUnfit=false;
  if(activeHardware||activeAux){const unfit=unfitItemPlan(pilot,item);canUnfit=unfit.enabled;const button=node(actions,'button','Unfit \u00B7 move to locker');button.type='button';button.dataset.action='store';if(!unfit.enabled){node(notes,'small',unfit.reason).className='bonded-reason';button.title=unfit.reason;}button.disabled=!!pending||!!hardwareInstalled(pilot.account,item.id)&&!Object.values(pilot.account.hardwareMounts??{}).some(binding=>binding.itemId===item.id&&describePilotFit(pilot).hull.mounts.some(mount=>mount.id===binding.mount));button.disabled=button.disabled||!unfit.enabled;button.onclick=()=>{portFit?.({action:'storeItem',itemId:item.id});refresh();};
   const coreMount=Object.values(pilot.account.hardwareMounts??{}).find(binding=>binding.itemId===item.id)?.mount;
   if(coreMount&&isCoreSlot(coreMount))drawSwap(notes,coreMount,item,item.name);
   else drawUnfitActions(actions,notes,options,{itemIds:[item.id]});
  }
  const orderActions=source==='ship'?['install','deposit','sell']:['withdraw','install','sell'];
  for(const action of orderActions){const installReason=source==='ship'&&action==='install'?fitReason(item):'';const option=options[action]??(source==='ship'&&action==='install'?{enabled:!installReason,reason:installReason}:undefined);if(!option||source==='ship'&&action==='install'&&(activeHardware||activeAux))continue;
   if(source==='ship'&&(action==='deposit'||action==='sell')&&options.unfitSell)continue; // fitted: "Unfit and sell / store" replace the disabled plain buttons
   // A stack of identical regular items gets "1" and "all (N)" buttons; the single unit sold or moved is the last, so the stack's tile id stays put.
   const stack=action!=='install'&&entry.units?.length>1&&!activeHardware&&!activeAux?entry.units:undefined;
   const variants=stack?[{units:[stack[stack.length-1]],tag:'1'},{units:stack,tag:'all ('+stack.length+')'}]:[{units:[item],tag:''}];
   for(const {units,tag} of variants){
   const n=units.length;
   const price=action==='sell'?stackSell(units)??option.priceCr:undefined,fee=(option.feeCr??1)*n;
   const blocked=action==='install'?(option.enabled?undefined:option):units.map(unit=>model.options?.[unit.id]?.[action]??{enabled:false}).find(quote=>!quote.enabled);
   const batchReason=n>1&&action==='deposit'?(n>(model.capacityItems-model.count)?'This stack does not fit in Bonded Storage.':fee>model.credits?'You need '+fee+' cr for custody.':''):'';
   const mountedBlock=source==='ship'&&(activeHardware||activeAux);
   const reason=mountedBlock?'Unfit this item first.':blocked?(blocked.reason||'This action is unavailable.'):batchReason;
   const label=action==='deposit'?'Store '+(tag?tag+' ':'')+'\u00B7 '+fmt.format(fee)+' cr':action==='sell'?(Number.isFinite(price)?'Sell '+(tag?tag+' ':'')+'\u00B7 '+fmt.format(price)+' cr':'Sell unavailable'):action==='withdraw'?'Withdraw '+(tag?tag+' ':'')+'\u00B7 Free':'Install\u2026';
   const button=actionButton(actions,action,label,reason);if(tag)button.dataset.count=tag==='1'?'one':'all';if(action==='install'&&source==='ship')warrantControl(button);
   if(mountedBlock){button.title='Unfit this item first.';if(canUnfit&&!notes.querySelector('.bonded-mounted-note'))node(notes,'small','Fitted to your ship. Unfit it to the locker first, or use Unfit and sell / Unfit and store.').className='bonded-note bonded-mounted-note';}
   else if(reason&&!notes.querySelector('.bonded-reason'))node(notes,'small',reason).className='bonded-reason';
   if(action==='install')button.onclick=()=>install(item,source,mountFilter&&mountFilter!=='auxiliary'?mountFilter:undefined);
   else immediate(button,{action,itemIds:units.map(unit=>unit.id),...(action==='sell'&&{source}),revision:model.revision});
   }
  }
  drawRefusal(actions,entry);
 }
 function render(force=false){
  if(!dialog.open&&!workspaceActive)return;account.textContent=(pilot?.name??'Pilot')+' · '+fmt.format(model?.credits??pilot?.account?.credits??0)+' cr';const ready=!!model?.available&&!!pilot?.docked;
  stats.textContent=ready?'Ship locker '+fmt.format(model.shipLocker.usedKg)+' / '+fmt.format(model.shipLocker.capacityKg)+' kg · Bonded '+(model.count??model.items.length)+' / '+(model.capacityItems??500)+' outfits':'';
  status.textContent=pending?'Saving storage change…':model?.receipt?.message??(typeof model?.receipt==='string'?model.receipt:'')??'';if(!ready)status.textContent=model?.reason??(pilot?.docked?'Loading station custody…':'Land at a port to access Bonded Storage.');
  bulk.disabled=!ready||!!pending||!model?.depositAll?.enabled;bulk.textContent=model?.depositAll?.count?'Store all '+model.depositAll.count+' · '+fmt.format(model.depositAll.feeCr)+' cr':'Store all unequipped';bulk.title=model?.depositAll?.reason??'';
  bulkReason.textContent=ready&&!model?.depositAll?.enabled&&model?.depositAll?.count?model.depositAll.reason??'':'';bulkReason.hidden=!bulkReason.textContent;
  const key=stateKey(bondedStorageParts({ready,modelVersion,pilot,search:search.value,pending,refusalText:refusal?.text}));if(!force&&key===renderKey)return;renderKey=key;
   const focused=document.activeElement,focusId=focused?.closest('[data-item-id]')?.dataset.itemId,focusAction=focused?.dataset.action,scroll=(workspaceActive?ownedScroll():dialog).scrollTop;
  ship.replaceChildren();bank.replaceChildren();node(ship,'h3','Aboard your ship');node(bank,'h3','Station custody');if(!ready)return;
  const query=search.value.trim().toLowerCase(),match=item=>!query||inventoryDisplayName(item).toLowerCase().includes(query)||rarityMatches(item.rarity,query);
   const fit=describePilotFit(pilot),slotMatch=item=>!mountFilter||compatibleWithOutfitterSlot(fit,pilot,item,mountFilter);
   const stored=model.items.filter(item=>match(item)&&slotMatch(item));
   if(workspaceActive&&tab==='fitted'&&mountFilter){
    const plan=unfitPlan(pilot,fit,mountFilter);
    const item=plan.itemId&&pilot.account.items?.find(entry=>entry.id===plan.itemId);
    ship.querySelector('h3').textContent='Fitted to this ship';
    drawSource(ship,item?[item]:[],'ship','Nothing fitted here.',stockEntries(fit),{selectedId:plan.itemId??'fitted-stock:'+mountFilter});
   }else{
    const aboard=lockerItems(pilot.account,model.options).filter(item=>match(item)&&slotMatch(item));
    drawSource(ship,aboard,'ship',query?'No matching outfits in the locker.':mountFilter?'No loose equipment fits the selected slot.':'No loose outfits in the locker.');
   }
   drawSource(bank,stored,'bonded',query?'No matching outfits in custody.':mountFilter?'No bonded equipment fits the selected slot.':'Nothing in custody yet.');
  if(openTrade){const trade=node(bank,'button','Trade outfits with another pilot');trade.type='button';trade.onclick=()=>{dialog.close();openTrade();};}
   const restoreTarget=focusId&&focusAction&&(workspaceActive?workspaceRoot:dialog).querySelector('[data-item-id="'+CSS.escape(focusId)+'"][data-action="'+CSS.escape(focusAction)+'"], [data-item-id="'+CSS.escape(focusId)+'"] [data-action="'+CSS.escape(focusAction)+'"]');
   if(restoreTarget)restoreTarget.focus({preventScroll:true});else if(workspaceActive&&focusId&&focusAction&&!document.querySelector('dialog:modal'))workspaceRoot?.closest('.outfitter-workspace')?.querySelector('.outfitter-source-tabs [aria-selected="true"]')?.focus({preventScroll:true});
   (workspaceActive?ownedScroll():dialog).scrollTop=scroll;
 }
 function ownedScroll(){return grid;}
 function stockEntries(fit){
  if(!mountFilter||mountFilter==='auxiliary')return[];
  const plan=unfitPlan(pilot,fit,mountFilter);if(plan.kind!=='stock'&&plan.kind!=='factory'&&!(plan.kind==='core'&&!plan.itemId))return[];
  const installed=fit.installed.find(entry=>entry.mountId===mountFilter),design=equipment.outfits[installed.id];
  const tile=tileModel({id:installed.id,outfitId:installed.id,name:installed.name});
  return[{id:'fitted-stock:'+mountFilter,name:tile.title,detail:'Installed \u00B7 '+mountFilter.replaceAll('-',' '),value:plan.kind==='factory'?'Hull-issued':plan.kind==='core'?'Core system':'Factory fit',badge:'Installed',installed:true,rarity:'regular',stock:{plan,design,installed},art:()=>slotIcon({id:installed.id,design,name:installed.name})}];
 }
 function renderStockInspector(entry,parts){
  const {plan,design,installed}=entry.stock,fit=describePilotFit(pilot);
  const cardHost=node(parts.body,'div'),notes=node(parts.body,'div');notes.className='oc-extra';
  const card=renderOutfitCard(cardHost,cardModel({id:installed.id,outfitId:installed.id,name:installed.name},{fit,pilot,mountId:installed.mountId,installed:true}),{art:()=>slotIcon({id:installed.id,design,name:installed.name}),fieldGuide:import.meta.env.BASE_URL+'outfit-catalog.html'});
  const unfit=node(card.actions,'button','Unfit \u00B7 move to locker');unfit.type='button';unfit.dataset.action='unfit';unfit.disabled=!plan.enabled||!!pending;
  if(plan.kind==='factory'){
    if(plan.enabled){unfit.onclick=()=>{portFit?.({action:'storeFactory',mountId:plan.mountId});refresh();};
      node(notes,'p','Unfitting leaves this hardpoint empty. The weapon uses '+fmt.format(plan.massKg)+' kg in the ship locker.').className='bonded-note';}
    else node(notes,'p',plan.reason).className='bonded-reason';
    const options=model.stockOptions?.[plan.mountId];
    if(options?.outfitId===installed.id)drawUnfitActions(card.actions,notes,options,{mountId:plan.mountId,expectedOutfitId:installed.id,expectedItemId:null,itemIds:[]},entry.id);
  }else{node(notes,'p',plan.reason).className=plan.kind==='core'?'bonded-reason oc-core-note':'bonded-note';unfit.title=plan.reason;if(plan.kind==='core')drawSwap(notes,plan.mountId,undefined,installed.name);}
  drawRefusal(card.actions,entry);
 }
 function dragStart(item,event){
  event.dataTransfer.setData('text/plain',item.id);event.dataTransfer.effectAllowed='move';
  document.dispatchEvent(new CustomEvent('b5-locker-drag',{detail:{item,active:true}}));
 }
 function drawSource(section,items,source,emptyText,extra=[],fittedView){
  const all=[...extra,...stackGroups(items,item=>source==='ship'&&isFitted(item)).map(group=>browserItem(group.items[0],source,group.items))];
  equipmentBrowser(section,{source,label:fittedView?'Fitted equipment':source==='ship'?'Ship locker equipment':'Bonded Storage equipment',items:all,view:fittedView??views[source],emptyText,card:true,emptyAction:all.length?[]:(emptyHints?.(source)??[]),
   placeholder:'Select an item to see its details and actions.',inspect:(entry,parts)=>renderInspector(entry,parts,source)});
  if(source!=='ship')return;
  // Locker items can be dragged onto a ship slot; Install… in the inspector is the keyboard path.
  for(const tile of section.querySelectorAll('.eq-tile')){
   const item=pilot.account.items?.find(entry=>entry.id===tile.dataset.itemId);
   if(!item||hardwareInstalled(pilot.account,item.id)||pilot.account.installedItemId===item.id)continue;
   tile.draggable=true;tile.title='Drag onto a ship slot to install, or select and choose Install…';
   tile.addEventListener('dragstart',event=>dragStart(item,event));
   tile.addEventListener('dragend',()=>document.dispatchEvent(new CustomEvent('b5-locker-drag',{detail:{item,active:false}})));
  }
 }
 search.oninput=()=>render();dialog.addEventListener('keydown',e=>e.stopPropagation());
 return{open(source='ship'){if(workspaceActive){workspaceActive=false;workspaceRoot=undefined;dialog.append(chrome,grid);close.hidden=false;}release?.();mountFilter=undefined;setTab(source);if(!dialog.open)dialog.showModal();refresh();render(true);},counts(slotId){if(!pilot?.account||!model?.items)return{ship:0,bonded:0};const fit=describePilotFit(pilot),fits=item=>compatibleWithOutfitterSlot(fit,pilot,item,slotId);return{ship:(pilot.account.items??[]).filter(item=>model.options?.[item.id]?.source==='ship'&&fits(item)).length,bonded:model.items.filter(fits).length};},mountWorkspace(parent,fitOrder,checkWarrant,hints){emptyHints=hints;workspaceActive=true;workspaceRoot=parent;portFit=fitOrder;warrantControl=checkWarrant??(()=>{});dialog.close();close.hidden=true;parent.replaceChildren();parent.classList.add('bonded-storage','bonded-inline');parent.append(chrome,grid);refresh();render(true);return()=>{workspaceActive=false;workspaceRoot=undefined;dialog.append(chrome,grid);close.hidden=false;};},selectSource(source){setTab(source);render(true);},filterMount(slotId){mountFilter=slotId;render(true);},fitFromLocker(itemId,slotId){const item=pilot?.account?.items?.find(entry=>entry.id===itemId);if(item&&!pending)install(item,'ship',slotId==='auxiliary'?undefined:slotId);},close(){dialog.close();confirm?.close();},isOpen(){return dialog.open;},reset(){dialog.close();confirm?.close();confirm=undefined;tradeModel=undefined;pilot=snapshot=model=pending=requestKey=renderKey=undefined;seq=0;modelVersion++;views={ship:{},bonded:{}};mountFilter=undefined;search.value='';ship.replaceChildren();bank.replaceChildren();for(const fn of listeners)fn(undefined);},refresh,view(){return model;},requestTrade(){if(pilot)send({action:'tradeView'});},tradeView(){return tradeModel;},receiveTrade(next){tradeModel=next;for(const fn of listeners)fn(model);},
  perform(order){if(!pilot?.docked||!model?.available)return false;if(order.action==='install'){const item=(order.source==='bonded'?model.items:pilot.account.items??[]).find(entry=>entry.id===order.itemId);if(item){install(item,order.source==='bonded'?'bonded':'ship',order.mountId);return true;}}mutate({...order,revision:model.revision});return true;},
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},receive(next){if(!pilot?.account)return;if(!model)refusal=undefined;if(pending&&next.requestSeq===pending.seq){refusal=refusalFrom(next,pending);pending=undefined;}seq=Math.max(seq,next.lastSeq??0);if(!model||next.revision>=model.revision||!next.available){model=next;modelVersion++;}render();for(const fn of listeners)fn(model);},update(next,p){snapshot=next;const changed=pilot?.id!==p?.id;pilot=p;if(changed){model=undefined;pending=undefined;seq=0;requestKey=undefined;renderKey=undefined;views={ship:{},bonded:{}};mountFilter=undefined;}if((dialog.open||workspaceActive)&&pilot?.docked&&requestKey!==quoteKey(next))refresh();if(!pilot?.docked)confirm?.close();render();}};
}
