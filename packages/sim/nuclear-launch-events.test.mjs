import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {fireMount,createDrone,launchInheriting,launchFrame} from './flight-combat.mjs';
import {describeLoadout,weapons} from './flight-content.mjs';
import {nuclearLaunchesFor,pruneNuclearLaunches} from './nuclear-launch-events.mjs';
import {createRegion,regionalState} from './regional.mjs';
import {serviceOrder} from './port-services.mjs';

test('real fitted player Anvil captures per-pilot muzzle distances before projectile removal',()=>{
  const region=createRegion(),world=region.get('narn');
  addPilot(world,'shooter','Shooter','kestrel-interceptor');
  const shooter=world.pilots.get('shooter');
  Object.assign(shooter,{docked:true,portId:'narn-port'});shooter.account.credits=1000;
  serviceOrder(shooter,{id:1,action:'buyOutfit',outfitId:'heavyLauncher'},world);
  serviceOrder(shooter,{id:2,action:'rearm',quantity:2},world);
  Object.assign(shooter,{docked:false,x:4500,y:0,z:4500,capacitor:100});
  const weapon=describeLoadout(shooter.loadoutId).secondary;
  assert.equal(weapon.id,'heavyGuided');
  const muzzle=launchFrame(shooter,weapon.offset);
  for(const [id,distance] of [['near',4999],['edge',5000],['far',5001],['docked',20]]){
    addPilot(world,id,id);Object.assign(world.pilots.get(id),{x:muzzle.x+distance,y:muzzle.y,z:muzzle.z,docked:id==='docked'});
  }
  world.targets=[createDrone('target','Target',4500,0,4900,150,10)];
  fireMount(world,shooter,'secondary',weapon.lockSeconds/2);fireMount(world,shooter,'secondary',weapon.lockSeconds/2);
  const shot=world.shots.at(-1);assert.equal(shot.weaponId,'heavyGuided');
  world.shots.length=0;
  assert.deepEqual(regionalState(region,'shooter').nuclearLaunches,[]);
  assert.ok(Math.abs(regionalState(region,'near').nuclearLaunches[0].distance-4999)<1e-8);
  assert.ok(Math.abs(regionalState(region,'edge').nuclearLaunches[0].distance-5000)<1e-8);
  assert.deepEqual(regionalState(region,'far').nuclearLaunches,[]);
  assert.equal(regionalState(region,'docked').nuclearLaunches.length,1);
  assert.equal(regionalState(region,'near').nuclearLaunches[0].id,shot.id);
  world.pilots.get('near').x+=10000;
  assert.ok(Math.abs(regionalState(region,'near').nuclearLaunches[0].distance-4999)<1e-8);
  addPilot(world,'late','Late');assert.deepEqual(regionalState(region,'late').nuclearLaunches,[]);
  const edge=world.pilots.get('edge');world.pilots.delete('edge');pruneNuclearLaunches(world);world.pilots.set('edge',edge);
  assert.deepEqual(regionalState(region,'edge').nuclearLaunches,[]);
  world.tick+=90;assert.deepEqual(regionalState(region,'near').nuclearLaunches,[]);
});

test('NPC launches observe the actual nuclear profile, never the conventional Dag Kar shipkiller',()=>{
  const world=createWorld();addPilot(world,'observer','Observer');const observer=world.pilots.get('observer');
  Object.assign(observer,{x:0,y:0,z:10});
  const origin={x:0,y:0,z:0},axis={x:0,y:0,z:1},npc={vx:0,vy:0,vz:0};
  for(const id of ['dagkarMissile','heavyGuided']){
    const weapon=weapons[id];launchInheriting(world,origin,axis,id,'friendly-npc',weapon.speed,weapon.range,npc,'other-target');
  }
  assert.equal(nuclearLaunchesFor(world,observer).length,1);
  assert.equal(nuclearLaunchesFor(world,observer)[0].id,world.shots.at(-1).id);
  assert.equal(world.serial,2);
  for(let i=0;i<70;i++)launchInheriting(world,origin,axis,'heavyGuided','enemy',weapons.heavyGuided.speed,weapons.heavyGuided.range,npc,'other');
  assert.equal(nuclearLaunchesFor(world,observer).length,64);
});

test('rare and unique launcher weapon aliases produce nuclear observations',()=>{
  const world=createWorld();addPilot(world,'observer','Observer');const observer=world.pilots.get('observer');
  const origin={x:observer.x,y:observer.y,z:observer.z+50},axis={x:0,y:0,z:1};
  for(const id of ['heavyLauncher_r1Weapon','heavyLauncher_uWeapon']){
    const weapon=weapons[id];assert.equal(weapon.damageType,'nuclear');
    launchInheriting(world,origin,axis,id,'other',weapon.speed,weapon.range,{vx:0,vy:0,vz:0},'target');
  }
  assert.equal(nuclearLaunchesFor(world,observer).length,2);
});
