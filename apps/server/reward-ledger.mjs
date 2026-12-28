import {canStore,storageRequirement} from '../../packages/sim/outfit-storage.mjs';
import {addBondedItems} from '../../packages/sim/bonded-storage.mjs';
import {bondedStorageConfig,readBondedStorage} from '../../packages/sim/bonded-storage-state.mjs';
import {createHmac,randomBytes} from 'node:crypto';
import {auxiliaryInstance,gearTemplates} from '../../packages/sim/loot-items.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {catalogItems} from '../../packages/sim/systems-stock.mjs';
import {prizeChampions} from '../../packages/sim/prize-champions.mjs';
import {auxiliaryRewardPool,boardingFaction,boardingRewardPool,boardingUniqueCatalog,canPromoteUnique,eliteUniqueChance,namedGearOutfit,outfitFaction,rewardFamilies,rewardFamilyPool,rewardOdds,shippingContainers} from '../../packages/sim/loot-sources.mjs';
import {availableRegionalVaults} from '../../packages/sim/regional-vaults.mjs';
import {eliteInstance,eliteInstanceForBase} from '../../packages/sim/elite-instances.mjs';
import {CHAPTER_UNIQUE_PORT,chapterUniqueItem,chapterUniqueTable,payChapterUniques} from '../../packages/sim/chapter-uniques.mjs';
import '../../packages/sim/flight-content.mjs';

export const unit=(bytes,offset)=>bytes.readUInt32BE(offset)/0x100000000;
export const itemId=bytes=>'drop-'+bytes.toString('hex',16,32);
const pick=(pool,fraction)=>pool[Math.floor(fraction*pool.length)];
const promote=(bytes,odds,item)=>item.rarity==='Unique' && canPromoteUnique(odds) &&
  // Bytes 13 through 15 are independent of the existing rarity, pool, bonus, family and item-id bytes.
  bytes.readUIntBE(13,3)/0x1000000>=1-eliteUniqueChance;
const rollRarity=(bytes,odds)=>{
  const percentile=unit(bytes,0)*100;
  return percentile<odds.Regular?'Regular':percentile<odds.Regular+odds.Rare?'Rare':'Unique';
};

export function drawItem(bytes,{family='mission',key,compact,captainTier,salvageRole,faction,rewardFamily,odds:configuredOdds,namedGear,ownUniques}={}) {
  // A named patron gift (rewards.namedGear) for this pilot's compact replaces the random draw; it is never promoted. Others draw as before.
  const named=namedGearOutfit(namedGear,compact);
  if(named)return hardwareInstance(named,itemId(bytes));
  const odds=rewardOdds({family,key,captainTier,odds:configuredOdds});
  const item=drawBaseItem(bytes,rollRarity(bytes,odds),{family,key,compact,salvageRole,faction,rewardFamily,ownUniques});
  // Only salvage from a boarded ship can turn a Unique into an Elite Unique. No mission does (spec 19.2).
  return family==='boarding'&&promote(bytes,odds,item)?eliteInstance(item)??item:item;
}

function drawBaseItem(bytes,rarity,{family,key,compact,salvageRole,faction,rewardFamily,ownUniques}) {
  const boarding=family==='boarding';
  const champion=boarding && Object.hasOwn(prizeChampions,key) && prizeChampions[key];
  const signature=champion && rarity==='Unique';
  if(rewardFamily!==undefined && !Object.hasOwn(rewardFamilies,rewardFamily))throw Error('Unknown equipment reward family.');
  if(!signature && rewardFamily && !['mixed','auxiliary'].includes(rewardFamily)){
    const pool=rewardFamilyPool(rarity,rewardFamily,{qualityIndex:rarity==='Rare'?1+Math.floor(unit(bytes,8)*3):undefined});
    if(!pool.length)throw Error('Empty equipment reward family.');
    return hardwareInstance(pick(pool,unit(bytes,4)),itemId(bytes));
  }
  const rolePool=boarding && boardingRewardPool(salvageRole,{compact,rarity,faction});
  if(!signature && rewardFamily!=='auxiliary' && (rolePool || bytes[12]>=80)){
    const eligible=hardwareGrades().filter(item=>item.rarity===rarity && (!rolePool || rolePool.includes(item.baseOutfitId)) &&
      (rarity!=='Rare' || item.qualityIndex===1+Math.floor(unit(bytes,8)*3)));
    if(rarity==='Unique')eligible.push(...(boarding ? boardingUniqueCatalog(salvageRole,{compact,faction}) : compact ? catalogItems.filter(item=>item.tier==='Unique' && item.permit===compact) : []));
    const origin=boarding && boardingFaction(faction);
    // A ship whose Uniques are all of its own make (boarding-role.mjs salvageOwnUniques).
    const own=ownUniques && origin && rarity==='Unique' ? eligible.filter(item=>outfitFaction(item)===origin) : [];
    if(own.length)return hardwareInstance(pick(own,unit(bytes,4)),itemId(bytes));
    const weighted=origin ? eligible.flatMap(item=>outfitFaction(item)===origin?[item,item,item]:[item]) : eligible;
    return hardwareInstance(pick(weighted,unit(bytes,4)),itemId(bytes));
  }
  const auxiliaryPool=auxiliaryRewardPool(rarity);
  const definition=signature ? gearTemplates.find(item=>item.namedId===champion.signatureId)
    : pick(auxiliaryPool,unit(bytes,4));
  return auxiliaryInstance(definition,rarity,itemId(bytes),unit(bytes,8));
}
// One of a chapter's designs (chapter-uniques.mjs), each as likely.
const drawDesign=(bytes,designs)=>chapterUniqueItem(pick(designs,unit(bytes,4)),itemId(bytes));

export function drawContainer(bytes,container){
  const {odds,eliteBaseIds}=container,rarity=rollRarity(bytes,odds);
  const pool=rewardFamilyPool(rarity,'mixed',{qualityIndex:rarity==='Rare'?1+Math.floor(unit(bytes,8)*3):undefined});
  if(!pool.length)throw Error('Shipping container has an empty pool.');
  const fraction=unit(bytes,4),item=hardwareInstance(pick(pool,fraction),itemId(bytes));
  if(!promote(bytes,odds,item))return item;
  if(!eliteBaseIds)return eliteInstance(item)??item;
  const elite=eliteInstanceForBase(pick(eliteBaseIds,fraction),item.id);
  if(!elite)throw Error('Regional Vault has an unavailable Elite Unique.');
  return elite;
}

export function attachRewardLedger(region,secret=randomBytes(32),checkpoint,{chapterUniques=chapterUniqueTable}={}) {
  for (const world of region.values()) attachWorld(world);
  // Worlds made later (hyperspace site and ambush worlds, registered through region.worldHooks in regional.mjs) get the same
  // adapters: a wreck boarded in a hyperspace site rolls its gear like any other prize (scenario check 2026-12-05).
  (region.worldHooks ??= []).push(attachWorld);
  function attachWorld(world) {
    world.purchaseContainer=(pilot,order)=>{
      const a=pilot.account,container=shippingContainers.find(entry=>entry.id===order.containerId) ??
        availableRegionalVaults(pilot).find(entry=>entry.id===order.containerId);
      if(!container){a.receipt='That shipping container is unavailable.';return;}
      const sequence=a.containerSequence ?? 0;
      if(!Number.isSafeInteger(order.containerSequence) || order.containerSequence!==sequence){
        a.receipt='That purchase was already resolved or the quote changed. Inspect the last delivery before ordering again.';return;
      }
      if(a.credits<container.price){a.receipt='Insufficient credits for this shipping container.';return;}
      // The client supplies neither a seed nor a rarity. Resolve before mutating
      // credits, then checkpoint the item, debit and retry fence together.
      const bytes=createHmac('sha256',secret).update('shipping-container-v1').update(JSON.stringify([
        pilot.legalId || pilot.id,sequence+1,container.id])).digest();
      const item=drawContainer(bytes,container);
      const berth=world.sites?.find(site=>site.id===pilot.portId && site.kind==='port');
      item.acquisition=container.name+' · '+(berth?.name ?? 'Local outfitter');
      // The draw never changes for this order, so an item too heavy for the ship locker goes to Bonded Storage (no custody fee).
      const storage=canStore(pilot,item)?'locker':'bonded';
      if(storage==='bonded'&&readBondedStorage(a).items?.length>=bondedStorageConfig.maxItems){
        a.receipt=storageRequirement(pilot,item)+' Bonded Storage is full too ('+bondedStorageConfig.maxItems+' outfits). No credits were charged.';return;
      }
      const before=structuredClone(a);
      try{
        if(storage==='locker')(a.items??=[]).push(item);else addBondedItems(a,[item]);
      }catch(error){
        pilot.account=before;pilot.account.receipt=error.message+' No credits were charged.';return;
      }
      a.credits-=container.price;a.containerSequence=sequence+1;
      a.lastContainer={sequence:sequence+1,containerId:container.id,price:container.price,item:structuredClone(item),portId:pilot.portId,storage};
      a.receipt=container.name+' opened: '+item.rarity+' '+item.name+
        (storage==='locker'?' is in your ship locker.':' was sent to Bonded Storage because it did not fit in your ship locker.')+' Paid '+container.price+' cr.';
      try{checkpoint?.();}catch(error){
        // Preserve the previous order fence as well as the inventory if storage
        // rejects the transaction. Nothing was published or charged.
        pilot.account=before;pilot.account.receipt='Purchase could not be saved. No credits were charged. Try again.';
      }
    };
    // `designs` gives one of these chapter designs instead of a draw (chapter-uniques.mjs).
    world.sealLoot=(pilot,{key,destination,designs,family='mission',title,captainTier,salvageRole,faction,rewardFamily,odds,namedGear,ownUniques,defer=false,immediate=false})=>{
      const ledger=pilot.account.rewardLedger ??= {sequence:0,issued:{},pending:[]};
      if (Object.hasOwn(ledger.issued,key)) return;
      const sequence=++ledger.sequence;
      const seedRef=JSON.stringify([pilot.legalId || pilot.id,key,family,sequence]);
      const draw=domain=>createHmac('sha256',secret).update(domain).update(seedRef).digest();
      const gearBytes=draw('gear-v2'), gear=designs?drawDesign(gearBytes,designs):drawItem(gearBytes,{family,key,compact:pilot.account.patrons?.compact,captainTier,salvageRole,faction,rewardFamily,odds,namedGear,ownUniques});
      if(!designs && gear.rarity!=='Regular' && title){
        const captain=family==='boarding' && prizeChampions[key]?.captain;
        gear.acquisition=family==='boarding'
          ? 'Boarding salvage · '+title+(captain?' · Captain '+captain:'')
          : 'Quest reward · '+title;
      }
      ledger.issued[key]=sequence;
      ledger.pending.push({sequence,key,destination,title,item:gear,version:2,seedRef:gearBytes.toString('hex',0,8)});
      if(immediate&&canStore(pilot,gear)){
        (pilot.account.items??=[]).push(gear);
        ledger.pending=ledger.pending.filter(claim=>claim.item.id!==gear.id);
        pilot.account.lootReceipt=title+' · '+gear.rarity+' '+gear.name+' received.';
        pilot.account.lastLootDelivery=[{id:gear.id,title}];
      }else if(immediate){
        pilot.account.lootReceipt=title+' · '+gear.rarity+' '+gear.name+' secured for collection at '+destination+'. '+storageRequirement(pilot,gear);
      }
      if(!defer)world.claimLoot(pilot);
      return gear;
    };
    world.grantChapterUniques=(pilot,options)=>payChapterUniques(region,world,pilot,chapterUniques,options);
    world.claimLoot=pilot=>{
      const {account:a}=pilot;
      // An owed chapter unique is handed over here, once its chapter has designs.
      if(pilot.docked && pilot.portId===CHAPTER_UNIQUE_PORT && a.chapterUniques?.owed?.length){
        try{world.grantChapterUniques(pilot);}catch(error){console.error('Chapter unique failed:',error?.message??error);}
      }
      const ledger=a.rewardLedger;
      if (!pilot.docked || !ledger) return;
      const received=[];
      ledger.pending=ledger.pending.filter(claim=>{
        if (claim.destination!==pilot.portId) return true;
        if(!canStore(pilot,claim.item)){a.lootReceipt=storageRequirement(pilot,claim.item);return true;}
        (a.items??=[]).push(claim.item);
        received.push({id:claim.item.id,title:claim.title});
        a.lootReceipt=(claim.says??claim.title)+' · '+claim.item.rarity+' '+claim.item.name+' received.';
        return false;
      });
      if(received.length)a.lastLootDelivery=received;
    };
  }
}

