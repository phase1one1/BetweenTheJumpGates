// Service loadouts for the Outfitter: the whole-ship fits that a credential permit opens (flight-equipment.json loadouts
// with `requiredEarned`). No DOM here; service-fits-panel.js draws it and outfitter.js places it.
// The server handles the `refit` order in packages/sim/port-services.mjs and repeats every check below.
import {describePilotFit,flightLoadouts,getFittingOutfit} from '../../packages/sim/flight-content.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {serviceFitEarned,serviceFitRequirement,serviceFitSource} from '../../packages/sim/service-fit.mjs';
import {factoryEquipmentIssued} from '../../packages/sim/ship-shop.mjs';
import {tileModel} from './outfit-card-model.mjs';

const slotNames={primary:'Primary weapon',secondary:'Secondary weapon',shield:'Shield',drive:'Drive','mage-utility':'Mage tool'};
const numberFormat=new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
const kg=value=>numberFormat.format(value)+' kg';

// The service loadouts that fit this hull, in catalogue order.
export const serviceLoadoutsFor=hullId=>flightLoadouts.filter(loadout=>loadout.requiredEarned&&loadout.hullId===hullId);

function slotOf(item,outfit){
  return item.trigger??(outfit?.shield?'shield':outfit?.category??item.mount);
}
// The parts that make this fit what it is: everything but the parts every factory loadout of the hull already has.
function partsOf(loadout){
  const parts=[];
  for(const item of loadout.fit){
    const outfit=getFittingOutfit(item.outfit);
    if(!outfit||outfit.factory)continue;
    const tile=tileModel(outfit);
    parts.push({id:item.outfit,mountId:item.mount,slot:slotNames[slotOf(item,outfit)]??item.mount,name:tile.name,title:tile.title,grade:tile.grade,
      outfit,category:outfit.weapon?(outfit.group??'primary'):outfit.category??(outfit.shield?'shield':'outfit')});
  }
  return parts;
}
// One line per mount whose part differs from the fit the pilot has now.
function changesFrom(current,next){
  const lines=[];
  const held=new Map(current.installed.map(item=>[item.mountId,item]));
  const target=new Map(next.installed.map(item=>[item.mountId,item]));
  for(const mountId of new Set([...held.keys(),...target.keys()])){
    const from=held.get(mountId),to=target.get(mountId);
    if(from?.id===to?.id)continue;
    const outfit=getFittingOutfit((to??from).id);
    if(outfit?.factory&&to?.factory)continue;
    const label=slotNames[slotOf({mount:mountId,trigger:next.fit.find(entry=>entry.mount===mountId)?.trigger??current.fit.find(entry=>entry.mount===mountId)?.trigger},outfit)]??mountId.replaceAll('-',' ');
    lines.push(label+' · '+(from?.name??'empty')+' → '+(to?.name??'empty'));
  }
  if(Math.abs(next.massKg-current.massKg)>=.05)lines.push('Fitted mass · '+kg(current.massKg)+' → '+kg(next.massKg));
  return lines;
}

// Offers for the docked pilot's current hull. `refitPrice` is the berth's refit price (undefined where there is no refit service);
// Test mode refits are free. An empty list means the panel stays hidden.
export function serviceFitOffers(pilot,{refitPrice,testMode=false}={}){
  const current=pilot&&describePilotFit(pilot);
  if(!current)return [];
  const account=pilot.account??{};
  const price=testMode?0:Number.isFinite(refitPrice)&&refitPrice>0?refitPrice:undefined;
  return serviceLoadoutsFor(current.hullId).map(loadout=>{
    const source=serviceFitSource(loadout.requiredEarned);
    const earned=serviceFitEarned(account,loadout.requiredEarned);
    const installed=pilot.loadoutId===loadout.id||(Boolean(account.activeRetrofit)&&current.baseFitId===loadout.id);
    const next=describePilotFit(pilot,loadout.id);
    let reason;
    if(installed)reason='This fit is installed.';
    else if(!earned)reason=serviceFitRequirement(loadout.requiredEarned);
    else if(price===undefined)reason='This berth offers no refits.';
    else if(factoryEquipmentIssued(pilot))reason='A factory weapon from this ship is in your locker. A whole-ship refit would issue it again, so refit is closed for this ship.';
    else if(account.activeRetrofit?.itemId)reason='Return the retrofit weapon to inventory before refitting this ship.';
    else if(account.activeRetrofit&&Object.keys(account.hardwareMounts??{}).length)reason='Return fitted hardware to inventory before refitting this ship.';
    else if(next.hull.cargoCrates<current.hull.cargoCrates&&occupiedHold(account)>next.hull.cargoCrates)reason='Unload cargo to fit the '+next.hull.cargoCrates+'-unit hold.';
    else if((account.credits??0)<price)reason='Need '+numberFormat.format(price-(account.credits??0))+' cr more.';
    return {
      id:loadout.id,name:loadout.name,hullId:loadout.hullId,description:loadout.description,
      permitName:source?.permitName,earned,installed,locked:!earned,
      requirement:earned?undefined:serviceFitRequirement(loadout.requiredEarned),
      price,priceText:price===undefined?'No refit service here':price===0?'0 cr · Test mode':numberFormat.format(price)+' cr',
      parts:partsOf(next),changes:installed?[]:changesFrom(current,next),
      available:!reason,reason,
    };
  });
}

// The order the Install button sends. The server adds nothing else: it prices the refit at the berth and checks the permit itself.
export const refitOrder=offer=>({action:'refit',loadoutId:offer.id});

export function serviceFitSummary(offers){
  const open=offers.filter(offer=>offer.earned&&!offer.installed).length;
  return 'Service fits · '+(open?open+' available':offers.every(offer=>offer.locked)?'locked':'installed')+' · View';
}
