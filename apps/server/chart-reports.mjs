import {standingOf,thresholds} from '../../packages/sim/faction-standing.mjs';
import {activeLocalEffects,securityOf,localPriceMultiplier} from '../../packages/sim/local-effects.mjs';
import {patrolForecast} from '../../packages/sim/patrol-forecast.mjs';
import {neighbors,systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {activeFleetContacts} from '../../packages/sim/fleet-roster.mjs';
import {standingDockDenied} from '../../packages/sim/dock-clearance.mjs';
import {commodityRows,commodityTotal} from '../../packages/sim/market-quotes.mjs';
import {commercialContext} from '../../packages/sim/commercial-terms.mjs';
import {effectiveMultiplier,effectivePrices,warEconomyView} from '../../packages/sim/war-economy.mjs';
import {zoneQuotesFor} from '../../packages/sim/consequences.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {travelAuthorized} from '../../packages/sim/location-access.mjs';
import {supplyDispatch} from '../../packages/sim/supply-dispatch.mjs';

function* observedMarketRows(world,account){
  const id=world.systemId,prices=effectivePrices(world);
  for(const site of world.sites){
    const port=portById.get(site.id);
    if(site.destroyed||!port?.services.market||account.portIntel?.[site.id]?.systemId!==id)continue;
    const terms=commercialContext(account,site.id,id,world);
    yield {port,rows:commodityRows(site.id,world.marketStock?.[site.id],prices,zoneQuotesFor(account,site.id,world),terms)};
  }
}

function addSupplyBids(supplies,world,account){
  const requested=supplies.filter(supply=>supply.status==='shortage');
  if(!requested.length)return;
  // Use the same first-lot bid as the trading post. Relief can change it within a traffic sample.
  for(const {port,rows} of observedMarketRows(world,account)){
    for(const supply of requested){
      const row=rows.find(row=>row.id===supply.id);
      const bid=row&&commodityTotal(row,'sell',1);
      if(bid>(supply.quote?.bid??0))supply.quote={portId:port.id,portName:port.name,bid};
    }
  }
}

// One private dispatch per visited system and pilot. The market still requotes on arrival.
const tips=new WeakMap();
function marketDispatch(world,account,graph,navy){
  if(!travelAuthorized(graph,account,world.permit)||world.privatePort)return;
  const id=world.systemId,sample=Math.floor((world.tick??0)/150);
  if(!tips.has(account))tips.set(account,new Map());
  const cache=tips.get(account),old=cache.get(id);
  if(old?.world===world&&old.sample===sample&&old.navy===navy)return old.tip;
  const shortages=warEconomyView(graph,id)?.shortage??[];
  let tip,priority=0;
  for(const {port,rows} of observedMarketRows(world,account)){
    for(const row of rows){
      const score=(shortages.find(s=>s.id===row.id)?.pct??0)+Math.max(0,1-row.stock/row.initialStock);
      const bid=commodityTotal(row,'sell',1);
      if(bid&&score>priority){priority=score;tip=port.name+' requests '+row.name+' · last bid '+bid+' cr';}
    }
  }
  cache.set(id,{world,sample,navy,tip});
  return tip;
}

// One coarse traffic sample per world per 150 simulation ticks, shared by eligible
// pilots. No names, positions, scanner contacts, mission entities or hidden fleets.
const reports=new WeakMap();
function trafficReport(world,navy){
  const sample=Math.floor((world.tick??0)/150),old=reports.get(world);
  if(old&&old.sample===sample&&old.navy===navy)return old.report;
  const live=ship=>!ship.destroyed&&!ship.disabled&&!ship.missionEntity&&!ship.withdrawal&&ship.hull>0;
  let raiders=!!world.raiders?.some(live),strength=0;
  for(const craft of activeFleetContacts(world)){
    if(!live(craft))continue;
    if(craft.fleetFaction===navy&&craft.kind==='escort')strength++;
    if(craft.fleetFaction==='outlaw'&&craft.kind==='escort')raiders=true;
  }
  const report={navy,patrol:strength>0,raiders};
  reports.set(world,{navy,sample,report,strength});
  return report;
}

// Show the effect on local conditions, never who caused it. A cycle count marks
// the next change when several jobs with different expiry dates overlap.
function conditions(graph,id,rows,world){
  // A change that lasts until the year ends has no cycle count.
  const cycles=rows.filter(row=>row.untilEpoch!==undefined).map(row=>row.untilEpoch),next=cycles.length?Math.min(...cycles)-(graph.contractEpoch??0):undefined;
  const security=securityOf(graph,id);
  const prices=[],seen=new Set();
  for(const row of rows){
    if(row.type!=='price'||!row.commodityName||seen.has(row.commodityId))continue;
    seen.add(row.commodityId);
    const base=world.missionPrices?.[row.commodityId]??1;
    const normal=effectiveMultiplier(graph,id,row.commodityId,base);
    const adjusted=effectiveMultiplier(graph,id,row.commodityId,base*localPriceMultiplier(graph,id,row.commodityId));
    const pct=Math.round(100*(adjusted/normal-1));
    if(pct&&Number.isFinite(pct))prices.push({name:row.commodityName,pct});
    if(prices.length===2)break;
  }
  return security||prices.length?{...(next!==undefined&&{next}),security,prices}:null;
}

export function systemStanceFor(region,pilot,currentSystemId){
  const out=patrolForecast(region,pilot.account),graph=region.missionGraph;
  // The forecast already resolved the occupation, even between a year change and the next tick.
  // Temporary mission allegiance affects patrols but only a required landing waives port policy.
  for(const [id,row] of Object.entries(out)){
    const navy=row.occupier??systemProfiles[id]?.culture;
    if(standingOf(pilot.account,navy)>thresholds.enemy)continue;
    const world=region.get(id);
    if(!world.dockingClosed&&world.sites.some(site=>site.kind==='port'&&standingDockDenied(world,pilot,site.id,navy)))row.berthDenied=true;
  }
  const known=new Set(Object.values(pilot.account.portIntel??{}).map(row=>row.systemId));
  if(currentSystemId)known.add(currentSystemId);
  const effects=activeLocalEffects(graph);
  const nearby=neighbors[currentSystemId]??[];
  for(const id of new Set([...known,...nearby])){
    const world=region.get(id);
    if(!world||!Object.hasOwn(systemProfiles,id)||!travelAuthorized(graph,pilot.account,world.permit))continue;
    const row=out[id]??{stance:'neutral'},navy=row.occupier??systemProfiles[id].culture;
    // News-only battle reports must not shorten a market or patrol forecast.
    const local=effects.filter(effect=>effect.systemId===id&&!(effect.type==='security'&&effect.level===0));
    const supplies=local.toReversed().map(supplyDispatch).filter(Boolean)
      .sort((a,b)=>Number(b.status==='shortage')-Number(a.status==='shortage')).slice(0,3);
    if(supplies.length)row.supplies=supplies;
    const changes=known.has(id)&&local.length&&conditions(graph,id,local,world);
    if(changes){
      row.changes=changes;
      const timed=local.filter(e=>e.untilClock!==undefined);
      if(timed.length)changes.minutes=Math.ceil((Math.min(...timed.map(e=>e.untilClock))-(graph.clock??0))/60);
      const mine=local.find(e=>e.incident&&pilot.account.encounterHistory?.some(r=>r.id===e.incident.id));
      if(mine)changes.contribution=mine.incident.headline;
    }
    if(known.has(id)&&standingOf(pilot.account,navy)>=thresholds.friendly&&row.stance!=='hostile'&&!world.tradeRestricted&&!world.dockingClosed){
      const points=standingOf(pilot.account,navy);
      row.report={...trafficReport(world,navy)};
      if(points>=thresholds.trusted&&!row.berthDenied){
        if(supplies.length&&!world.privatePort)addSupplyBids(supplies,world,pilot.account);
        const tip=supplies.some(supply=>supply.quote)?undefined:marketDispatch(world,pilot.account,graph,navy);
        if(tip)row.report.market=tip;
      }
      if(points>=thresholds.trusted&&world.clash?.phase==='live'&&world.clash.endedAt==null&&!world.clash.authored)
        row.report.battle=true;
      if(points>=thresholds.ally)row.report.strength=reports.get(world).strength;
    }
    if(changes||row.report||supplies.length)out[id]=row;
  }
  return out;
}
