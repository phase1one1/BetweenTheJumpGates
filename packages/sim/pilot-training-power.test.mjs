import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {resolvePilotLoadoutSafe} from './flight-content.mjs';
import {serviceScreen} from './flight-combat.mjs';
import {shipShopOrder} from './ship-shop.mjs';
import {refreshTrainingPower,trainingCapacitorMax,trainingShieldMax} from './pilot-training-power.mjs';

function setup(){
  const world=createWorld();addPilot(world,'p','Pilot','meridian-courier');
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'station',defensePower:.5,shieldDelay:0});
  return pilot;
}
test('trained capacity tracks a real fitted shield, preserving condition across allocation and refund',()=>{
  const p=setup(),fit=resolvePilotLoadoutSafe(p);p.shield=p.maxShield/2;p.capacitor=50;
  p.account.training={ranks:{'shield-1':5,'charge-1':5}};
  refreshTrainingPower(p,fit,{});
  assert.equal(p.maxShield,fit.shield*1.2);assert.equal(p.shield,p.maxShield/2);
  assert.equal(trainingCapacitorMax(p.account),125);assert.equal(p.capacitor,trainingCapacitorMax(p.account)/2);
  const previous=p.account.training.ranks;p.account.training.ranks={};refreshTrainingPower(p,fit,previous);
  assert.equal(p.maxShield,fit.shield);assert.equal(p.shield,fit.shield/2);assert.equal(p.capacitor,50);
  assert.equal(trainingShieldMax({shield:0},{training:{ranks:{'shield-1':5}}}),0);
});
test('real shield recharge obeys delay, low-shield threshold and powered fit',()=>{
  const stock=setup(),trained=setup();trained.account.training={ranks:{'shield-2':5,'shield-3':5}};
  for(const p of [stock,trained]){p.shield=p.maxShield*.2;p.shieldDelay=1;}
  const before=trained.shield;serviceScreen(trained,.5);assert.equal(trained.shield,before);
  stock.shieldDelay=0;trained.shieldDelay=0;const a=stock.shield,b=trained.shield;
  serviceScreen(stock,.1);serviceScreen(trained,.1);
  assert.ok(trained.shield-b>stock.shield-a);assert.ok(trained.shield<=trained.maxShield);
});
test('outfitter refit preserves damage fraction and applies training to fitted shield',()=>{
  const p=setup();p.account.credits=10000;p.account.training={ranks:{'shield-1':5}};
  refreshTrainingPower(p,resolvePilotLoadoutSafe(p),{});p.shield=p.maxShield*.4;
  shipShopOrder(p,{action:'buyOutfit',id:1,outfitId:'compactScreen'},{hangar:{}},'epsilon');
  const fit=resolvePilotLoadoutSafe(p);assert.equal(p.maxShield,fit.shield*1.2);
  assert.ok(Math.abs(p.shield/p.maxShield-.4)<1e-9);
});
test('switching a previously parked ship updates its shield maximum without healing',()=>{
  const p=setup();p.account.credits=10000;
  const order=(id,action,fields={})=>shipShopOrder(p,{id,action,...fields},{hangar:{}},'epsilon');
  order(1,'buyFleetHull',{hullId:'swift'});
  const parked=p.account.parkedShips[0];assert.ok(parked.shield>0);parked.shield*=.4;
  p.account.training={ranks:{'shield-1':5}};refreshTrainingPower(p,resolvePilotLoadoutSafe(p),{});
  order(2,'switchHull',{shipId:parked.id});
  assert.equal(p.maxShield,resolvePilotLoadoutSafe(p).shield*1.2);
  assert.ok(Math.abs(p.shield/p.maxShield-.4)<1e-9);
});
