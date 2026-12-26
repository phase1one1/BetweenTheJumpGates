import {neighbors} from './galaxy-sortie.mjs';
import {authorizedLocation,travelAuthorized} from './location-access.mjs';
import {stocked} from './faction-dealer.mjs';
import {simNow} from './sim-random.mjs';
import {privateRoads,roadExits} from './mission-lanes.mjs';

// Quotes are derived from the live worlds and never persisted with a ship.
function berth(region,ports,id) {
  const publicPort=ports.get(id);
  if(publicPort)return publicPort;
  for(const world of region.values())if(world.privatePort?.id===id)return world.privatePort;
}
function openBerth(region,port,account) {
  const world=port && region.get(port.systemId);
  return !!(world && travelAuthorized(region.missionGraph,account,world.permit) &&
    !world.dockingClosed && !world.tradeRestricted && !world.sites?.find(site=>site.id===port.id)?.destroyed);
}
export function distances(region,account,from) {
  const origin=region.get(from);
  if(!origin || !travelAuthorized(region.missionGraph,account,origin.permit))return new Map();
  const seen=new Map([[from,0]]),roads=privateRoads(account);
  for(const [id,count] of seen){
    const world=region.get(id);
    const links=[...(neighbors[id]??[]),...roadExits(roads,id),...(world.privateLinks??[]).filter(link=>authorizedLocation(account,link.permit)).map(link=>link.destination)];
    for(const next of links){
      const target=region.get(next);
      if(seen.has(next)||!target||!travelAuthorized(region.missionGraph,account,target.permit))continue;
      seen.set(next,count+1);
    }
  }
  return seen;
}
// Select a usable yard without mutating the pilot or world; prefer the current berth,
// then a yard in the current system, then the nearest accessible system.
export function nearestFleetYard(region,ports,world,pilot) {
  if(!region || !world || !pilot?.account)return null;
  const routes=distances(region,pilot.account,world.systemId);
  const candidates=[...ports.values(),...[...region.values()].flatMap(node=>node.privatePort?[node.privatePort]:[])];
  const ranked=candidates.flatMap(port=>{
    if(!stocked(port.services?.hangar,'shipyard') || !openBerth(region,port,pilot.account) || (pilot.account.localHeat?.[port.systemId]??0)>=2)return [];
    const count=routes.get(port.systemId);
    return count===undefined?[]:[{port,count}];
  }).sort((a,b)=>a.count-b.count || Number(b.port.id===pilot.portId)-Number(a.port.id===pilot.portId) || a.port.id.localeCompare(b.port.id));
  const port=ranked[0]?.port;
  return port?{systemId:port.systemId,portId:port.id,name:port.name}:null;
}
export function fleetDeliveryQuotes(region,ports,world,pilot) {
  if(!region || !world || !pilot?.docked)return [];
  const destination=berth(region,ports,pilot.portId);
  if(destination?.systemId!==world.systemId || !stocked(destination.services?.hangar,'shipyard') || !openBerth(region,destination,pilot.account) || (pilot.account.localHeat?.[world.systemId]??0)>=2)return [];
  const routes=new Map();
  return (pilot.account.parkedShips??[]).map(ship=>{
    const source=berth(region,ports,ship.portId);
    const base={shipId:ship.id,sourcePortId:ship.portId,destinationPortId:destination.id,berthName:source?.name??ship.portId};
    if(!source || !openBerth(region,source,pilot.account))return {...base,reason:'Berth unavailable'};
    if(!routes.has(source.systemId))routes.set(source.systemId,distances(region,pilot.account,source.systemId));
    const count=routes.get(source.systemId).get(destination.systemId);
    if(count===undefined)return {...base,reason:'No permitted route'};
    return {...base,jumps:count,price:source.id===destination.id?0:50+100*count};
  });
}
// Snapshot views can arrive many times per second. Refresh at most once per
// second, or immediately after an order or berth change. Settlement
// always calls the uncached quote function above.
const views=new WeakMap();
export function fleetDeliveryView(region,ports,world,pilot) {
  if(!pilot?.docked){if(pilot)views.delete(pilot);return [];}
  const now=simNow(world),old=views.get(pilot);
  if(old && old.world===world && old.portId===pilot.portId && old.order===pilot.account.lastOrder && now>=old.at && now-old.at<1000)return old.quotes;
  const quotes=fleetDeliveryQuotes(region,ports,world,pilot);
  views.set(pilot,{world,portId:pilot.portId,order:pilot.account.lastOrder,at:now,quotes});
  return quotes;
}
export function deliverFleetShip(region,ports,world,pilot,order) {
  const quote=fleetDeliveryQuotes(region,ports,world,pilot).find(row=>row.shipId===order.shipId);
  const ship=pilot.account.parkedShips?.find(row=>row.id===order.shipId);
  if(!quote || !ship || quote.reason || quote.sourcePortId===quote.destinationPortId ||
     order.sourcePortId!==quote.sourcePortId || order.destinationPortId!==quote.destinationPortId ||
     order.jumps!==quote.jumps || order.price!==quote.price)
    return 'Delivery quote changed or is unavailable. Refresh the Shipyard and try again.';
  if(!Number.isFinite(pilot.account.credits) || pilot.account.credits<quote.price)return 'Insufficient credits for fleet delivery.';
  pilot.account.credits-=quote.price;
  ship.portId=quote.destinationPortId;
  views.delete(pilot);
  return 'Ship delivered to this berth for '+quote.price+' cr. Its condition and equipment are unchanged.';
}
