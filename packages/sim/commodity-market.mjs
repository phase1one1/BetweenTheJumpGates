import config from '../../content/systems/commodities.json' with {type:'json'};
import {worldGraph,zoneQuotesFor} from './consequences.mjs';
import {effectivePrices,warEconomyView} from './war-economy.mjs';
import {navyName,systemNavy} from './npc-engagement.mjs';
import {allocateCargo,applyTransfer,commodityAboard} from './market-cargo.mjs';
import {commercialContext} from './commercial-terms.mjs';
import {suppliers} from './faction-benefits.mjs';
import {activeIncidentRelief,receiveIncidentRelief} from './incident-relief.mjs';
import {oreSalePrice,sellOreUnits} from './mining.mjs';
export {commodityAboard} from './market-cargo.mjs';

import {commodityRows,commodityTotal,hasMarket} from './market-quotes.mjs';
export {commodityRows,commodityTotal,configureMarkets,tickMarketRecovery} from './market-quotes.mjs';

const sealId='pressure-seals';
const positiveInteger=value=>Number.isSafeInteger(value) && value>0;

function sellTransfer(transfer,portId,world){
  const origin=transfer.owner.marketOrigin?.[transfer.line.row.id]?.portId;
  const imported=applyTransfer(transfer,false,portId);
  // The incident affects the whole system, so its own supply cannot satisfy it.
  const local=world?.sites?.some(site=>site.kind==='port'&&site.id===origin);
  return {imported,incidentImports:local?0:imported};
}

// loadMarket buys and sellMarket sells several lines as one atomic order.
// sellMarket may also carry `ore` (a count) and `oreTotal`, sold at the port's ore price.
// `port` is only needed for ore.
export function commodityOrder(pilot, order, world, port) {
  const legacy = (order.action==='buy' || order.action==='sell') && order.commodityId===undefined && order.quantity===undefined;
  const loading=order.action==='loadMarket';
  const batch=loading || order.action==='sellMarket';
  if (!legacy && !batch && order.action!=='buyCommodity' && order.action!=='sellCommodity') return false;
  const a = pilot.account;
  const buying = loading || order.action==='buy' || order.action==='buyCommodity';
  // P5: the quote the pilot saw is the effective one (mission * war * influence bias); a bare world is exactly the old missionPrices.
  const rows = commodityRows(pilot.portId,world?.marketStock?.[pilot.portId],world?effectivePrices(world):undefined,zoneQuotesFor(a,pilot.portId,world),commercialContext(a,pilot.portId,world?.systemId,world));
  const requested=batch?order.lines:[order];
  const ore=!buying&&batch&&order.ore!==undefined?order.ore:0;
  const orePrice=ore?oreSalePrice(port):0;
  const rejected=()=>{
    a.receipt = 'Market quote unavailable or changed. Review the current market before ordering.';
    return true;
  };
  if(!Array.isArray(requested) || (!requested.length && !ore) || requested.length>rows.length ||
    (ore!==0 && (!positiveInteger(ore) || !orePrice || ore>(a.ore??0) || order.oreTotal!==ore*orePrice)) ||
    (!legacy && (!world || order.portId!==pilot.portId)) || world?.dockingClosed || world?.tradeRestricted)return rejected();
  const lines=[];
  let total=0;
  for(const request of requested){
    const row=rows.find(item=>item.id===(legacy?sealId:request?.commodityId));
    if(!row || (!legacy && request.stock!==row.stock) || lines.some(line=>line.row.id===row.id))return rejected();
    const quantity=legacy?1:request.quantity;
    const price=commodityTotal(row,buying?'buy':'sell',quantity);
    if(price===null || ((batch || request.quoteTotal!==undefined) && request.quoteTotal!==price))return rejected();
    // Older clients send only the stock count. Check the last quote the
    // server recorded as well if the pilot has a full observation.
    if(!legacy && request.quoteTotal===undefined){
      const seen=a.portIntel?.[pilot.portId]?.market.find(item=>item.id===row.id);
      if(seen?.buy!==undefined && (seen.buy!==row.buy || seen.sell!==row.sell))return rejected();
    }
    lines.push({row,quantity,total:price});
    total+=price;
  }
  const transfers=allocateCargo(pilot,lines,buying,loading);
  const credits=a.credits+(buying?-total:total+ore*orePrice);
  if(!transfers || !Number.isSafeInteger(credits) || credits<0){
    a.receipt = 'Market order declined. Check stock, funds and available hold space.';
    return true;
  }
  // Each line earns its own shortage and incident relief from its own imported units.
  const relief=new Map();
  for(const transfer of transfers){
    if(buying)applyTransfer(transfer,true,pilot.portId);
    else{
      const sale=sellTransfer(transfer,pilot.portId,world);
      const entry=relief.get(transfer.line.row.id)??{row:transfer.line.row,imported:0,incidentImports:0};
      entry.imported+=sale.imported;
      entry.incidentImports+=sale.incidentImports;
      relief.set(entry.row.id,entry);
    }
  }
  a.credits=credits-ore*orePrice;
  if(ore)sellOreUnits(a,orePrice,ore);
  if(world)for(const {row,quantity} of lines){
    ((world.marketStock??={})[pilot.portId]??={})[row.id]=row.stock+(buying?-quantity:quantity);
  }
  a.receipt = legacy ? (buying ? 'One crate loaded.' : 'One crate delivered to stores.')
    : [...lines.map(({row,quantity})=>row.name+' × '+quantity),...(ore?['Ore × '+ore]:[])].join(', ')+(buying ? ' loaded for ' : ' sold for ')+(buying?total:total+ore*orePrice)+' cr.';
  if(!buying && world)for(const {row,imported,incidentImports} of relief.values())if(imported)creditDelivery(world,pilot,pilot.portId,row,imported,incidentImports);
  return true;
}

// War and incident shortages share one standing award per port, good and relief day.
function creditDelivery(world,pilot,portId,row,imported,incidentImports){
  const graph=worldGraph(world);
  const account=pilot.account;
  const incident=incidentImports&&activeIncidentRelief(graph,world.systemId,row.id);
  const relief=receiveIncidentRelief(graph,world,incident,incidentImports,pilot.name);
  if(relief)account.receipt+=' '+relief.delivered+(relief.delivered===1?' lot':' lots')+' counted toward shortage relief. '+
    (relief.remaining?relief.remaining+' still needed.':'Temporary shortage cleared.');
  const shortage=warEconomyView(graph,world.systemId)?.shortage.find(item=>item.id===row.id);
  const localNavy=systemNavy(world);
  const need=shortage&&localNavy?Math.ceil(row.initialStock*shortage.pct/100):0;
  const warImports=need?Math.min(imported,row.initialStock+need-row.stock):0;
  const threshold=Math.max(3,Math.ceil(row.initialStock/10));
  if(Math.max(warImports,relief?.delivered??0)<threshold)return;
  const faction=localNavy??commercialContext(account,portId,world.systemId,world).faction;
  const day=Math.floor((graph?.clock??0)/3600);
  if(world.marketRelief?.day!==day)world.marketRelief={day,credited:{}};
  if(account.marketRelief?.day!==day)account.marketRelief={day,counts:{}};
  const granted=world.marketRelief.credited;
  const counts=account.marketRelief.counts;
  const key=portId+'/'+row.id;
  const standing=account.missionStanding??={};
  if(granted[key] || counts[faction]>=3 || standing[faction]>=100)return;
  granted[key]=true;
  counts[faction]=(counts[faction]??0)+1;
  standing[faction]=Math.min(100,(standing[faction]??0)+1);
  const name=localNavy?navyName(localNavy):suppliers[faction].name;
  account.receipt+=' '+name+' standing +1 ('+standing[faction]+') for shortage relief.';
}

// A departing hire uses the local bid and consumes the same finite demand
// as a manual sale. A broker clears unlisted, excess or embargoed goods at
// a conservative salvage bid capped below cost, never a second full market.
export function settleHireCargo(world,pilot,hire){
  const account=pilot.account;
  const site=world.sites?.filter(s=>s.kind==='port' && !s.destroyed && hasMarket(s.id))
    .sort((a,b)=>distance(a)-distance(b))[0];
  function distance(s){return Math.hypot(pilot.x-s.x,pilot.y-s.y,pilot.z-s.z);}
  const portId=pilot.docked?pilot.portId:site?.id;
  const open=portId && !world.tradeRestricted && !world.dockingClosed && !world.sites?.some(s=>s.id===portId && s.destroyed);
  const rows=open?commodityRows(portId,world.marketStock?.[portId],effectivePrices(world),zoneQuotesFor(account,portId,world),commercialContext(account,portId,world.systemId,world)):[];
  const sales=[];
  let amount=0;
  for(const id of Object.keys(config.goods)){
    const count=commodityAboard(hire,id);
    if(!positiveInteger(count))continue;
    const row=rows.find(item=>item.id===id);
    const sold=row?Math.max(0,Math.min(count,2*row.initialStock-row.stock)):0;
    const origin=hire.marketOrigin?.[id];
    const cost=origin?.unitCost??1;
    const bid=row?commodityTotal(row,'sell',sold)??0:0;
    // No arbitrage by paying for goods at a berth then releasing a still
    // local ship there after waiting for the quote to move.
    const paid=origin && (!origin.portId || origin.portId===portId)?Math.min(bid,cost*sold):bid;
    const salvage=Math.max(1,Math.floor(Math.min(cost,row?.sell??cost)*.5));
    amount+=paid+(count-sold)*salvage;
    if(sold)sales.push({owner:hire,line:{row},count:sold});
  }
  if(!Number.isSafeInteger(account.credits+amount))throw Error('Invalid freight settlement');
  for(const transfer of sales){
    const {line:{row},count}=transfer;
    ((world.marketStock??={})[portId]??={})[row.id]=row.stock+count;
    const {imported,incidentImports}=sellTransfer(transfer,portId,world);
    if(imported)creditDelivery(world,pilot,portId,row,imported,incidentImports);
  }
  account.credits+=amount;
  hire.crates=0;
  hire.commodityCargo={};
  delete hire.marketOrigin;
  return amount;
}
