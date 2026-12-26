import assert from 'node:assert/strict';
import test from 'node:test';
import {commodityAboard,commodityRows,commodityTotal,settleHireCargo,tickMarketRecovery} from './commodity-market.mjs';
import {commercialContext} from './commercial-terms.mjs';
import {distressHail,stepDistress} from './distress-rescue.mjs';
import {recordEncounterLoss} from './encounter-outcomes.mjs';
import {seasonIncidents} from './encounter-seasons.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {addPilot} from './flight.mjs';
import {launchFrontierEncounter,releaseFrontierEncounter} from './frontier-encounters.mjs';
import {activeIncidentRelief} from './incident-relief.mjs';
import {activeLocalEffects} from './local-effects.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {systemNavy} from './npc-engagement.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {effectivePrices,warEconomyView,warLevel} from './war-economy.mjs';
import {worldRegions} from './world-region.mjs';

const medicine='medical-supplies';

function setup(systemId,year,flags={}){
  const region=seedSimRandom(createRegion(),77),world=region.get(systemId);
  const graph=initializeMissionSystem(region,[]);
  Object.assign(graph,{year,flags,clock:0});
  stampWorldWar(world,year,flags,false);
  const destination=world.sites.find(site=>site.kind==='port'&&portById.get(site.id)?.services.market).id;
  function pilot(name){
    addPilot(world,name,name);
    const p=world.pilots.get(name);
    Object.assign(p,{x:9000,y:5000,z:12000,docked:false,legalId:'seat-'+name});
    p.account.credits=10000;
    return p;
  }
  function loss(reporter,id){
    releaseFrontierEncounter(world);
    world.raiders=[]; // The last incident's ships have left; the ship budget has room again.
    const theme=seasonIncidents.find(theme=>theme.id===id);
    const event=launchFrontierEncounter(world,reporter,'distress',undefined,false,theme);
    assert.ok(event,id);
    const freighter=world.raiders.find(ship=>ship.id===event.freighterId);
    Object.assign(reporter,{x:freighter.x-180,y:freighter.y,z:freighter.z,docked:false});
    distressHail(world,reporter,{kind:'traffic',id:event.freighterId,eventId:event.id,action:'rescue-accept'});
    assert.ok(event.rescue.crew.some(row=>row.answered));
    freighter.destroyed=true;
    stepDistress(world,event,1);
    assert.equal(event.rescue.stage,'lost');
    return event;
  }
  const market=(portId)=>region.get(portById.get(portId).systemId);
  function quote(p,portId,id){
    const local=market(portId);
    return commodityRows(portId,local.marketStock?.[portId],effectivePrices(local),undefined,
      commercialContext(p.account,portId,local.systemId,local)).find(row=>row.id===id);
  }
  function order(p,portId,row,quantity,selling){
    const quoteTotal=commodityTotal(row,selling?'sell':'buy',quantity);
    assert.ok(Number.isSafeInteger(quoteTotal));
    Object.assign(p,{docked:true,portId});
    serviceOrder(p,{id:p.account.lastOrder+1,portId,action:selling?'sellCommodity':'buyCommodity',
      commodityId:row.id,quantity,stock:row.stock,quoteTotal},market(portId));
    return quoteTotal;
  }
  function trade(p,portId,id,quantity,selling=false){
    const row=quote(p,portId,id),before=p.account.credits;
    const total=order(p,portId,row,quantity,selling);
    assert.equal(p.account.credits-before,selling?total:-total);
  }
  return {world,graph,destination,pilot,loss,quote,order,trade};
}

test('a quiet incident buys real external freight from a pilot and hire while local round trips lose credits',()=>{
  const {graph,world,destination,pilot,loss,quote,order,trade}=setup('copper_exchange',2260);
  const lead=pilot('Kestrel'),next=pilot('Juniper'),local=pilot('Tern');
  const hire={id:'h1',capacity:8,remaining:600,crates:0,commodityCargo:{}};
  lead.account.hires=[hire];
  lead.account.missionCargo={quantity:lead.cargoCapacity-3};
  assert.equal(warEconomyView(graph,world.systemId),null);
  const originalBid=quote(lead,destination,medicine).sell;
  const event=loss(lead,'league-relief');
  const shortage=()=>activeIncidentRelief(graph,world.systemId,medicine);
  const original=shortage();
  assert.deepEqual(original.relief,{total:12,remaining:12,premium:.25});
  assert.match(original.incident.body,/12 lots.*about 25% higher/);
  const short=quote(next,destination,medicine);
  assert.ok(short.sell>originalBid);

  for(let trip=0;trip<3;trip++){
    const cash=local.account.credits;
    trade(local,destination,medicine,6);
    trade(local,destination,medicine,6,true);
    assert.ok(local.account.credits<cash);
    assert.equal(shortage(),original);
    assert.equal(local.account.missionStanding?.civilian??0,0);
  }

  trade(lead,'station',medicine,6);
  trade(next,'station',medicine,8);
  assert.equal(commodityAboard(lead.account,medicine),3);
  assert.equal(commodityAboard(hire,medicine),3);
  trade(lead,destination,medicine,6,true);
  const partial=shortage();
  assert.equal(partial.multiplier,1.125);
  assert.equal(partial.relief.remaining,6);
  assert.match(partial.incident.headline,/shortage easing/);
  assert.match(partial.incident.body,/Kestrel delivered 6 lots.*still need 6 lots.*about 13% higher/);
  assert.equal(lead.account.missionStanding.civilian,1);
  assert.match(lead.account.receipt,/Civilian standing \+1/);
  assert.equal(commodityAboard(hire,medicine),0);
  assert.ok(quote(next,destination,medicine).sell<short.sell);
  graph.localEffects=JSON.parse(JSON.stringify(graph.localEffects));
  tickMarketRecovery(world,600);
  assert.equal(quote(next,destination,medicine).stock,short.stock);
  order(next,destination,short,8,true);
  assert.match(next.account.receipt,/quote unavailable or changed/);
  assert.equal(commodityAboard(next.account,medicine),8);
  assert.equal(shortage().relief.remaining,6);

  trade(next,destination,medicine,8,true);
  recordEncounterLoss(world,event);
  assert.equal(shortage(),undefined);
  const [resolved]=activeLocalEffects(graph);
  assert.deepEqual(resolved.relief,{...original.relief,remaining:0});
  assert.equal(resolved.multiplier,1);
  assert.equal(resolved.untilClock,original.untilClock);
  assert.equal(resolved.untilEpoch,original.untilEpoch);
  assert.equal(resolved.incident.id,event.id);
  assert.match(resolved.incident.headline,/clinics receive.*medical supplies/);
  assert.match(resolved.incident.body,/Juniper delivered 6 lots.*premium has cleared/);
  assert.equal(next.account.missionStanding?.civilian??0,0);
  assert.equal(quote(next,destination,medicine).sell,originalBid);
  graph.clock=original.untilClock;
  assert.deepEqual(activeLocalEffects(graph),[]);
});

test('a new loss during recovery reports a setback only after a real partial delivery',()=>{
  const {world,graph,pilot,destination,trade,loss}=setup('copper_exchange',2260);
  const p=pilot('Lark'),current=()=>activeIncidentRelief(graph,world.systemId,medicine);
  loss(p,'league-relief');
  assert.doesNotMatch(current().incident.body,/back to/);
  trade(p,'station',medicine,4);
  trade(p,destination,medicine,4,true);
  assert.equal(current().relief.remaining,8);
  loss(p,'league-relief');
  assert.equal(current().relief.remaining,12);
  assert.match(current().incident.body,/back to 12 lots/);
  assert.equal(activeLocalEffects(graph).length,1);
});

test('a siege raises medicine by up to 30% and war and incident relief share one standing award',()=>{
  const {graph,world,destination,pilot,loss,trade}=setup('gorash',2259,{'canon.gorashShadowStrike':true});
  const lead=pilot('Lark');
  assert.equal(warLevel(graph,world.systemId),3);
  world.missionPrices={[medicine]:1.2};
  const baseline=effectivePrices(world)[medicine];
  loss(lead,'border-medical');
  const row=activeIncidentRelief(graph,world.systemId,medicine);
  assert.equal(row.relief.premium,.3);
  assert.equal(effectivePrices(world)[medicine],2);
  assert.match(row.incident.body,new RegExp('about '+Math.round(100*(2/baseline-1))+'% higher'));
  assert.ok(warEconomyView(graph,world.systemId).shortage.some(item=>item.id===medicine));
  trade(lead,'station',medicine,6);
  trade(lead,destination,medicine,6,true);
  const faction=systemNavy(world);
  assert.equal(lead.account.missionStanding[faction],1);
  assert.equal(lead.account.marketRelief.counts[faction],1);
  assert.equal(activeIncidentRelief(graph,world.systemId,medicine).relief.remaining,6);
});

test('repeating a loss refreshes one parts or food incident with a 15% premium',()=>{
  for(const [id,year,flags,theme,commodity] of [
    ['ragesh',2258,{},'ragesh-seed','preserved-food'],
    ['copper_exchange',2258,{},'ragesh-seed','preserved-food'],
    ['narn',2261,{'canon.narnFreed':true},'liberation-repairs','machine-spares']
  ]){
    const {world,graph,pilot,loss}=setup(id,year,flags),lead=pilot('Sparrow');
    // Let the initially crowded Ragesh fleet advance normally before the distress call.
    if(id==='ragesh')for(let i=0;i<30;i++)tickRegion(worldRegions.get(world),1);
    const first=loss(lead,theme);
    graph.clock=120;
    const second=loss(lead,theme);
    const effects=activeLocalEffects(graph);
    assert.equal(effects.some(effect=>effect.incident?.id===first.id),false);
    assert.equal(effects.length,1);
    const [effect]=effects;
    assert.equal(effect.commodityId,commodity);
    assert.equal(effect.incident.id,second.id);
    assert.equal(effect.multiplier,1.15);
    assert.equal(effect.relief.remaining,12);
    assert.match(effect.incident.body,/about 15% higher/);
  }
});

test('a departing hire clears only verified cargo at the actual berth and consumes the same quota once',()=>{
  const {world,graph,destination,pilot,loss,trade}=setup('copper_exchange',2260);
  const lead=pilot('Wren');
  const hire={id:'h1',capacity:8,remaining:600,crates:0,commodityCargo:{}};
  lead.account.missionCargo={quantity:lead.cargoCapacity};
  lead.account.hires=[hire];
  loss(lead,'league-relief');
  trade(lead,'station',medicine,6);
  lead.portId=destination;
  const proceeds=settleHireCargo(world,lead,hire);
  assert.ok(proceeds>0);
  const partial=activeIncidentRelief(graph,world.systemId,medicine);
  assert.equal(partial.relief.remaining,6);
  assert.match(partial.incident.body,/Wren delivered 6 lots/);
  assert.equal(settleHireCargo(world,lead,hire),0);
  assert.equal(activeIncidentRelief(graph,world.systemId,medicine),partial);
});
