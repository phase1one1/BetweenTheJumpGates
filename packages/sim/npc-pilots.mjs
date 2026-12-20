import {commodityRows,commodityTotal} from './market-quotes.mjs';
import {effectivePrices} from './war-economy.mjs';

export const trafficSeed=id=>Array.from(id).reduce((value,char)=>(Math.imul(value,31)+char.charCodeAt(0))>>>0,0);
const commanders={
  earth:['Ruiz','Kobayashi','Bennet','Mbeki'],narn:["Ta’Kol","G’Veth","Ka’Tal","Na’Rel"],
  centauri:['Vellari','Jaddo','Cassori','Lerano'],minbari:['Tarenn','Rennel','Vesran','Nerell'],
  civilian:['Mara Sen','Alix Bell','Tomas Ray','Jana Doyle'],
  rangers:['Talan','Mira Holt','Varen','Eli Mercer'],
};

export function crewShip(craft,faction) {
  if(craft.flightCrew && (craft.kind!=='freighter' || craft.manifest))return;
  const seed=trafficSeed(craft.id);
  craft.flightCrew ??= {captain:faction==='shadow'?'Unknown':(commanders[faction] ?? commanders.civilian)[seed%4],phase:(seed%997)*.013,
    reaction:.45+(seed%9)*.085};
  if(craft.kind!=='freighter' || craft.manifest)return;
  const bulk=craft.hullId==='bulk-freighter';
  craft.cargoStock=bulk?18+seed%9:3+seed%4;
  craft.creditStock=bulk?185+seed%96:33+seed%28;
  craft.manifest={id:'pressure-seals',name:'Pressure seals',deliveries:0};
}

// A porter receives one consignment per call. Stock and cash change together;
// surviving captains carry the remainder and their new consignment across jumps.
export function exchangeConsignment(world,craft,crossing,destination) {
  if(!craft.manifest || craft.manifest.lastCall===crossing || craft.disabled || craft.destroyed)return;
  const port=world.sites.find(site=>site.kind==='port' && !site.surface);
  if(!port || port.destroyed || world.tradeRestricted || world.dockingClosed)return;
  const inventory=(world.marketStock ??= {})[port.id] ??= {};
  const rows=commodityRows(port.id,inventory,effectivePrices(world));
  if(!rows.length)return;
  craft.manifest.lastCall=crossing;
  const cargo=rows.find(row=>row.id===craft.manifest.id);
  const count=Math.min(craft.cargoStock,cargo?2*cargo.initialStock-cargo.stock:0);
  if(count>0){
    const paid=commodityTotal(cargo,'sell',count);
    inventory[cargo.id]=cargo.stock+count;
    craft.cargoStock-=count;craft.creditStock+=paid;
    craft.manifest.deliveries++;
  }
  if(craft.cargoStock)return;
  const destinationPort={epsilon:'station',new_harbor:'harbor',meridian_spur:'spur'}[destination] ?? destination+'-port';
  const accepted=new Set(commodityRows(destinationPort).map(row=>row.id));
  const offers=rows.filter(row=>row.stock && accepted.has(row.id) && row.id!==cargo?.id);
  if(!offers.length)return;
  const order=offers[(trafficSeed(craft.id)+crossing)%offers.length];
  let crates=Math.min(order.stock,craft.hullId==='bulk-freighter'?22:5);
  while(crates && commodityTotal(order,'buy',crates)>craft.creditStock)crates--;
  if(!crates)return;
  craft.creditStock-=commodityTotal(order,'buy',crates);
  inventory[order.id]=order.stock-crates;
  craft.cargoStock=crates;Object.assign(craft.manifest,{id:order.id,name:order.name});
}

export function opposingNavies(system,a,b,shadowWar) {
  if(system==='epsilon' || a===b)return false;
  if((a==='narn' && b==='centauri') || (a==='centauri' && b==='narn'))return true;
  if(!shadowWar)return false;
  const other=a==='shadow'?b:b==='shadow'?a:null;
  return ['earth','minbari','narn','rangers'].includes(other);
}
