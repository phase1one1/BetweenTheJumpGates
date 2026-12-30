import {revokeCompactGear} from './ship-shop.mjs';
import {readBondedStorage} from './bonded-storage-state.mjs';
import {withdrawalText} from './compact-summary.mjs';

// Two ways a compact ends. The pilot breaks it, once, at the broker (owner answer 3, 2026-11-27); or the patron withdraws it for something the
// pilot did in a mission (effect `withdrawCompact`), however often a compact was broken before. Both cost the permit gear and the route.
// patrons.compact is the one source every compact consumer reads (location-access.mjs routes, ship-shop.mjs and hardware-inventory.mjs
// fitting, bonded-storage.mjs install, service-fit.mjs fits, loot-sources.mjs Uniques), so clearing it closes the route and every gate at once.
// What is not derived is stored permit equipment: loose and fitted items and Bonded Storage items are removed here.
// A compact stays one at a time; signing is not changed. Once `patrons.broken` is set the pilot can break no further one. A withdrawn compact
// is listed in `patrons.withdrawn` (at most both patrons), which keeps that patron's offer closed (pull.mjs compactBroken).
export function canBreakCompact(account){
  const patrons=account?.patrons;
  if(patrons?.broken===true)return 'A compact can be broken only once.';
  if(!patrons?.compact)return 'You hold no compact to break.';
  return '';
}
function endCompact(pilot){
  const account=pilot.account,patrons=account.patrons,compact=patrons.compact;
  const gear=revokeCompactGear(pilot,compact);
  const stored=account.bondedStorage;
  const storedRemoved=[];
  if(stored&&Array.isArray(stored.items)){
    const keep=stored.items.filter(item=>{if(item?.permit!==compact)return true;storedRemoved.push(item.id);return false;});
    if(storedRemoved.length){stored.items=keep;stored.revision=(stored.revision??0)+1;}
  }
  delete patrons.compact;
  return {compact,removed:[...gear.removed,...storedRemoved],stuck:gear.stuck,storage:readBondedStorage(account).items.length};
}
export function breakCompact(pilot){
  const problem=canBreakCompact(pilot.account);
  if(problem)throw Error(problem);
  const ended=endCompact(pilot),patrons=pilot.account.patrons;
  patrons.broken=true;patrons.brokenFrom=ended.compact;
  return ended;
}
/** The patron ends this pilot's compact. Nothing for a pilot who does not hold that patron's compact. Equipment changes only at a berth, so a
 *  pilot in flight keeps the compact until the next dock (`patrons.ending`). Returns what breakCompact returns, 'pending' or null. */
export function withdrawCompact(pilot,patron){
  const patrons=pilot?.account?.patrons;
  if(!patrons||!patron||patrons.compact!==patron)return null;
  if(pilot.docked!==true){patrons.ending=patron;return 'pending';}
  const ended=endCompact(pilot);
  delete patrons.ending;
  patrons.withdrawn=[...new Set([...patrons.withdrawn??[],patron])];
  return ended;
}
/** Called when a pilot finishes docking: a withdrawal that waited for a berth. Never throws. */
export function finishCompactWithdrawal(pilot){
  const patrons=pilot?.account?.patrons,patron=patrons?.ending;
  if(patron===undefined)return false;
  try{
    const ended=withdrawCompact(pilot,patron);
    delete patrons.ending;
    if(ended)pilot.account.lawNotice=withdrawalText(patron);
    return !!ended;
  }catch(error){patrons.ending=patron;console.error('finishCompactWithdrawal failed',error);return false;}
}
/** The withdrawals a run staged for this pilot (rows {kind:'compactEnds', patron}), at settlement. Returns the words for the result screen. */
export function applyCompactEnds(pilot,rows){
  const words=[];
  for(const row of rows??[]){
    if(row?.kind!=='compactEnds')continue;
    try{const ended=withdrawCompact(pilot,row.patron);if(ended)words.push(withdrawalText(row.patron,{pending:ended==='pending'}));}
    catch(error){console.error('Compact withdrawal failed:',error?.message??error);}
  }
  return words.join(' ');
}
