// Goods for the contract board: what a port may order, what those goods cost a pilot, and the emergency relief orders.
import {ports} from './port-services.mjs';
import {neighbors} from './galaxy-sortie.mjs';
import {jumpTree} from './mission-routes.mjs';
import {tradeOpen} from './campaign-era.mjs';
import {commodityRows,commodityTotal} from './market-quotes.mjs';
import {warMultiplier} from './war-economy.mjs';
import {activeIncidentReliefs} from './incident-relief.mjs';
import commodities from '../../content/systems/commodities.json' with {type:'json'};

export const contractPorts=ports.filter(port=>port.services.market);
const contractMarketAsks=new Map(contractPorts.map(port=>[port.id,new Map(commodityRows(port.id).map(row=>[row.id,row.buy]))]));
// Lower case in running text, except goods named after a place or a people (`properName`).
export const goodsText=id=>{
  const name=id==='ore'?'bulk ore':commodities.goods[id]?.name??'supplies';
  return commodities.goods[id]?.properName?name:name.toLowerCase();
};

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
const sellersOf=(port,id,year)=>contractPorts.filter(other=>other!==port&&tradeOpen(other.systemId,year)&&contractMarketAsks.get(other.id).has(id))
  .map(other=>({port:other,jumps:jumpsFrom(port.systemId).get(other.systemId)??Infinity})).filter(row=>row.jumps<=SUPPLY_REACH).sort((a,b)=>a.jumps-b.jumps);
// Supply orders ask only for goods the issuing port does not sell, so they always need a trip (or mining), and only for goods sold in reach.
export function supplyCandidates(port,year){
  const sold=goodsSoldAt(port);
  return [...supplyGoods,...specialtyGoods].filter(([id])=>!sold.has(id)&&(id==='ore'||sellersOf(port,id,year).length));
}
/** What an order costs its pilot: {jumps, cost at the nearest seller, dearest in reach}, at this year's war prices. Ore is mined, so it costs nothing. */
export function supplyCost(port,id,units,graph){
  if(id==='ore')return {jumps:0,cost:0,dearest:0};
  const rows=sellersOf(port,id,graph?.year).map(({port:seller,jumps})=>{
    const prices={[id]:warMultiplier(graph,seller.systemId,id)},row=commodityRows(seller.id,{},prices).find(entry=>entry.id===id);
    return {jumps,cost:commodityTotal(row,'buy',units)??row.buy*units};
  });
  const near=rows.filter(row=>row.jumps===rows[0].jumps);
  return {jumps:rows[0].jumps,cost:Math.min(...near.map(row=>row.cost)),dearest:Math.max(...rows.map(row=>row.cost))};
}
