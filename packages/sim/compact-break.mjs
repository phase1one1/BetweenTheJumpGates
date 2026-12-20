import {revokeCompactGear} from './ship-shop.mjs';
import {readBondedStorage} from './bonded-storage-state.mjs';

// Owner answer 3 (2026-11-27): a pilot may break a compact once, at the broker, losing its permit gear and route.
// patrons.compact is the one source every compact consumer reads (location-access.mjs routes, ship-shop.mjs and hardware-inventory.mjs
// fitting, bonded-storage.mjs install, service-fit.mjs fits, loot-sources.mjs Uniques), so clearing it closes the route and every gate at once.
// What is not derived is stored permit equipment: loose and fitted items and Bonded Storage items are removed here.
// A compact stays one at a time; signing is not changed. Once `patrons.broken` is set no further break is allowed.
export function canBreakCompact(account){
  const patrons=account?.patrons;
  if(patrons?.broken===true)return 'A compact can be broken only once.';
  if(!patrons?.compact)return 'You hold no compact to break.';
  return '';
}
export function breakCompact(pilot){
  const account=pilot.account,problem=canBreakCompact(account);
  if(problem)throw Error(problem);
  const patrons=account.patrons,compact=patrons.compact;
  const gear=revokeCompactGear(pilot,compact);
  const stored=account.bondedStorage;
  const storedRemoved=[];
  if(stored&&Array.isArray(stored.items)){
    const keep=stored.items.filter(item=>{if(item?.permit!==compact)return true;storedRemoved.push(item.id);return false;});
    if(storedRemoved.length){stored.items=keep;stored.revision=(stored.revision??0)+1;}
  }
  delete patrons.compact;
  patrons.broken=true;patrons.brokenFrom=compact;
  return {compact,removed:[...gear.removed,...storedRemoved],stuck:gear.stuck,storage:readBondedStorage(account).items.length};
}
