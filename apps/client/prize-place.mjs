// Where a mission's prize is right now, in plain words: on the result card, in the Journal, in the notice after the card closes and on the
// campaign record. A prize belongs to the pilot from the moment the mission ends, whether or not its case is opened or a button is pressed.
// entry: one row of result.items ({id,name,category,status,berth?,chapter?}). Pure.
import {fittedPlace} from '../../packages/sim/hardware-inventory.mjs';
import {portById} from '../../packages/sim/port-services.mjs';

export function prizePlace(entry,account){
  const ship=entry.category==='certificate',subject=ship?'The order for a ship':'It';
  if(fittedPlace(account,entry.id))return {at:'fitted',text:'Fitted on your ship.'};
  if(account?.items?.some(item=>item.id===entry.id))
    return {at:'locker',text:ship?'A ship is yours. The order for it is in your ship locker: any shipyard honours it, and it never expires.':'It is yours, in your ship locker.'};
  if(entry.status==='bonded')return {at:'bonded',text:'It is yours, in Bonded Storage.'};
  const berth=entry.berth??(entry.chapter?'station':undefined),port=portById.get(berth)?.name??'the collection berth';
  // A waiting item is handed over at its berth without another result, so the ledger's own list says whether it still lies there.
  if(entry.status==='waiting'&&(!account?.pendingLoot||account.pendingLoot.some(row=>!berth||row.destination===berth))||entry.status==='pending'&&berth)
    return {at:'waiting',text:subject+' is yours, waiting at '+port+': your ship locker had no room. Make room, and it comes aboard as soon as you are docked there.'};
  if(entry.status==='pending')return {at:'waiting',text:subject+' is yours. Your ship locker had no room: it arrives as soon as you make room.'};
  return {at:'gone',text:ship?'You have used or parted with this order.':'It is no longer in your ship locker.'};
}
/** The one notice after a result closes: every prize on it that is not fitted, and where it is. [] when there is nothing to say.
 *  `opened`: the ids whose case was opened. For the others the notice says that this is what the case held, so nobody looks for a box. */
export function prizeNotice(result,account,opened){
  return (result?.items??[]).filter(entry=>entry.prize&&entry.id).map(entry=>({name:entry.name,...prizePlace(entry,account),sealed:!!opened&&!opened.has(entry.id)}))
    .filter(row=>row.at==='locker'||row.at==='waiting').map(({name,text,sealed})=>({name,text:(sealed?'This was in the case you left closed. ':'')+text}));
}
