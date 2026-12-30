import {commodityRows,commodityTotal} from './commodity-market.mjs';
import {portById} from './port-services.mjs';
import {groundLookOf,openPort} from './ground-look.mjs';
import {stocked} from './ship-shop.mjs';
import {authorizedLocation,travelAuthorized} from './location-access.mjs';
import {simNow} from './sim-random.mjs';
import {effectivePrices} from './war-economy.mjs';
import {worldGraph,zoneQuotesFor} from './consequences.mjs';
import {commercialContext} from './commercial-terms.mjs';

const lastBerth=new WeakMap();

export function observeBerth(world,pilot,now=simNow(world)) {
  if(!pilot.docked || pilot.jump || !authorizedLocation(pilot.account,world.permit)) {
    lastBerth.delete(pilot);
    return;
  }
  const graph=worldGraph(world),port=openPort(world.privatePort ?? portById.get(pilot.portId),graph&&groundLookOf(graph,world.systemId));
  if(!port || port.id!==pilot.portId || port.systemId!==world.systemId)return;
  const stock=world.marketStock?.[port.id] ?? {};
  const warrant=(pilot.account.localHeat?.[world.systemId] ?? 0)>=2;
  const zones=zoneQuotesFor(pilot.account,port.id,world);
  const prices=effectivePrices(world),terms=commercialContext(pilot.account,port.id,port.systemId,world);
  const signature=JSON.stringify([port.id,Object.keys(port.services),!!world.tradeRestricted,!!world.dockingClosed,warrant,stock,
    graph?.worldRevision,graph?.year,prices,zones,terms]);
  if(lastBerth.get(pilot)===signature)return;
  lastBerth.set(pilot,signature);
  const records=pilot.account.portIntel ??= {};
  const existing=records[port.id];
  const observedAt=Math.max(now,(existing?.observedAt ?? 0)+1);
  const services=['News feed'], market=[];
  const svc=port.services;
  let restriction=null;
  if(world.dockingClosed)restriction='Port closed to arrivals';
  else if(world.tradeRestricted)restriction='Emergency docking only; commercial services suspended';
  if(!world.tradeRestricted && !world.dockingClosed) {
    if(svc.bar)services.push(svc.bar.name);
    if(stocked(svc.hangar,'shipyard') && !warrant)services.push('Shipyard');
    if(stocked(svc.hangar,'outfitter')) {
      if(!warrant)services.push('Outfitter · '+svc.hangar.name);
      else if(svc.hangar.repair || svc.hangar.rearm)services.push('Maintenance · '+svc.hangar.name);
    }
    if(warrant && svc.hangar)restriction='Local warrant suspends hull exchange and refitting';
    if(svc.market) {
      services.push('Trading post · '+svc.market.name);
      for(const row of commodityRows(port.id,stock,prices,zones,terms))
        market.push({id:row.id,name:row.name,bid:commodityTotal(row,'sell',1),ask:commodityTotal(row,'buy',1),
          stock:row.stock,buy:row.buy,sell:row.sell,initialStock:row.initialStock});
    }
    if(svc.missions)services.push('Contracts terminal · '+svc.missions.name);
  }
  records[port.id]={systemId:world.systemId,portId:port.id,name:port.name,berth:port.berth,
    observedAt,services,market,restriction};
  pilot.account.portIntelRevision=(pilot.account.portIntelRevision ?? 0)+1;
}

export function visiblePortIntel(region,account) {
  return Object.values(account.portIntel ?? {}).filter(entry=>{
    const world=region.get(entry.systemId);
    return world && travelAuthorized(region.missionGraph,account,world.permit);
  });
}
