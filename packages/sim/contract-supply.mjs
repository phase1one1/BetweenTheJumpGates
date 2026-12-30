// Goods for the contract board: what a port may order, what those goods cost a pilot, and the emergency relief orders.
import {ports} from './port-services.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {jumpTree} from './mission-routes.mjs';
import {tradeOpen} from './campaign-era.mjs';
import {commodityRows,commodityTotal} from './market-quotes.mjs';
import {warMultiplier} from './war-economy.mjs';
import {waitsForDistricts} from './ground-districts.mjs';
import {activeIncidentReliefs} from './incident-relief.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};

// Ports whose market opens only when a district is rebuilt (ground-districts.mjs) post contracts then, and no other port sends a pilot there.
export const contractPorts=ports.filter(port=>port.services.market&&!waitsForDistricts(port.id));
export const waitingPorts=ports.filter(port=>port.services.missions&&waitsForDistricts(port.id));
const buyerOf=item=>[...contractPorts,...waitingPorts].find(row=>row.id===item.portId);
const contractMarketAsks=new Map(contractPorts.map(port=>[port.id,new Map(commodityRows(port.id).map(row=>[row.id,row.buy]))]));
// Lower case in running text, except goods named after a place or a people (`properName`).
export const goodsText=id=>{
  const name=id==='ore'?'bulk ore':commodities.goods[id]?.name??'supplies';
  return commodities.goods[id]?.properName?name:name.toLowerCase();
};

/** The whole order in running text: "2 units of Vree sensor glass". Every line that asks for the goods says the amount (owner 2026-12-25). */
export const orderText=(id,units)=>units+' unit'+(units===1?'':'s')+' of '+goodsText(id);

// One desk advertises each system's current need. Price the purchase order
// above real nearby asks and keep the lot small enough for a starter hold.
export function emergencySupplyOrders(graph){
  const orders=[];
  const open=id=>tradeOpen(id,graph?.year);
  for(const effect of activeIncidentReliefs(graph)){
    const {systemId,commodityId}=effect;
    if(!open(systemId)||orders.some(row=>row.systemId===systemId))continue;
    const port=contractPorts.find(p=>p.systemId===systemId&&contractMarketAsks.get(p.id).has(commodityId));
    if(!port)continue;
    const near=neighbors[systemId]??[];
    const asks=contractPorts.filter(p=>near.includes(p.systemId)&&open(p.systemId))
      .map(p=>contractMarketAsks.get(p.id).get(commodityId)).filter(Boolean);
    if(!asks.length)continue;
    orders.push({systemId,portId:port.id,incidentId:effect.incident.id,commodityId,
      quantity:Math.min(4,effect.relief.remaining),unitPay:Math.ceil(Math.max(...asks)*1.2)});
  }
  return orders;
}

// What a port's own trading post lists: its profile's goods plus its local specialties (commodities.json).
export function goodsSoldAt(port){
  const market=port?.services?.market;if(!market)return new Set();
  const profile=commodities.profiles[commodities.portProfiles[port.id]??market.profile]??{};
  return new Set([...Object.keys(profile),...Object.keys(commodities.localQuotes[port.id]??{})]);
}
// Unit counts per good. Specialties sold only at some ports come in lots of 2 or 3.
const supplyGoods=[['ore',[3,4,5]],['tungsten-concentrate',[2,3]],['preserved-food',[3,4]],['medical-supplies',[2,3]],['circuit-modules',[3,4]],['relief-cloth',[3,4]]];
const specialtyGoods=[...new Set(Object.values(commodities.localQuotes).flatMap(quotes=>Object.keys(quotes)))].map(id=>[id,[2,3]]);

const jumpTable=new Map();
export function jumpsFrom(systemId){
  if(!jumpTable.has(systemId))jumpTable.set(systemId,jumpTree(systemId).depth);
  return jumpTable.get(systemId);
}
export const SUPPLY_REACH=4;// gate jumps to the nearest seller: the trip there and back fits the half hour with room to spare
const sellersOf=(port,id,year,reach=SUPPLY_REACH)=>contractPorts.filter(other=>other!==port&&tradeOpen(other.systemId,year)&&contractMarketAsks.get(other.id).has(id))
  .map(other=>({port:other,jumps:jumpsFrom(port.systemId).get(other.systemId)??Infinity})).filter(row=>row.jumps<=reach&&row.jumps<Infinity).sort((a,b)=>a.jumps-b.jumps);
// Supply orders ask only for goods the issuing port does not sell, so they always need a trip (or mining), and only for goods sold in reach.
export function supplyCandidates(port,year){
  const sold=goodsSoldAt(port);
  return [...supplyGoods,...specialtyGoods].filter(([id])=>!sold.has(id)&&(id==='ore'||sellersOf(port,id,year).length));
}
/** The ports selling the goods that this pilot has docked at, nearest first, however far (owner 2026-12-25: a place they have not been to stays
    unknown); none for ore, which is mined. A port that ordered goods it sells itself is the nearest of all, unless the order says it is `soldOut`. `elsewhere`: an emergency order takes
    only goods bought in another system. */
function knownSellers(account,port,id,year,{elsewhere=false,soldOut=false}={}){
  const own=!soldOut&&contractMarketAsks.get(port?.id)?.has(id)?[{port,jumps:0}]:[];
  return id==='ore'?[]:[...own,...sellersOf(port,id,year,Infinity)].filter(row=>Object.hasOwn(account?.portIntel??{},row.port.id)&&(!elsewhere||row.port.systemId!==port.systemId));
}
export const knownSeller=(...args)=>knownSellers(...args)[0];
/** The seller a step sends this pilot to, the one sourceText recommends: the nearest known one, or the nearest that asks no more than the fee. */
export function sellerFor(account,item,graph,{fee=Infinity,...options}={}){
  const rows=knownSellers(account,buyerOf(item),item.commodityId,graph?.year,{...options,soldOut:item.soldOut});
  return (rows.find(row=>orderPrice(row.port,item.commodityId,item.quantity,graph)<=fee)??rows[0])?.port;
}
/** Where to get the goods, for this pilot. A seller that asks more than the `fee` is named with its price, and the nearest known one that asks less
    after it. `purse`: the pilot's credits, given on an offer, which then says when they don't cover the goods. Ore has no seller: its card says to mine it. */
export function sourceText(account,item,graph,systemNames,{fee=Infinity,purse=Infinity,...options}={}){
  if(item.commodityId==='ore')return '';
  const port=buyerOf(item),rows=knownSellers(account,port,item.commodityId,graph?.year,{...options,soldOut:item.soldOut});
  if(!rows.length)return 'You haven’t docked anywhere that sells it.';
  const place=row=>sellerText(row,systemNames,port),price=row=>orderPrice(row.port,item.commodityId,item.quantity,graph);
  const near=rows[0],asked=price(near),fair=asked>fee&&rows.find(row=>price(row)<=fee),buy=fair||near,cost=price(buy);
  return 'Nearest seller you know: '+place(near)+(asked>fee?'. '+orderCost(item.quantity,asked)+' there, more than this job pays':'')+'.'
    +(fair?' Cheaper: '+place(fair)+', about '+cost+' cr.':'')+(cost>purse?' '+(fair||asked>fee?'':orderCost(item.quantity,cost)+' there. ')+'You have '+purse+' cr.':'');
}
const orderCost=(units,cost)=>units+' unit'+(units===1?' costs':'s cost')+' about '+cost+' cr';
// What a whole order costs at one port, at this year's war prices.
function orderPrice(port,id,units,graph){
  const row=commodityRows(port.id,{},{[id]:warMultiplier(graph,port.systemId,id)}).find(entry=>entry.id===id);
  return commodityTotal(row,'buy',units)??row.buy*units;
}
// The distance is from the port that ordered the goods: the pilot may be reading this somewhere else.
const sellerText=({port:seller,jumps},systemNames,to)=>seller.name+' in '+(systemNames[seller.systemId]??seller.systemId)+(jumps?', '+jumps+' jump'+(jumps===1?'':'s')+' from '+to.name:'');
/** What an order costs its pilot: {jumps, cost at the nearest seller, dearest in reach}, at this year's war prices. Ore is mined, so it costs nothing. */
export function supplyCost(port,id,units,graph){
  if(id==='ore')return {jumps:0,cost:0,dearest:0};
  const rows=sellersOf(port,id,graph?.year).map(({port:seller,jumps})=>({jumps,cost:orderPrice(seller,id,units,graph)}));
  const near=rows.filter(row=>row.jumps===rows[0].jumps);
  return {jumps:rows[0].jumps,cost:Math.min(...near.map(row=>row.cost)),dearest:Math.max(...rows.map(row=>row.cost))};
}
