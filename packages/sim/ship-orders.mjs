// Orders for a ship: a weightless item in the locker (category 'certificate') that any shipyard turns into a new ship, parked beside the
// pilot's own. The order is the permission, so no licence, standing or stock is asked for, and it never expires.
//  - `template` names the hull of an ordinary order (and of every delivery warrant saved before orders existed).
//  - `choice` {hulls:[ids], maxValueCr, change?} instead lets the pilot pick one hull of the list worth at most that much. With `change` the
//    yard pays out what is left of the value.
import {describePilotFit,yardShipSales} from './flight-content.mjs';
import {currentHullId} from './fleet-roster.mjs';
import {prizeLoadoutId,prizeValue} from './prize-hulls.mjs';
import {parkNewShip} from './fleet-parking.mjs';

const saleOf=hullId=>yardShipSales.find(sale=>sale.hullId===hullId);
const hullFit=(hullId,pilot={account:{}})=>{const loadoutId=prizeLoadoutId(hullId);return loadoutId?describePilotFit(pilot,loadoutId):undefined;};
export const hullName=hullId=>hullFit(hullId)?.hull.name??hullId;
/** Why no order may name this hull, or ''. A ship with a single source (a commission) or a personal permit is never on order. */
export function orderHullProblem(hullId){
  if(typeof hullId!=='string'||!prizeValue(hullId)||!hullFit(hullId))return 'unknown hull '+hullId;
  const sale=saleOf(hullId);
  if(sale?.commissionOnly)return hullId+' comes only by commission';
  if(sale?.permit)return hullId+' needs a personal permit';
  return '';
}
export const isShipOrder=item=>item?.category==='certificate';
/** The hulls this order can still become. */
export function orderHulls(item){
  if(!isShipOrder(item))return [];
  const {hulls,maxValueCr}=item.choice??{};
  if(!item.choice)return orderHullProblem(item.template)?[]:[item.template];
  return Array.isArray(hulls)?hulls.filter(id=>!orderHullProblem(id)&&prizeValue(id)<=maxValueCr):[];
}
export function shipOrderItem(hullId,id){
  return {id,name:'Order for a ship: '+hullName(hullId),category:'certificate',template:hullId,rarity:'Rare',stat:0,tradeable:true};
}
export function shipChoiceOrderItem({hulls,maxValueCr,change},id){
  const problem=!Array.isArray(hulls)||!hulls.length?'a ship order needs a list of hulls':!Number.isSafeInteger(maxValueCr)||maxValueCr<1?'a ship order needs a value':
    hulls.map(hull=>orderHullProblem(hull)||(prizeValue(hull)>maxValueCr?hull+' is worth more than the order':'')).find(Boolean);
  if(problem)throw Error(problem);
  return {id,name:'Order for a ship of your choice',category:'certificate',choice:{hulls:[...new Set(hulls)],maxValueCr,...(change===true&&{change:true})},rarity:'Rare',stat:0,tradeable:true};
}
/** What the yard pays back when the order becomes this ship. */
export const orderChange=(item,hullId)=>item?.choice?.change===true&&Number.isSafeInteger(item.choice.maxValueCr)?Math.max(0,item.choice.maxValueCr-prizeValue(hullId)):0;
/** Use an order at the shipyard the pilot is docked at. Returns {ship, name, change} or {refusal}; a refusal keeps the order. */
export function redeemShipOrder(pilot,item,hullId){
  const hulls=orderHulls(item),account=pilot.account;
  if(!hulls.length)return {refusal:'This order names no ship a yard can deliver.'};
  const chosen=item.choice?hullId:hulls[0];
  if(!hulls.includes(chosen))return {refusal:'Choose one of the ships on this order.'};
  const fit=hullFit(chosen,pilot);
  if(!fit)return {refusal:'This order names no ship a yard can deliver.'};
  const ship=parkNewShip(pilot,fit,{id:'order-'+item.id});
  const change=orderChange(item,chosen);
  account.items=account.items.filter(entry=>entry.id!==item.id);
  if(change)account.credits+=change;
  return {ship,name:fit.hull.name,change};
}
/** Hull classes the pilot owns or holds an order for. */
export function ownedHulls(pilot,items=pilot.account.items??[]){
  const owned=new Set(),add=loadoutId=>{const hull=loadoutId&&describePilotFit(pilot,loadoutId)?.hullId;if(hull)owned.add(currentHullId(hull));};
  if(pilot.hullId)owned.add(currentHullId(pilot.hullId));
  add(pilot.loadoutId);
  for(const ship of pilot.account.parkedShips??[])add(ship.loadoutId);
  for(const item of items)if(isShipOrder(item)&&item.template)owned.add(currentHullId(item.template));
  return owned;
}
