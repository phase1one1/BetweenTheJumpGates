// Point-defense differences (owner 2026-11-29): the Guardian laser is slow to lock and misses; the Cordon rotary locks fast, misses often per round,
// rakes ships at a slower rate and keeps 60 rounds back for missiles. Real content, real tick; no pinned stats.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {createDrone,launchLaneMissile} from './flight-combat.mjs';
import {resolvePilotLoadout,weapons} from './flight-content.mjs';
import {mountControl} from './mount-controls.mjs';
import {serviceOrder} from './port-services.mjs';
import {describeWeapon,pointDefenseLines} from './catalog-presentation.mjs';
import catalog from './outfit-catalog.json' with {type:'json'};

const DT=1/30;
const laser=weapons.laserPointDefense,rotary=weapons.minigunPointDefense;

function pilotWith(outfit,seed=0){
  const world=createWorld('epsilon');
  world.tick=seed*37;
  addPilot(world,'pilot','Meridian');
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=500;
  serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:outfit},world);
  if(outfit==='defenseMinigun')serviceOrder(pilot,{id:2,action:'rearm',quantity:240},world);
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,hull:1e6,maxHull:1e6,shield:1e6,maxShield:1e6});
  return {world,pilot};
}
// One light lane missile from about 1 km. Returns lock time, shots fired and whether the missile was destroyed.
function oneMissile(outfit,seed){
  const {world,pilot}=pilotWith(outfit,seed);
  assert.ok(launchLaneMissile(world,{id:'raider',x:4500+((seed*7)%17-8)*9,y:0,z:5500+(seed%9)*25},pilot));
  const missile=world.shots.at(-1);
  let trackingTicks=0,lockedTick=null,shots=0,previous=0,killed=false;
  for(let f=1;f<=100;f++){
    tick(world,DT);
    const status=pilot.pointDefenseStatus[0];
    if(status.state==='tracking')trackingTicks++;
    if(lockedTick===null && status.lockProgress>=1)lockedTick=trackingTicks;
    if(status.cooldown>previous+1e-9)shots++;
    previous=status.cooldown;
    if(world.impacts.some(h=>h.targetId==='missile-'+missile.id && h.layer==='destruction'))killed=true;
  }
  return {trackingTicks,lockedTick,shots,killed,pilot,status:pilot.pointDefenseStatus[0]};
}

test('catalog: laser and rotary carry the new stats, and Rare and Unique grades inherit them',()=>{
  assert.deepEqual([laser.acquireSeconds,laser.interceptCooldown],[.6,.6]);
  assert.deepEqual([rotary.acquireSeconds,rotary.interceptCooldown,rotary.shipCooldown,rotary.missileReserveRounds],[.15,.08,.16,60]);
  assert.ok(laser.interceptChance>rotary.interceptChance,'the laser hits more per shot, the rotary fires many more');
  for(const [id,base] of [['defenseLaser',laser],['defenseMinigun',rotary]]){
    const variants=Object.keys(weapons).filter(key=>key.startsWith(id+'_') && !key.endsWith('_eWeapon'));
    assert.ok(variants.length>=2,id+' has Rare and Unique weapon variants');
    for(const grade of variants){
      const variant=weapons[grade];
      for(const key of ['acquireSeconds','interceptChance','interceptCooldown','shipCooldown','missileReserveRounds'])
        assert.equal(variant[key],base[key],grade+' '+key);
    }
  }
});

test('acquisition: the laser needs its full lock time on a new missile, the rotary locks almost at once',()=>{
  const slow=oneMissile('defenseLaser',1),fast=oneMissile('defenseMinigun',1);
  assert.ok(slow.lockedTick>=Math.round(laser.acquireSeconds/DT)-1,'laser lock took '+slow.lockedTick+' ticks');
  assert.ok(fast.lockedTick<=Math.ceil(rotary.acquireSeconds/DT)+3,'rotary lock took '+fast.lockedTick+' ticks');
  assert.ok(slow.lockedTick>fast.lockedTick*2);
});

test('hit chance: each shot rolls the seeded roll, a miss still spends the shot, and a run repeats exactly',()=>{
  for(const [outfit,gun] of [['defenseLaser',laser],['defenseMinigun',rotary]]){
    let shots=0,kills=0,misses=0;
    const outcomes=[];
    for(let seed=1;seed<=120;seed++){
      const run=oneMissile(outfit,seed);
      shots+=run.shots;kills+=run.killed?1:0;misses+=run.shots-(run.killed?1:0);
      outcomes.push(run.shots+(run.killed?'k':'-'));
    }
    // A light missile dies to its first hit, so kills/shots is the per-shot hit chance (small runs of shots after a kill do not occur).
    const rate=kills/shots;
    assert.ok(Math.abs(rate-gun.interceptChance)<.1,outfit+' observed hit rate '+rate.toFixed(2)+' vs '+gun.interceptChance);
    assert.ok(misses>0,outfit+' misses sometimes');
    const again=[];
    for(let seed=1;seed<=120;seed++){const run=oneMissile(outfit,seed);again.push(run.shots+(run.killed?'k':'-'));}
    assert.deepEqual(again,outcomes,outfit+' is deterministic');
  }
});

test('a rotary miss spends its round and its cycle',()=>{
  let checked=false;
  for(let seed=1;seed<=60 && !checked;seed++){
    const run=oneMissile('defenseMinigun',seed);
    if(run.killed && run.shots<2)continue;
    // Rounds spent equal shots fired (240 loaded, one round per shot), kill or not.
    assert.equal(240-run.status.ammo,run.shots);
    assert.ok(run.shots>=2,'a miss was followed by another shot');
    checked=true;
  }
  assert.ok(checked);
});

// Ship fire: hold the primary on a selected ship with the rotary, belt just above the reserve.
function raking(ammo,seconds){
  const {world,pilot}=pilotWith('defenseMinigun');
  const drone=createDrone('target','Target',4500,0,4680,200,15);
  Object.assign(drone,{shield:1e6,maxShield:1e6,hull:1e6,maxHull:1e6,armor:0,maxArmor:0,responseDelay:1e9});
  world.targets=[drone];
  const fit=resolvePilotLoadout(pilot),gun=fit.weaponGroups.secondary.find(w=>w.pointDefense);
  mountControl(pilot,fit,gun).ammo=ammo;
  let seq=0,fired=0,previous=0;
  for(let f=0;f<seconds*30;f++){
    setInput(world,pilot.id,{seq:++seq,fire:true,pdTarget:'targets:target'});
    for(const primary of fit.weaponGroups.primary)mountControl(pilot,fit,primary).cooldown=999;
    drone.aggressor=pilot.id;
    tick(world,DT);
    const status=pilot.pointDefenseStatus[0];
    if(status.cooldown>previous+1e-9)fired++;
    previous=status.cooldown;
  }
  return {world,pilot,fit,gun,fired,status:pilot.pointDefenseStatus[0],drone};
}

test('ship fire cycles at 0.16 s and stops at the 60-round missile reserve',()=>{
  const open=raking(200,2);
  const factor=0.85+open.pilot.allocation.defenses*.6,expected=2/(rotary.shipCooldown/factor);
  assert.ok(Math.abs(open.fired-expected)<=expected*.25,'raked '+open.fired+' rounds in 2 s, expected about '+expected.toFixed(1));
  const near=raking(64,3);
  assert.equal(mountControl(near.pilot,near.fit,near.gun).ammo,60,'ship fire stopped at the reserve');
  assert.equal(near.status.reserve,60);
  assert.ok(near.fired<=4);
  assert.ok(near.drone.shield<1e6,'the rounds before the reserve did hit the ship');
  const held=raking(60,2);
  assert.equal(held.fired,0,'a belt already at the reserve does not rake');
  assert.equal(mountControl(held.pilot,held.fit,held.gun).ammo,60);
});

test('missile interception may use the reserve rounds',()=>{
  const c=raking(60,1);
  assert.equal(mountControl(c.pilot,c.fit,c.gun).ammo,60);
  assert.ok(launchLaneMissile(c.world,{id:'raider',x:4500,y:0,z:5500},c.pilot));
  for(let f=0;f<80;f++){setInput(c.world,c.pilot.id,{seq:100+f,fire:true,pdTarget:'targets:target'});tick(c.world,DT);}
  assert.ok(mountControl(c.pilot,c.fit,c.gun).ammo<60,'the rotary shot at the missile from the reserve');
});

test('the catalog card reads in plain words',()=>{
  assert.deepEqual(pointDefenseLines(laser).map(row=>row.value),['0.6 s · slow on salvos','45% per shot']);
  assert.deepEqual(pointDefenseLines(rotary).map(row=>row.value),['0.15 s · fast','25% per round','Keeps 60 rounds for missiles']);
  const stats=describeWeapon('minigunPointDefense').stats??describeWeapon('minigunPointDefense');
  assert.ok(JSON.stringify(stats).includes('Hit chance'));
});
