// Which prize a pilot gets from a list: the entries they already have, or that are weaker than what they fly, are left out first, and the
// odds of the rest scale up. With nothing left the pilot is paid the list's average value.
import {describePilotFit,getFittingOutfit,resolvePilotLoadout} from './flight-content.mjs';
import {gradeOfOutfit} from './hardware-inventory.mjs';
import {ELITE_RARITY,eliteDesign} from './elite-uniques.mjs';
import {outfitValue} from './bonded-storage.mjs';
import {rareMultiplier} from './item-affixes.mjs';
import {prizeValue} from './prize-hulls.mjs';
import {currentHullId} from './fleet-roster.mjs';
import {ownedHulls} from './ship-orders.mjs';
import {poolItem} from './reward-pool.mjs';

const ranks={Regular:0,Rare:1,Unique:2,[ELITE_RARITY]:3};
const systems=new Set(['shield','plating','drive','reactor','thrusters','marines','scanner']);
const baseOf=item=>item.baseOutfitId??item.outfitId??item.template;
const seat=pilot=>pilot.legalId||pilot.id;

/** Everything the pilot owns, wherever it is: fitted, in the ship locker, in Bonded Storage at any port, waiting for collection or in a trade. */
export function ownedEquipment(pilot,region){
  const account=pilot.account,items=[...(account.items??[]),...(account.bondedStorage?.items??[]),...(account.rewardLedger?.pending??[]).map(claim=>claim.item),account.tradeEscrow?.item];
  for(const run of region?.missionGraph?.runs??[]){
    if(run.rewardV2?.frozen?.claims?.[seat(pilot)]?.itemStatus==='pending')items.push(run.rewardV2.slots?.[seat(pilot)]?.item);
  }
  const held=items.filter(Boolean),grades=new Map();
  const own=(base,rank)=>{if(base&&!(grades.get(base)>=rank))grades.set(base,rank);};
  for(const item of held)if(item.category!=='certificate')own(baseOf(item),ranks[item.rarity]??0);
  const fit=resolvePilotLoadout(pilot);
  for(const entry of [fit,...(account.parkedShips??[]).map(ship=>describePilotFit(pilot,ship.loadoutId))])for(const {outfit} of entry?.fit??[]){
    const elite=eliteDesign(outfit),grade=elite?.id===outfit?undefined:gradeOfOutfit(outfit);
    if(elite?.id===outfit)own(elite.baseOutfitId,ranks[ELITE_RARITY]);
    else own(grade?.baseOutfitId??outfit,ranks[grade?.rarity]??0);
  }
  return {hulls:ownedHulls(pilot,held),grades,fitted:(fit?.fit??[]).map(mount=>getFittingOutfit(mount.outfit)).filter(Boolean)};
}
/** The pilot has this ship (or an order for it), or this part at the same or a better grade. */
export function alreadyHas(owned,item){
  if(item.category==='certificate')return owned.hulls.has(currentHullId(item.template));
  return owned.grades.get(baseOf(item))>=(ranks[item.rarity]??0);
}
/** A system part whose main number is no higher than the fitted one's. */
export function noBetter(owned,item){
  const design=getFittingOutfit(baseOf(item)),property=design?.quality?.property;
  if(!systems.has(design?.category)||!property)return false;
  const offered=getFittingOutfit(item.outfitId)?.[property];
  return owned.fitted.some(part=>part.category===design.category&&Number.isFinite(part[property])&&offered<=part[property]);
}
/** Catalogue value in credits: a Rare at the dealer's price with one boost, a Unique at three times the list price, a ship at its yard price. */
export function gradeValue(baseId,grade){
  const regular=outfitValue({baseOutfitId:baseId,template:baseId,rarity:'Regular'});
  return grade==='Rare'?regular*rareMultiplier(1):grade==='Regular'?regular:regular*3;
}
export function poolValue(pool){
  return Math.round(pool.reduce((sum,row)=>sum+row.odds*(row.hull?prizeValue(row.hull):gradeValue(row.outfit,row.grade)),0)/100);
}
/** One draw. roll: {pick, quality} from 0 to 1, and the new item's id. Returns {item} or, when nothing on the list is left, {credits}. */
export function drawFromPool(pool,roll,owned){
  const open=pool.map(row=>({odds:row.odds,item:poolItem(row,roll)})).filter(({item})=>!alreadyHas(owned,item)&&!noBetter(owned,item));
  if(!open.length)return {credits:poolValue(pool)};
  let at=roll.pick*open.reduce((sum,entry)=>sum+entry.odds,0);
  for(const entry of open){at-=entry.odds;if(at<0)return {item:entry.item};}
  return {item:open.at(-1).item};
}
