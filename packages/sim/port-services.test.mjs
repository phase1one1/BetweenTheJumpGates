import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {serviceOrder} from './port-services.mjs';

test('service orders require the pilot’s own berth and cannot duplicate cargo, payment or a refit',()=>{
  const world=createWorld();
  addPilot(world,'a','Ada');
  addPilot(world,'b','Bel');
  const p=world.pilots.get('a'), peer=world.pilots.get('b');
  const buy={id:1,action:'buy'};
  serviceOrder(p,buy);
  assert.equal(p.account.crates,0);
  p.docked=true;p.portId='station';
  serviceOrder(p,buy);serviceOrder(p,buy);
  assert.equal(p.account.credits,88);
  assert.equal(p.account.crates,1);
  p.portId='surface';
  serviceOrder(p,{id:4,action:'refit',loadoutId:'meridian-surveyor'});
  assert.equal(p.loadoutId,'meridian-courier');
  serviceOrder(p,{id:6,action:'sell'});
  p.portId='station';
  assert.equal(p.account.credits,139);
  serviceOrder(p,{id:9,action:'refit',loadoutId:'meridian-surveyor'});
  serviceOrder(p,{id:9,action:'refit',loadoutId:'meridian-surveyor'});
  assert.equal(p.account.credits,99);assert.equal(p.loadoutId,'meridian-surveyor');
  assert.equal(peer.account.credits,120);
});

test('ship purchase is docked, paid, capacity checked and cannot refill or repeat',()=>{
  const world=createWorld(); addPilot(world,'buyer','Buyer');
  const p=world.pilots.get('buyer'), a=p.account;
  a.credits=400; a.crates=3;
  p.armor=p.maxArmor/2; p.hull=p.maxHull/2; p.shield=p.maxShield/2; p.ammo=2;
  serviceOrder(p,{id:1,action:'purchaseHull',hullId:'frontier'});
  assert.equal(p.hullId,'meridian'); assert.equal(a.credits,400);
  p.docked=true; p.portId='surface';
  serviceOrder(p,{id:2,action:'purchaseHull',hullId:'frontier'});
  assert.equal(p.hullId,'meridian');
  p.portId='station'; a.crates=41;
  serviceOrder(p,{id:3,action:'purchaseHull',hullId:'frontier'});
  assert.equal(p.hullId,'meridian'); assert.equal(a.credits,400);
  a.crates=3; a.credits=179; // Frontier cargo lighter costs 180 since the owner price pass (ebb6393)
  serviceOrder(p,{id:4,action:'purchaseHull',hullId:'frontier'});
  assert.equal(p.hullId,'meridian');
  a.credits=400;
  serviceOrder(p,{id:5,action:'purchaseHull',hullId:'frontier'});
  assert.equal(p.hullId,'frontier'); assert.equal(p.cockpitId,'frontier');
  assert.equal(p.cargoCapacity,40); assert.equal(a.credits,220);
  assert.equal(a.crates,3);
  assert.equal(p.armor,p.maxArmor/2); assert.equal(p.hull,p.maxHull/2); assert.equal(p.shield,p.maxShield/2); assert.equal(p.ammo,2);
  serviceOrder(p,{id:5,action:'purchaseHull',hullId:'frontier'});
  serviceOrder(p,{id:6,action:'purchaseHull',hullId:'frontier'});
  assert.equal(a.credits,220); assert.equal(p.ammo,2);
});

test('paying a local warrant unlocks refits only in that system and charges once',()=>{
  const w=createWorld();addPilot(w,'pilot','Pilot');
  const p=w.pilots.get('pilot');Object.assign(p,{docked:true,portId:'harbor'});
  p.account.localHeat={new_harbor:3,epsilon:2};
  p.account.credits=74;
  const order=(id,action)=>serviceOrder(p,{id,action,loadoutId:'meridian-rapier'});
  order(1,'refit');assert.match(p.account.receipt,/warrant/i);
  order(2,'settleWarrant');assert.equal(p.account.localHeat.new_harbor,3);
  p.account.credits=200;
  order(3,'settleWarrant');order(3,'settleWarrant');order(4,'settleWarrant');
  assert.equal(p.account.credits,125);assert.deepEqual(p.account.localHeat,{new_harbor:0,epsilon:2});
  order(5,'refit');assert.equal(p.loadoutId,'meridian-rapier');
});

test('a local fine can be paid at a port with no hangar (owner 2026-11-29, Vesari Customs House)',()=>{
  const world=createWorld('vesari_gate');
  addPilot(world,'a','Ada');
  const p=world.pilots.get('a');
  Object.assign(p,{docked:true,portId:'vesari_gate-port'});
  p.account.credits=1000;p.account.localHeat={vesari_gate:12};
  serviceOrder(p,{id:1,action:'settleWarrant'},world);
  assert.equal(p.account.credits,700);assert.equal(p.account.localHeat.vesari_gate,0);
});

test('an order id more than 10000 above the last is refused and does not block later orders (SRV-6)',()=>{
  const world=createWorld();
  addPilot(world,'a','Ada');
  const p=world.pilots.get('a');
  p.docked=true;p.portId='station';
  serviceOrder(p,{id:9e15,action:'buy'});
  serviceOrder(p,{id:10001,action:'buy'});
  assert.equal(p.account.lastOrder,0);
  assert.equal(p.account.crates,0);
  serviceOrder(p,{id:10000,action:'buy'});
  assert.equal(p.account.lastOrder,10000);
  assert.equal(p.account.crates,1);
  serviceOrder(p,{id:10001,action:'buy'});
  assert.equal(p.account.crates,2,'the next id still works');
});
