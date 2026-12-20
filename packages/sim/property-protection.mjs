import {hardwareInstalled} from './hardware-inventory.mjs';
import {gearTemplates} from './loot-items.mjs';

// Quest use or rarity alone does not bind an otherwise ordinary outfit.
export function isProtectedProperty(item){
  return !item || ['key','quest'].includes(item.category) ||
    !!(item.bound || item.sealed || item.licensed || item.requiredLicense || item.keyItem || item.questBound || item.missionBound);
}

export function canJettisonStoredItem(pilot,item){
  const account=pilot?.account;
  const ordinary=['weapon','outfit','ammo'].includes(item?.category) || (!item?.category&&gearTemplates.some(template=>template.template===item?.template));
  if(!account || !item?.id || !ordinary || isProtectedProperty(item))return false;
  if(!account.items?.some(owned=>owned.id===item.id))return false;
  return account.installedItemId!==item.id && !account.parkedShips?.some(ship=>ship.installedItemId===item.id) && account.tradeEscrow?.item?.id!==item.id && !hardwareInstalled(account,item.id);
}

export function storageItemReason(pilot,item,source='ship',offered=false){
  const account=pilot?.account;
  const items=source==='ship'?account?.items:source==='bonded'?account?.bondedStorage?.items:undefined;
  if(!account||!item?.id||!items?.some(owned=>owned.id===item.id))return 'This outfit is not in that inventory.';
  if(['key','quest','certificate'].includes(item.category)||item.questBound||item.missionBound||item.keyItem||item.sealed)return 'Mission, sealed and key property must remain with its carrier.';
  const ordinary=['weapon','outfit','ammo'].includes(item.category)||(!item.category&&gearTemplates.some(template=>template.template===item.template));
  if(!ordinary)return 'Only loose outfits and ammunition use Bonded Storage.';
  if(account.installedItemId===item.id||account.parkedShips?.some(ship=>ship.installedItemId===item.id)||hardwareInstalled(account,item.id))return 'Uninstall this outfit from its active or parked ship first.';
  if(account.tradeEscrow?.item?.id===item.id||offered)return 'Remove this outfit from the active trade offer first.';
  return '';
}

export function canTradeStoredItem(pilot,item,source='ship'){
  if(source==='bonded'){
    const account=pilot?.account;
    if(item?.category==='certificate'||!account?.bondedStorage?.items?.some(owned=>owned.id===item?.id))return false;
    return canTradeStoredItem({...pilot,account:{...account,items:account.bondedStorage.items}},item);
  }
  if(source!=='ship')return false;
  if(item?.category!=='certificate')return item?.tradeable===true && canJettisonStoredItem(pilot,item);
  const account=pilot?.account;
  return !!(account && item.id && item.tradeable===true && !isProtectedProperty(item) &&
    account.items?.some(owned=>owned.id===item.id) && account.installedItemId!==item.id && !account.parkedShips?.some(ship=>ship.installedItemId===item.id) &&
    account.tradeEscrow?.item?.id!==item.id && !hardwareInstalled(account,item.id));
}
