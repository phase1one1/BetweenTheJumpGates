import config from '../../content/systems/commodities.json' with {type:'json'};
import {accessStationAtPort,worldGraph,zoneCommodityQuotes} from './consequences.mjs';
import {commercialRates} from './commercial-rates.mjs';

const sealId = 'pressure-seals';
const catalogs = new Map();
export const hasMarket=id=>catalogs.has(id);
const normalStocks=new Map();
const positiveInteger = value => Number.isSafeInteger(value) && value > 0;

export function configureMarkets(ports) {
  for (const port of ports) {
    const market = port.services.market;
    if (!market) continue;
    const profile = config.profiles[config.portProfiles[port.id] ?? market.profile];
    if (!profile) throw new Error('Missing market profile at '+port.id);
    const quotes = {[sealId]:[market.buy,market.sell,config.sealStock],...profile,...config.localQuotes[port.id]};
    catalogs.set(port.id,Object.entries(quotes).map(([id,[buy,sell,initialStock]]) => {
      const definition = config.goods[id];
      if (!definition || !positiveInteger(definition.hold) || !positiveInteger(definition.massKg) ||
          ![buy,sell,initialStock].every(positiveInteger) || sell >= buy)
        throw new Error('Invalid market quote at '+port.id+' for '+id);
      return {id,...definition,buy,sell,initialStock};
    }));
    const zones=accessStationAtPort(port.id)?.zones.map(zone=>zone.id);
    const rows=commodityRows(port.id,{}, {},zoneCommodityQuotes(port.id,zones));
    normalStocks.set(port.id,new Map(rows.map(row=>[row.id,row.initialStock])));
  }
  for (const id of Object.keys(config.localQuotes))
    if (!catalogs.has(id)) throw new Error('Unconfigured market specialty at '+id);
}

// zoneQuotes (faction consequences P3): {commodityId:[buy,sell,stock]} sold only to pilots who can use a station zone.
// Additive: a good the port already lists is left alone, and an empty or absent map changes nothing.
function zoneEntries(portId, zoneQuotes) {
  const listed = new Set((catalogs.get(portId) ?? []).map(entry => entry.id)), out = [];
  for (const [id,[buy,sell,initialStock]] of Object.entries(zoneQuotes ?? {})) {
    const definition = config.goods[id];
    if (!definition || listed.has(id) || ![buy,sell,initialStock].every(positiveInteger) || sell >= buy) continue;
    out.push({id,...definition,buy,sell,initialStock});
  }
  return out;
}

export function commodityRows(portId, stock = {}, missionPrices = {}, zoneQuotes, context) {
  return [...(catalogs.get(portId) ?? []), ...(zoneQuotes ? zoneEntries(portId, zoneQuotes) : [])].map(entry => {
    const multiplier=Math.max(.5,Math.min(2,missionPrices[entry.id]??1));
    const baseBuy=Math.max(2,Math.ceil(entry.buy*multiplier)),baseSell=Math.max(1,Math.min(baseBuy-1,Math.floor(entry.sell*multiplier)));
    const rate=commercialRates(context?.points).trade;
    const buy=Math.max(2,Math.ceil(baseBuy*(100-rate)/100));
    // Bound every pilot's bid below the best possible ask. Stock pressure can
    // rise by one after a purchase, so this also prevents cross-pilot loops.
    const bestBuy=Math.max(2,Math.ceil(baseBuy*.95));
    const sell=Math.max(1,Math.min(bestBuy-1,Math.floor(baseSell*(100+rate)/100)));
    // The P5 war data (warSensitivity, luxury, suppliedBy) is server-side pricing input, and properName is for contract text. Neither is part of a public row.
    const {volumeM3,warSensitivity,luxury,suppliedBy,properName,...publicEntry}=entry;
    return {...publicEntry,buy,sell,stock:stock[entry.id] ?? entry.initialStock};
  });
}

// Goods a mission has taken off a shelf: a supply objective with `soldOut`, for as long as its run is active. [[portId, commodityId]]
const soldOutOf=new WeakMap();
function soldOutGoods(definition){
  if(!soldOutOf.has(definition))soldOutOf.set(definition,Object.values(definition.nodes??{}).map(node=>node.objective)
    .filter(item=>item?.type==='supply'&&item.soldOut).map(item=>[item.portId,item.commodityId]));
  return soldOutOf.get(definition);
}
// The shelf is cleared once, when the order opens. After that only recovery stops: what a pilot sells there can be bought back.
function clearShelves(world){
  const held=new Map((worldGraph(world)?.runs??[]).filter(run=>run?.stage==='active'&&run.definitionSnapshot)
    .flatMap(run=>soldOutGoods(run.definitionSnapshot)).filter(([portId])=>world.sites?.some(site=>site.id===portId)&&normalStocks.has(portId))
    .map(([portId,id])=>[portId+'/'+id,[portId,id]]));
  if(!held.size&&!world.clearedShelves)return held;
  const cleared=world.clearedShelves??=new Set();
  for(const key of cleared)if(!held.has(key))cleared.delete(key);
  for(const [key,[portId,id]] of held)if(!cleared.has(key)){
    cleared.add(key);((world.marketStock??={})[portId]??={})[id]=0;
    delete world.marketRecovery?.[portId]?.[id];
  }
  return held;
}

// One full baseline every ten simulation minutes. Keep only fractional
// progress toward the normal quantity, never a bank of future deliveries.
export function tickMarketRecovery(world,dt){
  const held=clearShelves(world);
  if(!world.marketStock || world.tradeRestricted || world.dockingClosed || !(dt>0 && Number.isFinite(dt)))return;
  for(const [portId,stock] of Object.entries(world.marketStock)){
    const normal=normalStocks.get(portId);
    if(!normal || world.sites?.some(site=>site.id===portId&&site.destroyed))continue;
    const progress=((world.marketRecovery??={})[portId]??={});
    for(const [id,count] of Object.entries(stock)){
      const target=normal.get(id);
      if(!target || !Number.isSafeInteger(count) || held.has(portId+'/'+id))continue;
      if(count===target){delete progress[id];continue;}
      const sign=Math.sign(target-count);
      const units=Math.max(0,(progress[id]??0)*sign)+target*Math.min(dt,600)/600;
      const moved=Math.min(Math.abs(target-count),Math.floor(units+1e-9));
      stock[id]=count+sign*moved;
      if(stock[id]===target)delete progress[id];
      else progress[id]=sign*Math.max(0,units-moved);
    }
  }
}

export function commodityTotal(row, action, quantity) {
  const buying = action==='buy';
  if (!positiveInteger(quantity) || quantity > (buying ? row.stock : 2*row.initialStock-row.stock)) return null;
  let total = 0;
  for (let unit=0; unit<quantity; unit++) {
    const stock = row.stock+(buying ? -unit : unit);
    const pressure = Math.trunc((row.initialStock-stock)/4);
    total += Math.max(buying ? 2 : 1,(buying ? row.buy : row.sell)+pressure);
  }
  return total;
}
