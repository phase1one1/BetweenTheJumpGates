import test from 'node:test';
import assert from 'node:assert/strict';
import {recoverableAmmo,ammoReserveLimit} from './boarding-ammo.mjs';
import {createWorld,addPilot} from './flight.mjs';
import {lootOrder} from './boarding-loot.mjs';
import {serviceOrder} from './port-services.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {trainingResponse} from './flight-combat.mjs';

test('real finite NPC fits use remaining counts and never manufacture spent rounds',()=>{
  assert.deepEqual(recoverableAmmo({hullId:'sentri'}),[{ammoId:'mediumMissile',quantity:4}]);
  assert.deepEqual(recoverableAmmo({hullId:'sentri',npcGroups:[{ammo:0}]}),[]);
  assert.deepEqual(recoverableAmmo({hullId:'omega'}),[{ammoId:'mediumMissile',quantity:4}]);
  assert.deepEqual(recoverableAmmo({hullId:'omega',npcSecondaryMounts:[{ammo:1},{ammo:0}]}),[{ammoId:'mediumMissile',quantity:1}]);
  assert.deepEqual(recoverableAmmo({hullId:'dagkar',mainAmmo:20}),[{ammoId:'mediumMissile',quantity:5}]);
  assert.deepEqual(recoverableAmmo({hullId:'sentri',resistanceMissiles:true,mainAmmo:1,npcGroups:[{ammo:0}]}),[{ammoId:'heavyMissile',quantity:1}]);
  assert.deepEqual(recoverableAmmo({hullId:'sentri',resistanceMissiles:true,mainAmmo:0,npcGroups:[{ammo:0}]}),[]);
});
test('a real resistance missile launcher spends its last round and cannot fire it twice',()=>{
  const w=createWorld('new_harbor');addPilot(w,'pilot','Pilot');const p=w.pilots.get('pilot');
  Object.assign(p,{x:8000,y:0,z:300,docked:false});
  const ship={id:'resistance-test',kind:'raider',hullId:'sentri',x:8000,y:0,z:0,yaw:0,pitch:0,roll:0,hull:80,boardable:true,aggressor:p.id,resistanceMissiles:true,mainAmmo:1,responseDelay:0};
  w.traffic.push(ship);trainingResponse(w,.1);
  assert.equal(ship.mainAmmo,0);assert.equal(w.shots.filter(s=>s.ownerId===ship.id&&s.weaponId==='heavyGuided').length,1);
  ship.responseDelay=0;trainingResponse(w,.1);
  assert.equal(w.shots.filter(s=>s.ownerId===ship.id&&s.weaponId==='heavyGuided').length,1);
  assert.deepEqual(recoverableAmmo({...ship,npcGroups:[{ammo:0}]}),[]);
});
test('a finite two-shot NPC salvo cannot fire more than its one surviving round',()=>{
  const w=createWorld('new_harbor');addPilot(w,'pilot','Pilot');const p=w.pilots.get('pilot');Object.assign(p,{x:8000,y:0,z:300,docked:false});
  const ship={id:'last-round',kind:'raider',hullId:'dagkar',x:8000,y:0,z:0,yaw:0,pitch:0,roll:0,hull:80,boardable:true,aggressor:p.id,mainAmmo:1,responseDelay:0};
  w.traffic.push(ship);trainingResponse(w,.1);
  assert.equal(ship.mainAmmo,0);assert.equal(w.shots.filter(s=>s.ownerId===ship.id&&s.weaponId==='dagkarMissile').length,1);
});

test('shared ammo claims are fenced, bounded, and roll back with the manifest',()=>{
  const world=createWorld('new_harbor');addPilot(world,'a','Ada');addPilot(world,'b','Ben');
  const a=world.pilots.get('a'),b=world.pilots.get('b');
  for(const p of [a,b])Object.assign(p,{x:8000,y:0,z:0,speed:0,docked:false,jump:null});
  const target={id:'ammo-prize',hullId:'sentri',x:8000,y:0,z:30,hull:5,boardable:true,disabled:true,boardingState:'plundered',lootManifest:{revision:0,cargo:[],items:[],ammo:recoverableAmmo({hullId:'sentri'})}};
  world.traffic.push(target);
  const order={action:'takeLoot',targetId:target.id,revision:0,ammoId:'mediumMissile',quantity:2};
  assert.throws(()=>lootOrder(world,a,order,()=>{throw Error('offline');}),/offline/);
  assert.equal(a.account.ammoReserve,undefined);assert.equal(target.lootManifest.ammo[0].quantity,4);
  assert.equal(lootOrder(world,a,order),true);assert.equal(lootOrder(world,b,order),false);
  b.account.ammoReserve={mediumMissile:ammoReserveLimit('mediumMissile')-1};
  assert.equal(lootOrder(world,b,{action:'takeLoot',targetId:target.id,revision:1,allThatFits:true}),true);
  assert.equal(b.account.ammoReserve.mediumMissile,ammoReserveLimit('mediumMissile'));assert.equal(target.lootManifest.ammo[0].quantity,1);
  assert.equal(lootOrder(world,b,{...order,revision:2,quantity:1}),false);
  assert.equal(lootOrder(world,a,{...order,revision:2,quantity:1}),true);
});

test('rearm loads only compatible reserve, respecting mount capacity and order fencing',()=>{
  const world=createWorld();addPilot(world,'a','Ada');const p=world.pilots.get('a');
  Object.assign(p,{docked:true,portId:'station',ammo:0});
  const fit=resolvePilotLoadout(p),gun=fit.secondary,ammoId=gun.ammo;
  p.account.ammoReserve={[ammoId]:4,heavyMissile:3};
  serviceOrder(p,{id:1,action:'loadReserve',mountId:gun.mountId,ammoId:'heavyMissile',quantity:1},world);
  assert.equal(p.ammo,0);assert.equal(p.account.ammoReserve.heavyMissile,3);
  serviceOrder(p,{id:2,action:'loadReserve',mountId:gun.mountId,ammoId,quantity:3},world);
  serviceOrder(p,{id:2,action:'loadReserve',mountId:gun.mountId,ammoId,quantity:3},world);
  assert.equal(p.ammo,3);assert.equal(p.account.ammoReserve[ammoId],1);
  serviceOrder(p,{id:3,action:'loadReserve',mountId:gun.mountId,ammoId,quantity:gun.rounds},world);
  assert.equal(p.ammo,3);assert.equal(p.account.ammoReserve[ammoId],1);
  p.account.localHeat={epsilon:2};serviceOrder(p,{id:4,action:'loadReserve',mountId:gun.mountId,ammoId,quantity:1},world);
  assert.match(p.account.receipt,/warrant/i);assert.equal(p.ammo,3);assert.equal(p.account.ammoReserve[ammoId],1);
});
