import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,interactionPoint,tick} from './flight.mjs';
import {advanceClashes} from './fleet-ops.mjs';
import {recordBattleReport} from './battle-aftermath.mjs';
import {strikeContact,strikeNpcResponse} from './combat-strike.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {landingNews} from './landing-news.mjs';
import {activeLocalEffects,recordIncidentEffect,securityOf} from './local-effects.mjs';
import {activeIncidentRelief} from './incident-relief.mjs';
import {lootOrder} from './boarding-loot.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';
import {commodityRows,commodityTotal} from './commodity-market.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {effectivePrices} from './war-economy.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {distressHail,distressView,stepDistress} from './distress-rescue.mjs';
import {pickupRange,settleEncounterTransit} from './encounter-transit.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {seasonIncidents} from './encounter-seasons.mjs';
import {occupiedHold} from './cargo.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {placeAtClashContact} from './fixtures/route-clash-contact.mjs';

function visit(systemId='proxima',year=2258,seed=1,scenario='commerce-raid'){
  const world=createWorld(systemId),region=new Map([[systemId,world]]);
  const graph=region.missionGraph={year,flags:{},resolved:[]};
  worldRegions.set(world,region);
  initializeMissionSystem(region,[]);
  seedSimRandom(world,seed);
  stampWorldWar(world,year,graph.flags,false);
  addPilot(world,'w','Witness');
  const pilot=world.pilots.get('w');
  const port=world.sites.find(site=>site.kind==='port'&&!site.surface);
  for(const axis of ['x','y','z'])pilot[axis]=(world.gate[axis]+port[axis])/2;
  Object.assign(pilot,{docked:false,portId:undefined});
  tick(world,1/30);
  const clash=world.clash;
  assert.equal(clash.row,scenario);
  // A remote report becomes a live battle only when a pilot reaches it.
  for(let i=0;i<8&&clash.phase==='abstract';i++){
    placeAtClashContact(world,pilot);
    advanceClashes(world,1,{});
  }
  assert.equal(clash.phase,'live');
  const waves=world.fleetWaves.filter(wave=>clash.waveIds.includes(wave.id));
  const [attack]=waves[0].members,cargo=waves[1].members.find(ship=>ship.kind==='freighter');
  // Exercise witnessed outcomes, not a distant report with no observer.
  Object.assign(pilot,{x:cargo.x-180,y:cargo.y,z:cargo.z});
  const supplies=()=>activeIncidentRelief(graph,world.systemId,'preserved-food');
  const caches=()=>world.traffic.filter(ship=>ship.kind==='salvage');
  return {world,region,graph,pilot,clash,waves,attack,cargo,supplies,caches};
}

const killingShot={...fleetWeapons.furyPulse,damage:1000};
const attackMerchant=({world,attack,cargo})=>strikeNpcResponse(world,attack.id,cargo,cargo,killingShot,0,cargo);
const fire=({world,cargo,pilot},weapon)=>strikeContact(world,cargo,pilot.id,weapon,0,{},cargo,pilot.account,pilot.legalId);

test('a real NPC loss leaves a local shortage, one lootable canister and a factual report',()=>{
  const encounter=visit(),{world,region,pilot,clash,cargo,supplies,caches}=encounter;
  const portId=world.sites.find(site=>site.kind==='port'&&portById.get(site.id)?.services.market).id;
  const quote=()=>commodityRows(portId,world.marketStock?.[portId],effectivePrices(world)).find(row=>row.id==='preserved-food');
  const before=quote();
  attackMerchant(encounter);
  assert.ok(cargo.destroyed&&!cargo.departed);
  assert.deepEqual(supplies().relief,{total:4,remaining:4,premium:.12});
  assert.match(supplies().incident.headline,/Earth merchant ship lost/i);
  assert.match(landingNews(region,world,{routes:[]}).find(row=>row.source==='Market desk').body,/four lots of preserved food/i);
  assert.equal(activeIncidentRelief(region.missionGraph,'new_harbor','preserved-food'),undefined);
  assert.ok(quote().buy>before.buy);
  assert.ok(quote().sell>before.sell);
  assert.equal(caches().length,1);

  advanceClashes(world,clash.duration,{});
  assert.match(pilot.encounterHail.text,/merchant ship was destroyed.*Cargo canister on scopes/i);
  assert.equal(pilot.account.missionStanding,undefined);
  const [cache]=caches(),order={action:'takeLoot',targetId:cache.id,revision:0,commodityId:'preserved-food',quantity:1};
  assert.equal(lootOrder(world,pilot,order),false);
  Object.assign(pilot,{x:cache.x,y:cache.y,z:cache.z,speed:0});
  assert.equal(lootOrder(world,pilot,order),true);
  assert.equal(pilot.account.commodityCargo['preserved-food'],1);
  assert.equal(lootOrder(world,pilot,order),false);
  Object.assign(pilot,{docked:true,portId});
  const row=quote();
  serviceOrder(pilot,{id:1,portId,action:'sellCommodity',commodityId:row.id,quantity:1,
    stock:row.stock,quoteTotal:commodityTotal(row,'sell',1)},world);
  assert.equal(pilot.account.commodityCargo['preserved-food'],0);
  assert.match(pilot.account.receipt,/Preserved food × 1 sold/);
  assert.equal(supplies().relief.remaining,4);
  attackMerchant(encounter);
  assert.equal(caches().filter(ship=>!ship.destroyed).length,0);
  assert.equal(activeLocalEffects(region.missionGraph).length,1);
});

test('player damage, unobserved loss, replay and a clean escape produce no shortage or loot',()=>{
  for(const mode of ['player kill','player helped','unwitnessed','replay','escape']){
    const encounter=visit(),{world,region,pilot,cargo,clash,waves,supplies,caches}=encounter;
    if(mode==='player kill')fire(encounter,killingShot);
    else if(mode==='escape'){
      strikeNpcResponse(world,encounter.attack.id,cargo,cargo,fleetWeapons.furyPulse,0,cargo);
      Object.assign(cargo,{departed:true,destroyed:true,hull:0});
      recordBattleReport(world,clash,waves,'withdrew');
      assert.match(activeLocalEffects(region.missionGraph)[0].incident.body,/merchant ship reached the gate/i);
    }else{
      if(mode==='player helped')fire(encounter,fleetWeapons.furyPulse);
      if(mode==='unwitnessed')pilot.docked=true;
      if(mode==='replay')region.trainingReplay=true;
      attackMerchant(encounter);
    }
    assert.equal(supplies(),undefined,mode);
    assert.equal(caches().length,0,mode);
    assert.equal(pilot.account.encounterHistory,undefined,mode);
  }
});

test('a developing battle report preserves earlier local security and an existing shortage',()=>{
  const encounter=visit(),{world,graph,clash,waves,attack,cargo,supplies,caches}=encounter;
  recordIncidentEffect(graph,world.systemId,{id:'patrol'}, {type:'security',level:1});
  recordIncidentEffect(graph,world.systemId,{id:'existing-shortage'},
    {type:'price',commodityId:'preserved-food',commodityName:'Preserved food',multiplier:1.25,relief:{total:12,remaining:10,premium:.3}});
  strikeNpcResponse(world,attack.id,cargo,cargo,fleetWeapons.furyPulse,0,cargo);
  recordBattleReport(world,clash,waves,'decided');
  const report=()=>activeLocalEffects(graph).find(effect=>effect.level===0);
  assert.match(report().incident.body,/is still on our scopes/);
  assert.equal(securityOf(graph,world.systemId),1);
  attackMerchant(encounter);
  assert.equal(securityOf(graph,world.systemId),1);
  assert.equal(supplies().relief.remaining,10);
  assert.equal(caches().length,1);
  assert.match(report().incident.headline,/merchant ship lost/i);
});

test('attacking the evacuees cannot earn standing from the forces behind the attack',()=>{
  const encounter=visit('gthar_approach',2259,4,'evacuation-flight');
  const {world,clash,pilot,waves,supplies,caches}=encounter;
  const escort=waves[1].members.find(s=>s.kind==='escort');
  fire(encounter,fleetWeapons.furyPulse);
  const weapon={...fleetWeapons.furyPulse,damage:.18*(escort.maxHull+escort.maxArmor+escort.maxShield)};
  const strike=()=>strikeContact(world,escort,pilot.id,weapon,0,{},escort,pilot.account,pilot.legalId);
  strike();
  advanceClashes(world,1.2,{});
  strike();
  advanceClashes(world,clash.duration,{});
  assert.equal(pilot.account.encounterHistory,undefined);
  assert.equal(pilot.account.missionStanding,undefined);
  assert.equal(supplies(),undefined);
  assert.equal(caches().length,0);
});

test('an evacuation pod can be collected once, and pays only at a receiving berth',()=>{
  const encounter=visit('gthar_approach',2259,4,'evacuation-flight');
  const {world,region,pilot,cargo,waves,clash,supplies,caches}=encounter;
  attackMerchant(encounter);
  assert.ok(cargo.destroyed);
  assert.equal(supplies(),undefined);
  const [pod]=caches();
  assert.match(pod?.name,/Narn evacuation ship passenger pod/i);
  assert.ok(pod.id.length<=128);
  assert.ok(trafficSnapshot(world).find(ship=>ship.id===pod.id)?.disabled);
  recordBattleReport(world,clash,waves,'decided');
  assert.match(landingNews(region,world,{routes:[]}).find(row=>row.headline===cargo.name+' lost').body,/received an escape pod signal/i);
  const order={kind:'traffic',id:pod.id,eventId:pod.id,action:'rescue-transit'};
  const view=()=>distressView(world,pilot,{direct:true});
  world.frontierEncounter={type:'distress',id:'paid-relay',freighterId:'paid-transport',attackerIds:[],
    rescue:{stage:'safe',shipName:'Prior transport',window:20,crew:[{key:pilot.id,paid:true}]}};
  world.traffic.push({id:'paid-transport',x:pod.x,y:pod.y,z:pod.z,hull:100});
  Object.assign(pilot,{x:pod.x+pickupRange+1,y:pod.y,z:pod.z});
  assert.equal(view().freighterId,pod.id);
  assert.match(view().choices[0].blocked,/350 m/);
  assert.match(distressHail(world,pilot,order).line,/350 m/);
  const before=pilot.account.credits,hold=occupiedHold(pilot.account);
  pilot.x=pod.x+pickupRange-1;
  assert.match(view().choices[0].terms,/Payment on delivery.*Babylon 5.*New Harbor Exchange/);
  pilot.account.crates=pilot.cargoCapacity;
  assert.match(distressHail(world,pilot,order).line,/Free one hold unit/);
  pilot.account.crates=0;
  assert.match(distressHail(world,pilot,order,()=>{throw Error('checkpoint');}).line,/retry/);
  assert.equal(pilot.account.encounterTransit,undefined);
  assert.equal(pod.destroyed,undefined);
  assert.match(distressHail(world,pilot,order).line,/Passenger pod aboard/);
  assert.equal(pilot.account.credits,before);
  assert.equal(occupiedHold(pilot.account),hold+1);
  assert.equal(pod.destroyed,true);
  assert.match(distressHail(world,pilot,order).line,/no longer available/);
  addPilot(world,'wing','Wingmate');
  const wing=world.pilots.get('wing');
  Object.assign(wing,{x:pod.x,y:pod.y,z:pod.z,docked:false});
  assert.match(distressHail(world,wing,order).line,/no longer available/);
  assert.equal(wing.account.encounterTransit,undefined);

  const lot=pilot.account.encounterTransit,to=createWorld(lot.destination.systemId);
  assert.equal(settleEncounterTransit(to,pilot),null);
  pilot.docked=true;pilot.portId=world.sites.find(site=>site.kind==='port').id;
  assert.equal(settleEncounterTransit(world,pilot),null);
  const berth=to.sites.find(site=>site.id===lot.destination.portId);
  world.pilots.delete(pilot.id);
  to.pilots.set(pilot.id,pilot);
  Object.assign(pilot,interactionPoint(berth),{docked:false,portId:null,interactPending:true,speed:0});
  tick(to,1/30);
  assert.equal(pilot.docked,true);
  assert.equal(pilot.portId,berth.id);
  assert.match(settleEncounterTransit(to,pilot),/accepted the passengers/);
  assert.equal(pilot.account.credits,before+lot.destination.credits);
  assert.equal(pilot.account.missionStanding.civilian,lot.destination.amount);
  assert.equal(occupiedHold(pilot.account),hold);
  assert.equal(settleEncounterTransit(to,pilot),null);
});

test('a displaced passenger freighter ejects a pod only when its own NPC pursuers destroy it',()=>{
  for(const tampered of [false,true]){
    const world=createWorld('new_harbor'),region=new Map([['new_harbor',world]]);
    region.missionGraph={year:2258,flags:{},resolved:[]};
    worldRegions.set(world,region);
    stampWorldWar(world,2258,{},false);
    addPilot(world,'w','Witness');
    const pilot=world.pilots.get('w');
    Object.assign(pilot,{x:9000,y:5000,z:12000,docked:false});
    const theme=seasonIncidents.find(row=>row.id==='displaced-passengers');
    const event=launchFrontierEncounter(world,pilot,'distress',undefined,false,theme);
    const cargo=world.raiders.find(ship=>ship.id===event.freighterId);
    const attack=world.raiders.find(ship=>event.attackerIds.includes(ship.id));
    Object.assign(pilot,{x:cargo.x-150,y:cargo.y,z:cargo.z});
    if(tampered)fire({world,pilot,cargo},fleetWeapons.furyPulse);
    attackMerchant({world,attack,cargo});
    stepDistress(world,event,1);
    const pods=world.traffic.filter(ship=>ship.id.startsWith('passenger-pod-'));
    assert.equal(pods.length,tampered?0:1);
    assert.equal(event.rescue.stage,'lost');
    stepDistress(world,event,1);
    assert.equal(world.traffic.filter(ship=>ship.id.startsWith('passenger-pod-')).length,pods.length);
  }
});
