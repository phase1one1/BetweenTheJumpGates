import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {createRegion,regionalState,registerRegionalWorld} from './regional.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {fleetDeliveryQuotes,nearestFleetYard} from './fleet-transport.mjs';

function fixture(){
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.account.credits=2000;
  pilot.account.parkedShips=[{id:'prize',portId:'harbor',loadoutId:'meridian-courier',hull:19,armor:7,ammo:3,hardwareMounts:{gun:{itemId:'owned'}},retrofit:{revision:1}}];
  let id=0;
  const quote=()=>fleetDeliveryQuotes(region,portById,world,pilot)[0];
  const send=(q,extra={})=>serviceOrder(pilot,{id:++id,action:'deliverFleetShip',...q,...extra},world);
  return {region,world,pilot,quote,send};
}
test('live quote and service delivery preserve the exact parked ship',()=>{
  const c=fixture(),q=c.quote(),ship=c.pilot.account.parkedShips[0],before=structuredClone(ship);
  assert.equal(q.jumps,1);assert.equal(q.price,150);
  assert.deepEqual(regionalState(c.region,'pilot').fleetDelivery[0],q);
  c.send(q);assert.equal(c.pilot.account.credits,1850);
  assert.deepEqual(ship,{...before,portId:'station'});
  c.send(q);assert.equal(c.pilot.account.credits,1850);
  assert.match(c.pilot.account.receipt,/changed|unavailable/i);
});
test('same system costs 50, local boarding is free, and stale or altered quotes do not charge',()=>{
  const c=fixture(),ship=c.pilot.account.parkedShips[0];ship.portId='surface';
  const q=c.quote();assert.equal(q.jumps,0);assert.equal(q.price,50);
  c.send(q,{price:0});assert.equal(c.pilot.account.credits,2000);assert.equal(ship.portId,'surface');
  c.send(q);assert.equal(c.pilot.account.credits,1950);assert.equal(ship.portId,'station');
  assert.equal(c.quote().price,0);
  c.send(c.quote());assert.equal(c.pilot.account.credits,1950);
});
test('closed, inaccessible, invalid and insufficient-funds orders leave ships and credits untouched',()=>{
  const c=fixture(),q=c.quote(),ship=c.pilot.account.parkedShips[0];
  c.region.get('new_harbor').dockingClosed=true;c.send(q);
  assert.equal(ship.portId,'harbor');assert.equal(c.pilot.account.credits,2000);
  c.region.get('new_harbor').dockingClosed=false;c.pilot.account.credits=100;c.send(c.quote());
  assert.equal(ship.portId,'harbor');assert.equal(c.pilot.account.credits,100);
  c.send(q,{shipId:'missing'});assert.equal(c.pilot.account.credits,100);
  ship.portId='unknown';assert.ok(c.quote().reason);
});
test('yard selection prefers local and rejects a closed berth',()=>{
  const c=fixture();
  assert.equal(nearestFleetYard(c.region,portById,c.world,c.pilot).portId,'station');
  c.world.dockingClosed=true;
  const yard=nearestFleetYard(c.region,portById,c.world,c.pilot);
  assert.ok(yard);assert.notEqual(yard.systemId,'epsilon');
});
test('restricted roads and patron departure are revalidated after quoting',()=>{
  const c=fixture(),privateWorld=createWorld('zhadum');
  Object.assign(privateWorld,{permit:'shadow',privatePort:{id:'zhadum-port',systemId:'zhadum',name:'Z’ha’dum',services:{hangar:{}}}});
  registerRegionalWorld(c.region,privateWorld);
  c.world.privateLinks=[{destination:'zhadum',permit:'shadow'}];
  privateWorld.privateLinks=[{destination:'epsilon'}];
  c.region.missionGraph={flags:{}};
  c.pilot.account.parkedShips[0].portId='zhadum-port';
  assert.ok(c.quote().reason);
  c.pilot.account.patrons={compact:'shadow'};
  const q=c.quote();assert.equal(q.price,150);
  c.region.missionGraph.flags['canon.ancientsDeparted']=true;
  c.send(q);assert.equal(c.pilot.account.credits,2000);
  assert.equal(c.pilot.account.parkedShips[0].portId,'zhadum-port');
});
