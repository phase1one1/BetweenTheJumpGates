import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion} from './regional.mjs';
import {interactionPoint,tick} from './flight.mjs';
import {shipShopOrder} from './ship-shop.mjs';
import {occupiedHold} from './cargo.mjs';
import {seasonIncidents} from './encounter-seasons.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {distressHail,distressHit,distressView,stepDistress} from './distress-rescue.mjs';
import {buildEncounterTransit,cancelEncounterTransit,settleEncounterTransit} from './encounter-transit.mjs';

const fail=()=>{throw Error('checkpoint failed');};
function rescue(themeId='sealed-research'){
  const region=createRegion(),world=region.get('epsilon');
  region.missionGraph={year:2258,localEffects:[]};
  const [lead,wing]=['Ari','Sol'].map(id=>{
    joinRegion(region,id,id);
    return Object.assign(world.pilots.get(id),{x:8500,y:150,z:400,legalId:'seat-'+id});
  });
  const event=launchFrontierEncounter(world,lead,'distress',()=>.21);
  event.theme=seasonIncidents.find(item=>item.id===themeId);
  const attackers=world.raiders.filter(s=>event.attackerIds.includes(s.id));
  const freight=world.raiders.find(s=>s.id===event.freighterId);
  Object.assign(lead,{x:freight.x-350,y:freight.y,z:freight.z});
  distressHit(world,lead,attackers[0]);distressHit(world,wing,attackers[1]);
  for(const ship of attackers)ship.hull=0;
  stepDistress(world,event,0);
  const view=p=>distressView(world,p,{direct:true});
  const hail=(p,action='rescue-transit',commit,eventId=event.id)=>distressHail(world,p,
    {kind:'traffic',id:event.freighterId,eventId,action,credits:99999,quantity:0},commit);
  return {region,world,event,freight,lead,wing,view,hail};
}

test('transport requires real capacity, protects mission cargo and leaves other earned shares available',()=>{
  const {region,event,lead,wing,view,hail}=rescue('displaced-passengers');
  const a=lead.account,lot=a.missionCargo={id:'another',quantity:1};
  const start=a.credits,other=wing.account.credits,{share,choices}=view(lead),second=view(wing).share;
  const quote=choices.find(c=>c.action==='rescue-transit');
  assert.match(quote.label,/passenger/);
  hail(lead,undefined,undefined,'stale');assert.equal(a.encounterTransit,undefined);
  a.crates+=lead.cargoCapacity-occupiedHold(a);
  assert.match(view(lead).choices.find(c=>c.action==='rescue-transit').blocked,/hold/);
  hail(lead);assert.equal(a.credits,start);assert.equal(a.encounterTransit,undefined);
  a.crates--;
  const before=structuredClone(a),effects=region.missionGraph.localEffects;
  assert.match(hail(lead,undefined,fail).line,/retry/);
  assert.deepEqual(a,before);assert.equal(event.rescue.resolution,undefined);
  assert.equal(region.missionGraph.localEffects,effects);
  hail(lead);hail(lead);hail(wing);
  assert.equal(a.credits,start+share);assert.equal(occupiedHold(a),lead.cargoCapacity);
  assert.equal(a.missionCargo,lot);assert.equal(a.encounterTransit.kind,'passenger');
  assert.equal(wing.account.encounterTransit,undefined);assert.equal(wing.account.credits,other);
  assert.equal(view(wing).canClaim,true);assert.equal(view(wing).choices,undefined);
  hail(wing,'rescue-claim');assert.equal(wing.account.credits,other+second);
  assert.equal(region.missionGraph.localEffects.length,1);
});

for(const theme of ['sealed-research','displaced-passengers'])
for(const route of ['destination','alternate'])test(theme+' survives reconnect and pays on an actual '+route+' landing exactly once',()=>{
  const {region,world,lead,freight,view,hail}=rescue(theme);
  const cargo=theme==='sealed-research';
  const occupied=occupiedHold(lead.account);
  if(cargo)assert.match(view(lead).choices.find(c=>c.action==='rescue-transit').terms,/interception/);
  assert.doesNotMatch(JSON.stringify(view(lead)),/timing signature/);
  lead.x=freight.x-351;
  assert.match(hail(lead).line,/within 350 m/);
  assert.equal(lead.account.encounterTransit,undefined);
  lead.x=freight.x-350;
  hail(lead);
  const start=lead.account.credits;
  assert.equal(settleEncounterTransit(world,lead),null);
  world.pilots.delete(lead.id);
  const p={...lead,id:'returning',account:JSON.parse(JSON.stringify(lead.account))};
  const a=p.account,port=a.encounterTransit[route],arrival=region.get(port.systemId);
  assert.equal(port.amount,route==='destination'?3:2);
  arrival.pilots.set(p.id,p);
  assert.equal(a.encounterTransit.clue,undefined);
  if(cargo){
    assert.throws(()=>settleEncounterTransit(arrival,p,fail),/checkpoint/);
    assert.equal(a.encounterTransit.clue,undefined);
    assert.match(settleEncounterTransit(arrival,p),/timing signature/);
  }
  assert.equal(settleEncounterTransit(arrival,p),null);
  assert.equal(a.credits,start);
  Object.assign(p,{docked:true,portId:'wrong-berth'});
  assert.equal(settleEncounterTransit(arrival,p),null);
  const site=arrival.sites.find(s=>s.id===port.portId);
  Object.assign(p,interactionPoint(site),{docked:false,portId:null,interactPending:true,speed:0});
  tick(arrival,1/30);
  assert.equal(p.docked,true);assert.equal(p.portId,port.portId);
  const before=structuredClone(a);
  assert.throws(()=>settleEncounterTransit(arrival,p,fail),/checkpoint/);
  assert.deepEqual(a,before);
  assert.ok(settleEncounterTransit(arrival,p).includes(port.recipient));
  assert.equal(settleEncounterTransit(arrival,p),null);
  assert.equal(a.encounterTransit,undefined);assert.equal(occupiedHold(a),occupied);
  assert.equal(a.credits,start+port.credits);assert.equal(a.missionStanding[port.faction],port.amount);
  assert.equal(a.encounterHistory.length,1);
  assert.ok(a.encounterHistory[0].text.includes(port.name));
  assert.match(a.encounterHistory[0].text,cargo?/accepted the shipment.*standing/:/accepted the passengers.*standing/);
});

test('hull changes carry one reservation, destruction and voluntary surrender clear it without payment',()=>{
  const {world,lead,wing,event,hail}=rescue();
  hail(lead);
  Object.assign(lead,{docked:true,portId:'station'});
  const a=lead.account,manifest=a.encounterTransit;
  a.credits=1000;
  shipShopOrder(lead,{action:'buyFleetHull',id:1,hullId:'frontier'},{hangar:{}},world.systemId);
  shipShopOrder(lead,{action:'switchHull',id:2,shipId:a.parkedShips[0].id},{hangar:{}},world.systemId);
  assert.equal(lead.hullId,'frontier');assert.equal(a.encounterTransit,manifest);
  assert.equal(a.parkedShips[0].encounterTransit,undefined);assert.equal(settleEncounterTransit(world,lead),null);
  const balance=a.credits;
  a.shipGeneration=manifest.generation+1;
  assert.match(settleEncounterTransit(world,lead),/lost/);
  assert.equal(a.credits,balance);assert.equal(a.encounterTransit,undefined);
  const other=wing.account;
  other.encounterTransit=buildEncounterTransit(world,wing,event);
  const before=structuredClone(other);
  assert.throws(()=>cancelEncounterTransit(wing,fail),/checkpoint/);
  assert.deepEqual(other,before);
  assert.equal(cancelEncounterTransit(wing,undefined,'Surrendered.'),'Surrendered.');
  assert.equal(other.credits,before.credits);assert.equal(other.encounterTransit,undefined);
});
