import {createHash} from 'node:crypto';
import {allItems} from './systems-stock.mjs';
import {getFittingOutfit,resolvePilotLoadoutSafe as resolvePilotLoadout,replacementPreview,selectableOutfitMounts} from './flight-content.mjs';
import {hardwareInstalled,fittedPlace,hardwareGrades} from './hardware-inventory.mjs';
import {isCoreSlot} from './factory-parts.mjs';
import {buybackBasis} from './item-affixes.mjs';
import {storageItemReason,canTradeStoredItem} from './property-protection.mjs';
import {storageStatus,storageChangeAllowed,canStore,itemMass} from './outfit-storage.mjs';
import {emptyBondedStorage,readBondedStorage,validBondedStorage,bondedStorageConfig as config} from './bonded-storage-state.mjs';
import {portById} from './port-services.mjs';
import {authorizedLocation} from './location-access.mjs';
import {shipShopOrder,stocked,testHangar,coreSlotRefusal,previewFactoryItem} from './ship-shop.mjs';
import {effectiveMissionStock} from './war-economy.mjs';
import {inventoryOrder} from './loot-items.mjs';
import {sameStack} from './outfit-stacks.mjs';

const bases=new Map(allItems.map(item=>[item.id,item]));
const unfitAction=new Set(['unfitSell','unfitDeposit']);
const swapAction=new Set(['swapSell','swapDeposit']);
const allowedAction=new Set(['deposit','withdraw','install','sell',...unfitAction,...swapAction]);
const enabled=(reason='',extra={})=>({enabled:!reason,reason,...extra});
const find=(account,id,source)=>source==='ship'?account.items?.find(item=>item.id===id):source==='bonded'?account.bondedStorage?.items?.find(item=>item.id===id):undefined;
export function bondedAccessReason(world,pilot){
  if(!pilot||world?.pilots.get(pilot.id)!==pilot||!pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds)return 'Land at a valid berth to use Bonded Storage.';
  const port=world.privatePort?.id===pilot.portId?world.privatePort:portById.get(pilot.portId);
  const site=world.sites.find(site=>site.id===pilot.portId&&site.kind==='port');
  if(!port||port.systemId!==world.systemId||!site||site.destroyed||world.privatePort&&!authorizedLocation(pilot.account,world.permit))return 'This landing berth is unavailable.';
  if(!validBondedStorage(readBondedStorage(pilot.account)))return 'This saved Bonded Storage version needs a compatible host; its items have been preserved.';
  return '';
}
function outfitter(world,pilot){
  const port=world.privatePort??portById.get(pilot.portId);
  const base=world.testMode?testHangar(port?.services):port?.services;
  const stockPolicy=effectiveMissionStock(world);
  const services=stockPolicy?{...base,hangar:{...base?.hangar,missionStock:stockPolicy}}:base;
  const reason=world.tradeRestricted&&!world.testMode?'Local restrictions suspend outfitter services.':!stocked(services?.hangar,'outfitter')?'An Outfitter is required for this action.':!world.testMode&&(pilot.account.localHeat?.[world.systemId]??0)>=2?'Local warrant: outfitter services suspended.':'';
  return {services,reason};
}
// Fallback value (cr) for gear with no catalog price anywhere, by category; a size 2 slot is worth 1.5x. Keeps any future gear sellable.
const fallbackValue={weapon:70,shield:100,marines:80,plating:80,scanner:80,thrusters:90,drive:150,reactor:150,hold:150,auxiliary:60,outfit:60};
const designOf=item=>{const id=item.baseOutfitId??item.outfitId??item.template;return bases.get(id)??hardwareGrades().find(grade=>grade.id===id);};
/**
 * What an outfit is worth to a dealer (before the resale fraction). One rule: the catalog price of the item's outfit type; else the fallback
 * for its category and slot size. A Rare is worth +15 % per extra boost (spec 19.1); a Unique is worth 3x the regular value.
 */
const catalogPrice=item=>[item.baseOutfitId,item.outfitId,item.template].map(id=>bases.get(id)?.price).find(price=>price>0);
export function outfitValue(item){
  const design=designOf(item),listed=catalogPrice(item);
  const category=design?.category==='weapon'||item.category==='weapon'?'weapon':design?.category??item.category;
  const regular=listed??Math.round((fallbackValue[category]??50)*((design?.size??1)>=2?1.5:1));
  if(item.rarity==='Unique')return regular*3;
  return item.rarity==='Rare'?buybackBasis(regular,item.affixes?.length??1):regular;
}
export function outfitResaleQuote(pilot,item,source='ship'){
  if(!canTradeStoredItem(pilot,item,source)||item?.category==='certificate')return {priceCr:0,reason:'This mounted, bound or protected outfit cannot be sold.'};
  // Test-mode items can be got rid of here but never pay: an item flagged testModePurchase sells for 0 cr.
  if(item.testModePurchase)return {priceCr:0,reason:''};
  if(item.factoryIssue&&!catalogPrice(item))return {priceCr:0,reason:''};
  const standard=Math.max(1,Math.floor(outfitValue(item)*config.resaleFraction));
  const priceCr=Number.isSafeInteger(item.purchasePriceCr)&&item.purchasePriceCr>0?Math.min(standard,item.purchasePriceCr):standard;
  return {priceCr,reason:priceCr>0?'':'This outfit has no dealer buyback value.'};
}
function installAvailability(world,pilot,item,services){
  const current=resolvePilotLoadout(pilot),mountIds=[undefined,...selectableOutfitMounts(current,getFittingOutfit(item.outfitId)).map(m=>m.id)];
  let compatible=false;
  for(const mountId of mountIds){
    if(item.template==='hardware'&&!replacementPreview(current,item.outfitId,true,mountId).fit)continue;
    compatible=true;
    // Preview the actual replacement without cloning or walking the bank. This
    // includes displaced owned gear becoming loose, unlike fitting mass alone.
    const {bondedStorage,...account}=pilot.account;
    const candidate={...pilot,account:structuredClone(account)};
    (candidate.account.items??=[]).push(structuredClone(item));
    const handled=item.template==='hardware'?shipShopOrder(candidate,{action:'fitItem',itemId:item.id,mountId},services,world.systemId,world):inventoryOrder(candidate,{action:'fitItem',itemId:item.id});
    if(handled&&(hardwareInstalled(candidate.account,item.id)||candidate.account.installedItemId===item.id)&&storageChangeAllowed(pilot,candidate.account,resolvePilotLoadout(candidate)))return '';
  }
  return compatible?'The resulting salvage locker is full; free space for the replaced outfit first.':'No compatible replacement fits the current hull; inspect its mount and fitting requirements.';
}
function custodyReason(account,storage){
  if(storage.items.length>=config.maxItems)return 'Bonded Storage is full ('+config.maxItems+' outfits).';
  return (account.credits??0)<config.custodyFeeCr?'You need '+config.custodyFeeCr+' cr for custody.':'';
}
function releaseOptions(pilot,item,shop,storage,reserved,mount){
  const a=pilot.account,{[mount]:_removed,...mounts}=a.hardwareMounts??{};
  const loose={...pilot,account:{...a,hardwareMounts:mounts,...(a.installedItemId===item.id&&{installedItemId:undefined})}};
  const blocked=storageItemReason(loose,item,'ship',reserved)||shop.reason;
  const sale=outfitResaleQuote(loose,item);
  const sell=enabled(blocked||sale.reason,{priceCr:sale.priceCr});
  const core=mount&&isCoreSlot(mount);
  if(core){
    const refusal=coreSlotRefusal(item.name,mount);
    return {unfitSell:enabled(refusal,{priceCr:sale.priceCr}),unfitDeposit:enabled(refusal,{feeCr:config.custodyFeeCr}),
      swapSell:sell,swapDeposit:enabled(blocked,{feeCr:config.custodyFeeCr})};
  }
  return {unfitSell:sell,unfitDeposit:enabled(blocked||custodyReason(a,storage),{feeCr:config.custodyFeeCr})};
}
function itemOptions(world,pilot,item,source,isReserved,fitCache){
  const a=pilot.account,storage=readBondedStorage(a),reserved=isReserved?.(item.id)===true;
  const moveReason=storageItemReason(pilot,item,source,reserved),shop=outfitter(world,pilot),quote=outfitResaleQuote(pilot,item,source);
  const row={source,...(moveReason&&{moveReason})};
  if(source==='ship')row.deposit=enabled(moveReason||custodyReason(a,storage),{feeCr:config.custodyFeeCr});
  else{
    row.withdraw=enabled(moveReason||(!canStore(pilot,item)?'The salvage locker needs '+itemMass(item)+' kg; '+storageStatus(pilot).remainingKg+' kg is available.':''));
    let installReason=moveReason||shop.reason;
    if(!installReason&&item.template==='hardware'){
      if(item.permit&&a.patrons?.compact!==item.permit)installReason='The compact for this equipment is required.';
      else{
        if(!fitCache.has(item.outfitId))fitCache.set(item.outfitId,installAvailability(world,pilot,item,shop.services));
        installReason=fitCache.get(item.outfitId);
      }
    }else if(!installReason)installReason=!['weapon','outfit'].includes(item.category)?'This item cannot be fitted in the auxiliary interface.':installAvailability(world,pilot,item,shop.services);
    row.install=enabled(installReason);
  }
  row.sell=enabled(moveReason||shop.reason||quote.reason,{priceCr:quote.priceCr});
  if(source==='ship'&&fittedPlace(a,item.id)==='active'){
    const mount=Object.values(a.hardwareMounts??{}).find(binding=>binding.itemId===item.id)?.mount;
    Object.assign(row,releaseOptions(pilot,item,shop,storage,reserved,mount));
  }
  return row;
}
function depositCandidates(pilot,isReserved){return (pilot.account.items??[]).filter(item=>!storageItemReason(pilot,item,'ship',isReserved?.(item.id)===true));}
function depositToken(pilot,ids){const storage=readBondedStorage(pilot.account);return createHash('sha256').update(JSON.stringify([storage.revision,config.custodyFeeCr,[...ids].sort()])).digest('hex');}
export function bondedStorageView(world,pilot,{isReserved}={}){
  const reason=bondedAccessReason(world,pilot),summary={available:!reason,reason,custodyFeeCr:config.custodyFeeCr,capacityItems:config.maxItems};
  if(reason)return {...summary,revision:0,items:[],options:{},count:0,lastSeq:0};
  const storage=readBondedStorage(pilot.account),options={},fitCache=new Map(),stockOptions={};
  for(const [source,items]of [['ship',pilot.account.items??[]],['bonded',storage.items]])for(const item of items)options[item.id]=itemOptions(world,pilot,item,source,isReserved,fitCache);
  const current=resolvePilotLoadout(pilot),shop=outfitter(world,pilot);
  for(const mount of current?.hull.mounts??[]){
    const item=previewFactoryItem(pilot,current,mount.id);
    if(!item)continue;
    const loose={...pilot,account:{...pilot.account,items:[...(pilot.account.items??[]),item]}};
    stockOptions[mount.id]={outfitId:item.outfitId,...releaseOptions(loose,item,shop,storage,false,mount.id)};
  }
  const ids=depositCandidates(pilot,isReserved).map(item=>item.id),feeCr=ids.length*config.custodyFeeCr;
  const allReason=!ids.length?'No eligible loose outfits to deposit.':storage.items.length+ids.length>config.maxItems?'The complete batch exceeds Bonded Storage capacity ('+config.maxItems+' outfits).':pilot.account.credits<feeCr?'You need '+feeCr+' cr for this complete deposit.':'';
  return {...summary,revision:storage.revision,items:structuredClone(storage.items),options,stockOptions,count:storage.items.length,lastSeq:storage.lastSeq,credits:pilot.account.credits,shipLocker:storageStatus(pilot),receipt:storage.lastResult?.receipt??pilot.account.receipt??'',depositAll:{token:depositToken(pilot,ids),count:ids.length,feeCr,...enabled(allReason)}};
}
function checkMount(pilot,order){
  if(order.expectedShipId!==undefined&&(pilot.account.activeShipId??null)!==order.expectedShipId)
    throw Error('The active ship changed. Review the mount before trying again.');
  if(order.expectedOutfitId===undefined)return;
  const fit=resolvePilotLoadout(pilot),outfit=fit?.fit.find(part=>part.mount===order.mountId)?.outfit;
  const itemId=pilot.account.hardwareMounts?.[order.mountId]?.itemId??null;
  if(outfit!==order.expectedOutfitId||itemId!==order.expectedItemId)throw Error('This mount changed. Review the replacement before trying again.');
}
function assertUnique(account){
  const ids=[...(account.items??[]),...readBondedStorage(account).items].map(item=>item.id);
  if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)throw Error('Inventory identity conflict; the transfer was not applied.');
}
// The one way outfits enter Bonded Storage (a deposit, or a delivery that did not fit the ship locker): the saved state, capacity and
// unique identity are checked, and the revision moves. It throws on a refusal, so the caller keeps a copy of the account to restore.
export function addBondedItems(account,items){
  const storage=account.bondedStorage??=emptyBondedStorage();
  if(!validBondedStorage(storage))throw Error('This saved Bonded Storage version needs a compatible host; its items have been preserved.');
  if(storage.items.length+items.length>config.maxItems)throw Error('Bonded Storage is full ('+config.maxItems+' outfits).');
  storage.items.push(...items);storage.revision++;
  assertUnique(account);
}
const restore=(pilot,before)=>{for(const key of Object.keys(pilot))if(!Object.hasOwn(before,key))delete pilot[key];Object.assign(pilot,before);};
export function bondedStorageOrder(world,pilot,order,{commit,isReserved}={}){
  const unavailable=bondedAccessReason(world,pilot);if(unavailable)return {ok:false,reason:unavailable};
  if(!order||!allowedAction.has(order.action)||!Number.isSafeInteger(order.seq)||order.seq<1)return {ok:false,reason:'Invalid storage order.'};
  const unfit=unfitAction.has(order.action),swapping=swapAction.has(order.action);
  const keys=['action','seq','revision','itemIds',...(order.action==='deposit'?['all','depositToken','expectedCount']:[]),...(order.action==='sell'?['source']:[]),
    ...(order.action==='install'||unfit||swapping?['mountId']:[]),...(unfit||swapping?['expectedOutfitId','expectedItemId','expectedShipId']:[]),...(swapping?['useFactory']:[])];
  if(Object.keys(order).some(key=>!keys.includes(key)))return {ok:false,reason:'Invalid storage order fields.'};
  if(order.mountId!==undefined&&(typeof order.mountId!=='string'||order.mountId.length>64))return {ok:false,reason:'Select a valid mount.'};
  const mountQuoted=typeof order.expectedOutfitId==='string'&&order.expectedOutfitId.length<=180&&typeof order.mountId==='string'&&
    (order.expectedItemId===null||typeof order.expectedItemId==='string'&&order.expectedItemId.length<=180);
  if((order.expectedOutfitId!==undefined||order.expectedItemId!==undefined)&&!mountQuoted||order.useFactory!==undefined&&order.useFactory!==true)
    return {ok:false,reason:'Select an outfit from the current mount.'};
  if(order.expectedShipId!==undefined&&order.expectedShipId!==null&&(typeof order.expectedShipId!=='string'||order.expectedShipId.length>180))
    return {ok:false,reason:'Select a valid ship.'};
  const prior=readBondedStorage(pilot.account);
  if(order.seq<=prior.lastSeq)return {ok:true,duplicate:true,receipt:prior.lastResult?.receipt??''};
  if(order.revision!==prior.revision)return {ok:false,reason:'Storage changed. Review the refreshed list before trying again.'};
  let ids=order.itemIds;
  if(order.all!==undefined){
    if(order.action!=='deposit'||order.all!==true||order.itemIds!==undefined)return {ok:false,reason:'Invalid complete-deposit order.'};
    ids=depositCandidates(pilot,isReserved).map(item=>item.id);
    if(order.depositToken!==depositToken(pilot,ids)||order.expectedCount!==ids.length)return {ok:false,reason:'Your loose outfits changed. Review the complete deposit again.'};
  }else if(!Array.isArray(ids)||ids.length>64)return {ok:false,reason:'Select at most 64 outfits in one order.'};
  const stockUnfit=unfit&&mountQuoted&&order.expectedItemId===null&&ids.length===0;
  const factorySwap=swapping&&mountQuoted&&typeof order.expectedItemId==='string'&&order.useFactory===true&&ids.length===0;
  if((!ids.length&&!stockUnfit&&!factorySwap)||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||id.length>180)||
    (!['deposit','sell','withdraw'].includes(order.action)&&ids.length>1)||(order.useFactory&&!factorySwap))
    return {ok:false,reason:'Select valid distinct outfits for this action.'};
  const before={...pilot};pilot.account=structuredClone(pilot.account);
  try{
    const a=pilot.account,storage=a.bondedStorage??={version:1,revision:0,items:[],lastSeq:0};assertUnique(a);
    let feeCr=0,changed=false,receipt='',action=order.action,unfitName='';
    if(unfit){
      // One atomic order: unfit the exact fitted item with the normal unfit rules, then sell or store it. Any refusal restores everything.
      checkMount(pilot,order);
      const shop=outfitter(world,pilot);if(shop.reason)throw Error(shop.reason);
      const item=stockUnfit?previewFactoryItem(pilot,resolvePilotLoadout(pilot),order.mountId):find(a,ids[0],'ship');
      if(!item)throw Error('This outfit is not in that inventory.');
      if(stockUnfit){
        if(isCoreSlot(order.mountId))throw Error(coreSlotRefusal(item.name,order.mountId));
        shipShopOrder(pilot,{action:'storeFactory',mountId:order.mountId},shop.services,world.systemId,world,{releaseOld:true});
        if(!find(pilot.account,item.id,'ship'))throw Error(pilot.account.receipt||'This factory weapon cannot be unfitted.');
        ids=[item.id];
      }else{
        const place=fittedPlace(a,item.id);
        if(place==='parked')throw Error('This outfit is fitted to a parked ship; switch to that ship to unfit it.');
        if(place!=='active')throw Error('This outfit is not fitted; use Sell or Store.');
        const handled=item.template==='hardware'?shipShopOrder(pilot,{action:'storeItem',itemId:item.id},shop.services,world.systemId,world,{releaseOld:true}):inventoryOrder(pilot,{action:'storeItem',itemId:item.id});
        if(!handled||fittedPlace(pilot.account,item.id))throw Error(pilot.account.receipt||'This outfit cannot be unfitted.');
      }
      unfitName=item.name;action=action==='unfitSell'?'sell':'deposit';
    }
    let swap;
    if(swapping){
      // One atomic order: fit the replacement (from the ship locker or custody), then sell or store the part it displaced. Any refusal restores everything.
      checkMount(pilot,order);
      const current=resolvePilotLoadout(pilot),boundBefore={...a.hardwareMounts};
      const shop=outfitter(world,pilot);if(shop.reason)throw Error(shop.reason);
      let incoming,mountId=order.mountId;
      if(factorySwap){
        shipShopOrder(pilot,{action:'swapFactory',mountId},shop.services,world.systemId,world,{releaseOld:true,requireUnissuedFactory:true});
        const fittedId=pilot.account.hardwareMounts?.[mountId]?.itemId;
        if(fittedId===boundBefore[mountId]?.itemId)throw Error(pilot.account.receipt||'The factory core cannot be fitted.');
        incoming=find(pilot.account,fittedId,'ship');
      }else{
        const from=find(a,ids[0],'ship')?'ship':'bonded';
        incoming=find(a,ids[0],from);
        if(!incoming)throw Error('This outfit is not in that inventory.');
        if(incoming.template!=='hardware')throw Error('Swap replaces fitted hardware; this item cannot be swapped in.');
        const reason=storageItemReason(pilot,incoming,from,isReserved?.(incoming.id)===true);if(reason)throw Error(reason);
        if(from==='bonded'){storage.items=storage.items.filter(owned=>owned.id!==incoming.id);(a.items??=[]).push(incoming);}
        const fitMount=isCoreSlot(mountId)?undefined:mountId;
        const handled=shipShopOrder(pilot,{action:'fitItem',itemId:incoming.id,mountId:fitMount},shop.services,world.systemId,world,{releaseOld:true});
        if(!handled||!hardwareInstalled(pilot.account,incoming.id))throw Error(pilot.account.receipt||'A compatible mount is required.');
        const actualMount=Object.values(a.hardwareMounts??{}).find(binding=>binding.itemId===incoming.id)?.mount;
        if(mountId!==undefined&&mountId!==actualMount)throw Error('The replacement did not fit the selected mount.');
        mountId=actualMount;
      }
      const oldId=boundBefore[mountId]?.itemId??(isCoreSlot(mountId)?previewFactoryItem({...pilot,account:before.account},current,mountId)?.id:undefined);
      const old=find(pilot.account,oldId,'ship');
      if(!incoming||hardwareInstalled(pilot.account,oldId))throw Error('A compatible replacement is required.');
      if(!old)throw Error('Nothing was replaced by this outfit; use Install.');
      swap={incoming,old};ids=[old.id];action=action==='swapSell'?'sell':'deposit';
    }
    if(action==='deposit'){
      const newly=ids.filter(id=>!storage.items.some(item=>item.id===id));
      const items=newly.map(id=>find(a,id,'ship'));
      for(const item of items){const reason=storageItemReason(pilot,item,'ship',isReserved?.(item?.id)===true);if(reason)throw Error(reason);}
      if(storage.items.length+items.length>config.maxItems)throw Error('The complete deposit exceeds Bonded Storage capacity ('+config.maxItems+' outfits).');
      feeCr=items.length*config.custodyFeeCr;if(!Number.isSafeInteger(a.credits)||a.credits<feeCr)throw Error('You need '+feeCr+' cr for this complete deposit. No items were moved.');
      const removed=new Set(newly);a.items=(a.items??[]).filter(item=>!removed.has(item.id));if(items.length)addBondedItems(a,items);a.credits-=feeCr;changed=items.length>0;
      receipt=items.length?(unfitName?'Unfitted '+unfitName+'. Deposited ':'Deposited ')+items.length+' outfit'+(items.length===1?'':'s')+' in Bonded Storage · '+feeCr+' cr custody.':'These outfits are already in Bonded Storage; no custody fee charged.';
    }else{
      const source=action==='sell'?(unfitName?'ship':order.source??'ship'):'bonded',list=ids.map(id=>find(a,id,source)),item=list[0];
      // Every unit is checked on its own; more than one is only for a stack of identical regular items. Nothing moves unless all pass.
      for(const unit of list){const reason=storageItemReason(pilot,unit,source,isReserved?.(unit?.id)===true);if(reason)throw Error(reason);}
      if(list.length>1&&(!list.every(Boolean)||list.some(unit=>hardwareInstalled(a,unit.id)||a.installedItemId===unit.id)||!sameStack(list)))throw Error('These outfits are not an identical regular stack.');
      if(action==='sell'){
        const shop=outfitter(world,pilot);let total=0;
        for(const unit of list){const quote=outfitResaleQuote(pilot,unit,source);if(shop.reason||quote.reason)throw Error(shop.reason||quote.reason);total+=quote.priceCr;}
        if(!Number.isSafeInteger(a.credits+total))throw Error('Credit balance cannot accept this sale.');
        const sold=new Set(ids);
        if(source==='ship')a.items=a.items.filter(owned=>!sold.has(owned.id));else storage.items=storage.items.filter(owned=>!sold.has(owned.id));
        a.credits+=total;receipt=(unfitName?'Unfitted and sold ':'Sold ')+(list.length>1?list.length+' × ':'')+item.name+' for '+total+' cr.';changed=true;
      }else{
        const moved=new Set(ids);
        storage.items=storage.items.filter(owned=>!moved.has(owned.id));a.items??=[];a.items.push(...list);
        if(order.action==='install'){
          const shop=outfitter(world,pilot);if(shop.reason)throw Error(shop.reason);
          const handled=item.template==='hardware'?shipShopOrder(pilot,{action:'fitItem',itemId:item.id,mountId:order.mountId},shop.services,world.systemId,world):inventoryOrder(pilot,{action:'fitItem',itemId:item.id});
          if(!handled||!(hardwareInstalled(pilot.account,item.id)||pilot.account.installedItemId===item.id))throw Error(pilot.account.receipt||'A compatible mount is required.');
        }
        if(!storageChangeAllowed(before,pilot.account,resolvePilotLoadout(pilot)))throw Error('The resulting salvage locker is full; free space before withdrawing or replacing this outfit.');
        receipt=order.action==='install'?'Installed '+item.name+' from Bonded Storage.':'Withdrew '+(list.length>1?list.length+' × ':'')+item.name+' to the salvage locker; no fee.';changed=true;
      }
    }
    if(swap){
      if(!storageChangeAllowed(before,pilot.account,resolvePilotLoadout(pilot)))throw Error('The resulting salvage locker is full; free space before swapping.');
      receipt='Swapped '+swap.old.name+' for '+swap.incoming.name+'. '+receipt;
    }
    if(unfitName&&!storageChangeAllowed(before,pilot.account,resolvePilotLoadout(pilot)))throw Error('The ship locker is full. Free space before unfitting '+unfitName+'.');
    assertUnique(pilot.account);
    // One order moves the revision once, also when it already moved in addBondedItems.
    const next=pilot.account.bondedStorage;if(changed&&next.revision===prior.revision)next.revision++;next.lastSeq=order.seq;next.lastResult={seq:order.seq,action:order.action,ok:true,feeCr,receipt};pilot.account.receipt=receipt;
    commit?.();return {ok:true,changed,feeCr,receipt};
  }catch(error){restore(pilot,before);if(error?.storageFatal)throw error;return {ok:false,reason:error.message};}
}
