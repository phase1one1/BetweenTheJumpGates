import {allItems} from './systems-stock.mjs';
import {ELITE_RARITY,eliteDesignOfItem} from './elite-uniques.mjs';
import lootSources from '../../content/systems/loot-sources.json' with {type:'json'};

export const gearTemplates=allItems.filter(item=>item.category==='auxiliary').map(item=>({...item,template:item.id,
  baseName:item.name,category:item.componentCategory,uniqueName:item.quality.uniqueName}));

/** A stored auxiliary component of this design and grade. `roll` (0 to 1) picks the bonus of a Rare. */
export function auxiliaryInstance(definition,rarity,id,roll=0){
  const {template,category,baseName,baseStat}=definition;
  const item={id,name:baseName,category,template,rarity,baseName,baseStat,effect:definition.effect,tradeable:true};
  if(rarity==='Unique')return applySignature({...item,namedId:definition.namedId});
  const rolledBonus=rarity==='Rare'?definition.quality.rareBonuses[Math.floor(roll*definition.quality.rareBonuses.length)]:0;
  return {...item,rolledBonus,stat:baseStat+rolledBonus};
}

export const GEAR_RARITY_PERCENT = Object.freeze(lootSources.mission);

// Use the old top calibration for named hardware already aboard or in transit.
export function applySignature(item) {
  const design=item?.namedId && gearTemplates.find(entry=>entry.namedId===item.namedId);
  if(!design)return item;
  return Object.assign(item,{name:design.uniqueName,rarity:'Unique',baseName:design.baseName,
    baseStat:design.baseStat,signatureBonus:design.quality.uniqueBonus,rolledBonus:0,stat:design.baseStat+design.quality.uniqueBonus});
}

export function installedItem(pilot) {
  const account=pilot?.account;
  return account?.items?.find(item=>item.id===account.installedItemId);
}
export function lootStat(pilot,template) {
  const item=installedItem(pilot);
  if(item?.rarity===ELITE_RARITY && eliteDesignOfItem(item)?.kind!=='auxiliary')return 0;
  const effect=item?.effect ?? item?.template;
  return effect===template ? item.stat/100 : 0;
}
export function inventoryOrder(pilot,order) {
  const a=pilot.account;
  if(order.action==='storeItem') {
    if(a.installedItemId!==order.itemId)return false;
    delete a.installedItemId;a.receipt='Recovered component moved to stored inventory.';return true;
  }
  const item=a.items?.find(i=>i.id===order.itemId);
  if(!item || !['weapon','outfit'].includes(item.category) || (item.rarity===ELITE_RARITY && eliteDesignOfItem(item)?.kind!=='auxiliary'))return false;
  a.installedItemId=item.id;a.receipt=item.name+' installed in the auxiliary interface.';return true;
}

