import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {setMountMagazine} from '../../packages/sim/mount-controls.mjs';
import {portById,serviceOrder} from '../../packages/sim/port-services.mjs';
import {ammoOrderDefault,createAmmoRun,fillPlan,restockPlan,slotRounds} from './ammo-order.mjs';

test('full free capacity when the pilot can pay for it',()=>{
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:500}),{quantity:32,max:32});
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:64}),{quantity:32,max:32});
});
test('defaults to what the pilot can afford, and max matches',()=>{
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:20}),{quantity:10,max:10});
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:2,credits:21}),{quantity:10,max:10});
  assert.deepEqual(ammoOrderDefault({free:10,unitPrice:15,credits:44}),{quantity:2,max:2});
});
test('zero when not even one round is affordable',()=>{
  const result=ammoOrderDefault({free:32,unitPrice:2,credits:1});
  assert.equal(result.quantity,0);assert.equal(result.reason,'Not enough credits for one round');
  assert.equal(ammoOrderDefault({free:5,unitPrice:4,credits:0}).quantity,0);
});
test('test mode (free rounds) keeps the full capacity even with no credits',()=>{
  assert.deepEqual(ammoOrderDefault({free:32,unitPrice:0,credits:0}),{quantity:32,max:32});
});

// One button per weapon and one for the ship. Every plan here is carried out by the port's own orders.
const hangar=portById.get('station').services.hangar;
function seat(loadoutId='meridian-courier'){
  const world=createWorld('epsilon');world.targets=[];addPilot(world,'p','Buyer',loadoutId);
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;
  return {world,pilot};
}
const guns=pilot=>describePilotFit(pilot).weaponGroups.secondary.filter(gun=>gun.ammo);
const load=(pilot,gun,rounds)=>setMountMagazine(pilot,describePilotFit(pilot),gun,rounds);
const held=(pilot,slotId)=>slotRounds(pilot,describePilotFit(pilot),slotId).loaded;
function send({pilot,world},plan){for(const order of plan.orders)serviceOrder(pilot,{id:(pilot.account.lastOrder??0)+1,...order},world);}

test('Fill loads the rounds the pilot owns, then buys the rest',()=>{
  const ship=seat(),{pilot}=ship,[gun]=guns(pilot);load(pilot,gun,18);pilot.account.ammoReserve={[gun.ammo]:4};
  const plan=fillPlan(pilot,hangar,gun.mountId);
  assert.equal(plan.label,'Fill · 16 cr');assert.equal(plan.note,'12 needed: 4 from your reserve, 8 to buy');
  send(ship,plan);
  assert.equal(held(pilot,gun.mountId),gun.rounds);assert.equal(pilot.account.ammoReserve[gun.ammo],0);assert.equal(pilot.account.credits,5000-plan.price);
  const full=fillPlan(pilot,hangar,gun.mountId);
  assert.equal(full.label,undefined);assert.equal(full.note,'Full · 0 in reserve');assert.equal(restockPlan(pilot,hangar),undefined);
});
test('a reserve that covers it all costs nothing, whatever the pilot has',()=>{
  const ship=seat(),{pilot}=ship,[gun]=guns(pilot);load(pilot,gun,18);pilot.account.ammoReserve={[gun.ammo]:24};pilot.account.credits=0;
  const plan=fillPlan(pilot,hangar,gun.mountId);
  assert.equal(plan.label,'Load 12 from reserve · free');assert.equal(plan.note,'24 in your reserve');
  assert.equal(restockPlan(pilot,hangar).priceText,'free');
  send(ship,plan);assert.equal(held(pilot,gun.mountId),gun.rounds);assert.equal(pilot.account.ammoReserve[gun.ammo],12);assert.equal(pilot.account.credits,0);
});
test('too few credits: Fill buys what the pilot can afford, Reload all says what is missing',()=>{
  const ship=seat(),{pilot}=ship,[gun]=guns(pilot);load(pilot,gun,18);pilot.account.credits=5;
  const some=fillPlan(pilot,hangar,gun.mountId),all=restockPlan(pilot,hangar);
  assert.equal(all.priceText,all.price+' cr');
  assert.equal(some.label,'Buy 2 rounds · 4 cr');assert.equal(some.reason,'');assert.equal(all.reason,'You need 19 cr more');
  send(ship,some);assert.equal(held(pilot,gun.mountId),20);assert.equal(pilot.account.credits,1);
  const none=fillPlan(pilot,hangar,gun.mountId);
  assert.equal(none.reason,'Not enough credits for one round');assert.deepEqual(none.orders,[]);
  pilot.account.ammoReserve={[gun.ammo]:3};
  const mixed=fillPlan(pilot,hangar,gun.mountId);assert.equal(mixed.reason,'');send(ship,mixed);assert.equal(held(pilot,gun.mountId),23);
});
test('two racks of the same missile (Hyperion): own count and Fill, one shared reserve in mount order',()=>{
  const ship=seat('hyperion-fleet'),{pilot}=ship,[one,two]=guns(pilot);
  assert.equal(one.ammo,two.ammo);load(pilot,one,one.rounds-6);load(pilot,two,two.rounds-6);pilot.account.ammoReserve={[one.ammo]:8};
  for(const gun of [one,two])assert.equal(fillPlan(pilot,hangar,gun.mountId).fromReserve,6);
  const plan=restockPlan(pilot,hangar);
  assert.deepEqual(plan.fills.map(fill=>[fill.slotId,fill.fromReserve,fill.buy]),[[one.mountId,6,0],[two.mountId,2,4]]);
  assert.match(plan.list,new RegExp(one.mountId+': 6 .*; '+two.mountId+': 6 '));
  assert.equal(plan.priceText,plan.price+' cr');assert.match(plan.summary,new RegExp('^Reloaded 2 slots for '+plan.price+' cr'));
  send(ship,plan);
  for(const gun of [one,two])assert.equal(held(pilot,gun.mountId),gun.rounds);
  assert.equal(pilot.account.ammoReserve[one.ammo],0);assert.equal(pilot.account.credits,5000-plan.price);
});
test('beacons fill at the launcher and join Reload all; stored ones are counted apart',()=>{
  const ship=seat(),{pilot,world}=ship,[gun]=guns(pilot);
  serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'navBeaconLauncher'},world);pilot.account.credits=5000;
  pilot.account.ammoReserve={navBeacon:2};load(pilot,gun,18);
  const plan=fillPlan(pilot,hangar,'scanner');
  assert.deepEqual([plan.loaded,plan.max],[2,5]);assert.deepEqual(plan.orders,[{action:'buyBeacons',quantity:3}]);
  const all=restockPlan(pilot,hangar);assert.equal(all.fills.length,2);send(ship,all);
  assert.equal(held(pilot,'scanner'),5);assert.equal(held(pilot,gun.mountId),gun.rounds);assert.equal(pilot.account.credits,5000-all.price);
  pilot.account.ammoReserve.navBeacon=7;const over=fillPlan(pilot,hangar,'scanner');assert.equal(over.stored,2);assert.equal(over.label,undefined);
});
test('a mission replay answers only purchases: no reserve and no beacons in its plans',()=>{
  const {pilot}=seat(),[gun]=guns(pilot);load(pilot,gun,18);pilot.account.ammoReserve={[gun.ammo]:30};
  assert.deepEqual(fillPlan(pilot,hangar,gun.mountId,{replay:true}).orders,[{action:'rearm',quantity:12,mountId:gun.mountId}]);
  assert.deepEqual(restockPlan(pilot,hangar,{replay:true}).orders.map(order=>order.action),['rearm']);
});
test('a part without ammunition has no plan, and a port that sells none offers no button',()=>{
  const {pilot}=seat(),[gun]=guns(pilot);load(pilot,gun,18);
  assert.equal(fillPlan(pilot,hangar,'chin'),undefined);assert.equal(fillPlan(pilot,hangar,'drive'),undefined);
  assert.equal(fillPlan(pilot,{...hangar,rearm:undefined},gun.mountId).label,undefined);assert.equal(restockPlan(pilot,{...hangar,rearm:undefined}),undefined);
});
test('the buttons wait for the last order, then one line sums it up; a refusal keeps the port’s own words',()=>{
  const ship=seat(),{pilot}=ship,[gun]=guns(pilot);load(pilot,gun,18);pilot.account.ammoReserve={[gun.ammo]:4};
  let clock=0,id=pilot.account.lastOrder??0;const sent=[];
  const run=createAmmoRun(order=>{sent.push({id:++id,...order});return id;},{now:()=>clock});
  assert.equal(run.waiting(pilot),false);
  const plan=fillPlan(pilot,hangar,gun.mountId);assert.equal(run.start(plan,pilot),true);
  assert.equal(run.start(plan,pilot),false,'a second click sends nothing');assert.equal(sent.length,2);
  serviceOrder(pilot,sent[0],ship.world);assert.equal(run.waiting(pilot),true);assert.equal(run.said(pilot),'');
  serviceOrder(pilot,sent[1],ship.world);assert.equal(run.waiting(pilot),false);
  assert.equal(run.said(pilot),'Tungsten rail rod: 4 loaded from reserve, 8 bought for 16 cr.');
  load(pilot,gun,18);const next=fillPlan(pilot,hangar,gun.mountId);run.start(next,pilot);pilot.account.credits=0;
  serviceOrder(pilot,sent.at(-1),ship.world);assert.equal(run.waiting(pilot),false);assert.equal(run.said(pilot),'');
  pilot.account.credits=100;run.start(fillPlan(pilot,hangar,gun.mountId),pilot);assert.equal(run.stuck(pilot),false);
  clock+=6000;assert.equal(run.waiting(pilot),false,'an order nobody answers frees the buttons');assert.equal(run.stuck(pilot),true);
});
