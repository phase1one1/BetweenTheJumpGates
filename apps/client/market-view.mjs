// Pure logic of the Trading post screen: rows, defaults, totals and port pinning. No DOM, so Node tests import it.
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {commodityTotal} from '../../packages/sim/market-quotes.mjs';
import {allocateCargo,aboardWing,commodityAboard,marketHolds,originOf} from '../../packages/sim/market-cargo.mjs';
import {completeQuote,crewReserve,destinationWithCargo,marketPlan} from '../../packages/sim/market-plan.mjs';
import {oreSalePrice} from '../../packages/sim/mining.mjs';
import {occupiedHold} from '../../packages/sim/cargo.mjs';
import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {hyperRatingOfFit,routeLengthMilli,transitSeconds} from '../../packages/sim/hyperspace.mjs';
import {frontierRaiderSystems} from '../../packages/sim/raider-encounters.mjs';
import {itinerary,reachableSystems} from './chart-routes.mjs';

export const parseQuantity=text=>{
  const n=Math.floor(Number(String(text??'').replace(/[^\d]/g,'')));
  return Number.isSafeInteger(n)&&n>0?n:0;
};

// Holds used and total across the captain and every hired ship.
export function holdSummary(pilot){
  const holds=marketHolds(pilot,false);
  const used=holds.reduce((n,h)=>n+occupiedHold(h.owner),0);
  return {used,total:used+holds.reduce((n,h)=>n+h.free,0)};
}

// Goods bought at this very port and still verified by the hold's own record.
export function boughtHere(pilot,portId,id){
  let n=0;
  for(const {owner} of marketHolds(pilot,false)){
    const count=commodityAboard(owner,id),origin=originOf(owner,id);
    if(count>0&&origin?.quantity===count&&origin.portId&&origin.portId===portId)n+=count;
  }
  return n;
}

// One entry per good aboard. `accepted` is what this port takes now (0 when it does not buy it).
export function cargoRows(pilot,rows,portId){
  const out=[];
  for(const [id,good] of Object.entries(commodities.goods)){
    const aboard=aboardWing(pilot,id);
    if(!(aboard>0))continue;
    const row=rows.find(r=>r.id===id);
    const room=row?Math.max(0,2*row.initialStock-row.stock):0;
    const accepted=row&&commodityTotal(row,'sell',1)!==null?Math.min(aboard,room):0;
    const here=boughtHere(pilot,portId,id);
    out.push({id,name:good.name,aboard,here,elsewhere:aboard-here,accepted,row});
  }
  return out;
}

export function sellDefault(entry){
  return Math.min(entry.accepted,entry.elsewhere>0?entry.elsewhere:entry.aboard);
}

export function sellRow(entry,typed){
  const quantity=typed===undefined?sellDefault(entry):parseQuantity(typed);
  const total=entry.accepted&&quantity>0&&quantity<=entry.aboard?commodityTotal(entry.row,'sell',quantity):null;
  return {quantity,total};
}

export function oreRow(pilot,port){
  const aboard=pilot.account.ore??0,price=oreSalePrice(port);
  return aboard>0?{aboard,price}:undefined;
}

// "Sell everything": every good this port accepts, except what was bought here a moment ago, plus all the ore.
export function sellEverything(pilot,rows,port){
  const lines=[];let total=0,units=0;
  for(const entry of cargoRows(pilot,rows,port.id)){
    const quantity=Math.min(entry.accepted,entry.elsewhere);
    if(!(quantity>0))continue;
    const quoteTotal=commodityTotal(entry.row,'sell',quantity);
    if(quoteTotal===null)continue;
    lines.push({commodityId:entry.id,quantity,stock:entry.row.stock,quoteTotal});
    total+=quoteTotal;units+=quantity;
  }
  const ore=oreRow(pilot,port);
  const order={action:'sellMarket',portId:port.id,lines};
  if(ore?.price){order.ore=ore.aboard;order.oreTotal=ore.aboard*ore.price;total+=order.oreTotal;units+=ore.aboard;}
  return lines.length||order.ore?{order,total,units}:undefined;
}

export function routeFacts(path,intel,pilot){
  const hops=Math.max(0,path.length-1);
  if(!hops)return {hops,time:'local run',hostile:0,raiders:false,risk:'no known hostiles'};
  const rating=hyperRatingOfFit(describePilotFit(pilot));
  const time=hops===1?'direct gate':'about '+Math.ceil(transitSeconds(routeLengthMilli(path),rating))+' s in hyperspace';
  const hostile=path.slice(1).filter(id=>intel?.stance?.[id]?.stance==='hostile').length;
  const raiders=path.slice(1).some(id=>frontierRaiderSystems.has(id));
  const risk=hostile?hostile+' hostile '+(hostile===1?'system':'systems'):raiders?'raiders seen':'no known raiders';
  return {hops,time,hostile,raiders,risk};
}

const cacheKey=(pilot,rows,intel,routes)=>JSON.stringify([
  pilot.portId,pilot.account.credits,pilot.account.crates,pilot.account.ore,pilot.account.commodityCargo,pilot.account.marketOrigin,pilot.account.marketHere,
  pilot.account.hires?.map(h=>[h.id,h.rate,h.remaining,h.release,h.capacity,h.crates,h.commodityCargo,h.marketOrigin,h.marketHere]),
  pilot.cargoCapacity,rows.map(r=>[r.id,r.stock,r.buy,r.sell]),intel?.recordVersion,intel?.records?.length,routes?.length,
]);

// Every known reachable port, best round-trip profit first. Memoised on the inputs in `memo`.
export function rankDestinations({pilot,rows,port,intel,routes,memo={}}){
  const links=intel?.recordedLinks??[];
  const key=cacheKey(pilot,rows,intel,routes??[])+'|'+port.id+'|'+links.length;
  if(memo.key===key)return memo.ranked;
  const reachable=reachableSystems(port.systemId,routes??[],links);
  const records=(intel?.records??[]).filter(r=>r.portId!==port.id&&reachable.has(r.systemId)&&r.market.some(completeQuote));
  const ranked=records.map(record=>{
    const fast=itinerary(port.systemId,record.systemId,routes??[],links);
    const safe=itinerary(port.systemId,record.systemId,routes??[],links,intel?.stance);
    const hops=Math.max(0,fast.length-1);
    const plan=marketPlan(pilot,rows,record.market,false,hops);
    const differs=safe.length>0&&safe.join()!==fast.join();
    return {record,fast,safe:differs?safe:undefined,hops,plan,fastFacts:routeFacts(fast,intel,pilot),safeFacts:differs?routeFacts(safe,intel,pilot):undefined};
  }).sort((a,b)=>b.plan.net-a.plan.net);
  memo.key=key;memo.ranked=ranked;
  return ranked;
}

// The chosen port follows the best profit until the player picks a port, edits a quantity or buys.
export function chooseDestination(selection,ranked){
  const pinned=selection.pinned?ranked.find(e=>e.record.portId===selection.destination):undefined;
  const chosen=pinned??ranked[0];
  if(!pinned)selection.pinned=false;
  selection.destination=chosen?.record.portId;
  return chosen;
}

// Three cards for the best ports; the chosen port always has one.
export function topCards(ranked,chosen,count=3){
  const top=ranked.slice(0,count);
  if(chosen&&!top.includes(chosen)&&top.length)top[top.length-1]=chosen;
  return top;
}

export function reserveFor(pilot,chosen){
  return crewReserve(pilot,chosen?chosen.hops:1);
}

// The goods the pilot's running missions still ask for (supply objectives), whatever they fetch at the next port.
export const neededGoods=system=>new Set([system?.active,...(system?.activeRuns??[])].filter(run=>run&&run.joined!==false).flatMap(run=>run.objectives??[])
  .filter(item=>item.commodityId&&item.status==='active').map(item=>item.commodityId));

// The load table. Quantities come from what the player typed, else from the plan. `needed` goods stand apart, first.
export function loadRows({pilot,rows,chosen,typed,needed=new Set()}){
  // With no known destination this is a plain list to buy from.
  const planned=new Map((chosen?.plan.out.items??[]).map(i=>[i.commodityId,i.quantity]));
  const dest=chosen?destinationWithCargo(pilot,rows,chosen.record.market).rows:[];
  const out=rows.map(row=>{
    const there=dest.find(r=>r.id===row.id);
    const sells=there&&completeQuote(there)&&completeQuote(row)?there:undefined;
    const buyOne=commodityTotal(row,'buy',1),sellOne=sells?commodityTotal(sells,'sell',1):null;
    const unitGain=buyOne!==null&&sellOne!==null?sellOne-buyOne:null;
    const text=typed.get(row.id);
    const quantity=text===undefined?planned.get(row.id)??0:parseQuantity(text);
    const cost=quantity>0?commodityTotal(row,'buy',quantity):null;
    const revenue=sells&&quantity>0?commodityTotal(sells,'sell',quantity):null;
    return {row,there:sells,buyOne,sellOne,unitGain,quantity,cost,profit:cost!==null&&revenue!==null?revenue-cost:null,pays:unitGain!==null&&unitGain>0};
  });
  const wanted=out.filter(r=>needed.has(r.row.id)),rest=out.filter(r=>!needed.has(r.row.id));
  if(!chosen)return {needed:wanted,pays:rest,loses:[]};
  rest.sort((a,b)=>(b.unitGain??-1e9)-(a.unitGain??-1e9));
  return {needed:wanted,pays:rest.filter(r=>r.pays),loses:rest.filter(r=>!r.pays)};
}

// The "Sells there" cell. No bid for even one unit means the port's stock of the good is full.
export const sellsThere=(entry,format)=>!entry.there?'Not bought':entry.sellOne===null?'No room':format(entry.sellOne);

export const canLoad=(pilot,row,quantity,cost)=>cost!==null&&allocateCargo(pilot,[{row,quantity,total:cost}],true)!==null;

// What "Buy all" would do, and which warning applies.
export function loadTotals({pilot,entries,reserve}){
  const bought=entries.filter(e=>e.quantity>0);
  const valid=bought.filter(e=>e.cost!==null);
  const cost=valid.reduce((n,e)=>n+e.cost,0);
  const lots=valid.reduce((n,e)=>n+e.quantity,0);
  const credits=pilot.account.credits;
  const left=credits-cost,spare=left-reserve;
  const fits=!valid.length||allocateCargo(pilot,valid.map(e=>({row:e.row,quantity:e.quantity,total:e.cost})),true,true)!==null;
  const status=!lots?'none':bought.length>valid.length?'invalid':left<0?'short':!fits?'nofit':spare<0?'reserve':'ok';
  return {lots,cost,left,spare,reserve,status,
    order:{action:'loadMarket',portId:pilot.portId,lines:valid.map(e=>({commodityId:e.row.id,quantity:e.quantity,stock:e.row.stock,quoteTotal:e.cost}))}};
}

// A purchase that is not a trade (a sealed container): does it dip into the held crew pay?
export function spendNote(credits,price,reserve){
  const left=credits-price,dip=Math.max(0,reserve-left);
  return {left,dip,affordable:left>=0,covered:dip===0};
}
