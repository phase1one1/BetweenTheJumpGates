import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,tick} from './flight.mjs';
import {lootOrder} from './boarding-loot.mjs';
import {boardPirate,advanceBoarding,boardingFields,BOARDING_CHANNEL_MS,SALVAGE_CACHE_TICKS,SALVAGE_CACHES_PER_PILOT} from './boarding.mjs';
import {launchInheriting} from './flight-combat.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {advanceFleets,slotFor,fleetFits} from './faction-fleet.mjs';
import {followRoute,moveAlertTraffic} from './flight-traffic.mjs';
import {npcLimits} from './npc-performance.mjs';
import {TICK_HZ,worldClockMs} from './tick-rate.mjs';

// Code review 2026-12-01, batch D (SIM-2, SIM-5, SIM-6, SIM-8, SIM-4 equivalence checks).
const take=(target,extra)=>({action:'takeLoot',targetId:target.id,revision:target.lootManifest.revision,...extra});
function lootFixture(){
  const world=createWorld('new_harbor');addPilot(world,'a','Ada');
  const a=world.pilots.get('a');
  Object.assign(a,{x:8000,y:0,z:0,speed:0,docked:false,jump:null});
  const target={id:'loot-ship',hullId:'cargo',name:'Disabled cargo',hull:20,maxHull:100,x:8000,y:0,z:30,disabled:true,
    boardable:true,boardingState:'plundered',lootManifest:{revision:0,cargo:[{commodityId:'pressure-seals',quantity:3}],items:[]}};
  world.traffic.push(target);return {world,a,target};
}

test('SIM-2: taking pressure seals from a wreck with no crate count on the account never writes NaN',()=>{
  const {world,a,target}=lootFixture();
  delete a.account.crates;
  assert.equal(lootOrder(world,a,take(target,{commodityId:'pressure-seals',quantity:2})),true);
  assert.equal(a.account.crates,2);
});

test('SIM-2: a boarded mission ship with no stock splits no NaN shares',()=>{
  const world=createWorld('new_harbor');addPilot(world,'a','Ada');addPilot(world,'b','Ben');
  for(const id of ['a','b'])Object.assign(world.pilots.get(id),{x:9000,y:0,z:0,speed:0,docked:false,jump:null});
  const target={id:'mission-prize',kind:'freighter',hullId:'cargo',name:'Prize',hull:20,maxHull:100,armor:0,shield:0,x:9000,y:0,z:30,disabled:true,boardable:true,
    boardingState:'disabled',boardingAttempts:0,boardingRetryAt:0,boardingEndsAt:0};
  world.traffic.push(target);
  world.randomPrize=()=>0;
  boardPirate(world,world.pilots.get('a'),{action:'plunder',targetId:target.id});
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  for(const entry of target.prizeManifest)assert.ok(Number.isFinite(entry.crates) && Number.isFinite(entry.credits),'finite shares');
  for(const id of ['a','b'])assert.ok(Number.isFinite(world.pilots.get(id).account.credits));
});

test('SIM-8: the boarding channel runs on the world tick clock, not the wall clock',()=>{
  const world=createWorld('new_harbor');addPilot(world,'a','Ada');
  Object.assign(world.pilots.get('a'),{x:9000,y:0,z:0,speed:0,docked:false,jump:null});
  const target={id:'prize',kind:'freighter',hullId:'cargo',name:'Prize',hull:20,maxHull:100,armor:0,shield:0,x:9000,y:0,z:30,disabled:true,boardable:true,
    boardingState:'disabled',boardingAttempts:0,boardingRetryAt:0,boardingEndsAt:0,stock:2,cargoStock:2};
  world.traffic.push(target);world.randomPrize=()=>0;world.tick=100;
  boardPirate(world,world.pilots.get('a'),{action:'plunder',targetId:target.id});
  assert.equal(target.boardingState,'boarding');
  assert.equal(target.boardingEndsAt,worldClockMs(world)+BOARDING_CHANNEL_MS);
  advanceBoarding(world);
  assert.equal(target.boardingState,'boarding','real time passing does nothing');
  world.tick+=Math.ceil(BOARDING_CHANNEL_MS/1000*TICK_HZ);
  assert.equal(boardingFields(target,undefined,world).boardingRemainingMs,0);
  advanceBoarding(world);
  assert.equal(target.boardingState,'plundered','the channel ends after 4 s of ticks');
});

test('SIM-8: a boarding channel saved by an older build (wall-clock end time) restarts instead of hanging',()=>{
  const world=createWorld('new_harbor');addPilot(world,'a','Ada');
  Object.assign(world.pilots.get('a'),{x:9000,y:0,z:0,speed:0,docked:false,jump:null});
  const target={id:'prize',kind:'freighter',hullId:'cargo',name:'Prize',hull:20,maxHull:100,armor:0,shield:0,x:9000,y:0,z:30,disabled:true,boardable:true,
    boardingState:'boarding',boardingPilotId:'a',boardingAttempts:0,boardingRetryAt:0,boardingEndsAt:Date.now()+2000,stock:2,cargoStock:2};
  world.traffic.push(target);world.randomPrize=()=>0;
  advanceBoarding(world);
  assert.equal(target.boardingEndsAt,worldClockMs(world)+BOARDING_CHANNEL_MS);
  assert.ok(boardingFields(target,undefined,world).boardingRemainingMs<=BOARDING_CHANNEL_MS);
  world.tick+=Math.ceil(BOARDING_CHANNEL_MS/1000*TICK_HZ);
  advanceBoarding(world);
  assert.equal(target.boardingState,'plundered');
});

test('SIM-5: jettisoned caches expire after ten minutes and a pilot keeps at most five',()=>{
  const world=createWorld('new_harbor');addPilot(world,'a','Ada');
  const a=world.pilots.get('a');Object.assign(a,{x:8000,y:0,z:0,speed:0,docked:false,jump:null});a.account.crates=50;
  for(let i=0;i<8;i++)assert.equal(lootOrder(world,a,{action:'jettison',commodityId:'pressure-seals',quantity:1}),true);
  const caches=()=>world.traffic.filter(ship=>ship.kind==='salvage');
  assert.equal(caches().length,SALVAGE_CACHES_PER_PILOT,'the oldest are removed');
  assert.equal(a.account.crates,42,'jettisoning still removes the cargo from the hold');
  const oldest=caches()[0];
  tick(world,1/TICK_HZ);
  assert.equal(caches().length,SALVAGE_CACHES_PER_PILOT,'not before their time');
  for(const cache of caches())cache.expiryTicks=2;
  tick(world,1/TICK_HZ);tick(world,1/TICK_HZ);
  assert.equal(caches().length,0,'reaped when the timer runs out');
  assert.ok(SALVAGE_CACHE_TICKS===10*60*TICK_HZ && oldest);
});

test('SIM-5: a cache from an older save (no timer) gets one and then expires',()=>{
  const {world,target}=lootFixture();target.kind='salvage';
  tick(world,1/TICK_HZ);
  assert.equal(target.expiryTicks,SALVAGE_CACHE_TICKS-1);
  assert.ok(world.traffic.includes(target));
});

test('SIM-6: a route-placement tick keeps the previous velocity and derived speed never passes the hull limit',()=>{
  const world=createWorld('kar_desh_belt');stampWorldWar(world,2259,{},false);
  addPilot(world,'watcher','watcher');
  Object.assign(world.pilots.get('watcher'),{x:0,y:0,z:1800,docked:false,portId:undefined,hull:1e6,maxHull:1e6,armor:1e6,maxArmor:1e6,shield:1e6,maxShield:1e6});
  for(let t=0;t<120;t+=.5){stampWorldWar(world,2259,{},false);tick(world,.5);}
  const moving=world.fleetWaves.flatMap(wave=>wave.members).filter(craft=>!craft.destroyed && !craft.disabled && fleetFits[craft.hullId]);
  assert.ok(moving.length>0,'real fleet ships are flying');
  const limit=craft=>npcLimits(craft).speedLimit;
  const hull=moving[0];
  // Rebase the schedule: every member of the wave jumps to a new route position in one tick.
  const wave=world.fleetWaves.find(w=>w.members.includes(hull));
  const before=wave.members.map(craft=>({vx:craft.vx,vy:craft.vy,vz:craft.vz}));
  wave.seconds+=400;
  const speeds=[];
  for(let i=0;i<3;i++){
    stampWorldWar(world,2259,{},false);tick(world,1/TICK_HZ);
    for(const craft of wave.members)speeds.push(Math.hypot(craft.vx??0,craft.vy??0,craft.vz??0)/Math.max(1,limit(craft)));
  }
  assert.ok(Math.max(...speeds)<=1.0001,'no ship reports more than its hull speed limit after the placement jump (max '+Math.max(...speeds).toFixed(2)+')');
});

test('SIM-6: advanceFleets clamps a derived velocity to the hull limit and a route placement never hands out a fantasy velocity',()=>{
  const world=createWorld('kar_desh_belt');stampWorldWar(world,2259,{},false);
  addPilot(world,'watcher','watcher');
  Object.assign(world.pilots.get('watcher'),{x:0,y:0,z:1800,docked:false,portId:undefined,hull:1e6,maxHull:1e6,armor:1e6,maxArmor:1e6,shield:1e6,maxShield:1e6});
  for(let t=0;t<60;t+=.5){stampWorldWar(world,2259,{},false);tick(world,.5);}
  const wave=world.fleetWaves.find(w=>w.members.some(craft=>!craft.destroyed && fleetFits[craft.hullId]));
  assert.ok(wave,'a real wave exists');
  const speedLimitOf=craft=>npcLimits(craft).speedLimit;
  // A huge fake jump: place every craft far from its route pose and run one fleet step at the real tick.
  for(const craft of wave.members){craft.vx=0;craft.vy=0;craft.vz=0;}
  wave.seconds+=30;
  advanceFleets(world,1/TICK_HZ,moveAlertTraffic,followRoute,speedLimitOf);
  const placed=wave.members.filter(craft=>world.routePlacements?.has(craft));
  assert.ok(placed.length>0,'the schedule jump placed ships on new route positions');
  for(const craft of placed)assert.ok(Math.hypot(craft.vx,craft.vy,craft.vz)<=speedLimitOf(craft)*1.0001,'a placed ship reports at most its hull speed, not the teleport distance over one tick');
  for(const craft of wave.members){
    const speed=Math.hypot(craft.vx,craft.vy,craft.vz);
    assert.ok(speed<=speedLimitOf(craft)*1.0001+5,'speed '+speed.toFixed(1)+' within the hull limit '+speedLimitOf(craft));
  }
});

test('SIM-8: launchInheriting returns the shot it created',()=>{
  const world=createWorld('new_harbor');
  const shooter={vx:10,vy:0,vz:0};
  const shot=launchInheriting(world,{x:0,y:0,z:0},{x:0,y:0,z:1},'pulse','p',300,900,shooter);
  assert.equal(shot,world.shots.at(-1));
  assert.ok(shot.flightScale>0 && shot.flightScale<1);
  const still=launchInheriting(world,{x:0,y:0,z:0},{x:0,y:0,z:1},'pulse','p',0,900,{});
  assert.equal(still,world.shots.at(-1),'the zero-speed early path returns it too');
});

test('SIM-4: the formation slot cache follows the member list (replaced or re-hulled members rebuild it)',()=>{
  const world=createWorld('kar_desh_belt');stampWorldWar(world,2259,{},false);
  addPilot(world,'watcher','watcher');
  Object.assign(world.pilots.get('watcher'),{x:0,y:0,z:1800,docked:false,portId:undefined,hull:1e6,maxHull:1e6,armor:1e6,maxArmor:1e6,shield:1e6,maxShield:1e6});
  for(let t=0;t<60;t+=.5){stampWorldWar(world,2259,{},false);tick(world,.5);}
  const wave=world.fleetWaves.find(w=>w.members.length>1 && !w.standing) ?? world.fleetWaves.find(w=>w.members.length>0);
  assert.ok(wave);
  const first=slotFor(wave,0),again=slotFor(wave,0);
  assert.deepEqual(again,first,'unchanged members give the same slot');
  const member=wave.members[0];
  wave.members[0]={...member,id:member.id+'-x'};
  const seeded=slotFor(wave,0);
  assert.ok(seeded.motion!==first.motion,'a replaced member rebuilds the motion profile');
});
