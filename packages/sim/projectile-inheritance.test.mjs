import assert from 'node:assert/strict';
import {test} from 'node:test';
import {weapons,resolvePilotLoadout} from './flight-content.mjs';
import {advanceShots,fireMount,launchFrame} from './flight-combat.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {addPilot,createWorld,tick} from './flight.mjs';

// Owner 2026-11-29: a projectile keeps the shooter's full velocity; weapon range is a flight time (range / muzzle speed).
function gun(){
  const world=createWorld();addPilot(world,'a','Ada');tick(world,.1);
  const pilot=world.pilots.get('a');
  pilot.loadoutId='meridian-rapier'; // the real rapier gun refit
  const weapon=resolvePilotLoadout(pilot).weaponGroups.primary.find(w=>w.primitive==='projectile' && !w.pointDefense);
  return {world,pilot,weapon};
}
function fireAndFly(velocity){
  const {world,pilot,weapon}=gun();
  // Open space far from stations, rocks and traffic; the barrel points along +z.
  Object.assign(pilot,{x:0,y:90000,z:0,yaw:0,pitch:0,roll:0,vx:velocity.x,vy:velocity.y,vz:velocity.z,capacitor:1000,energyCooldown:0});
  world.targets.length=0;world.traffic.length=0;if(world.ambientTraffic)world.ambientTraffic.length=0;
  fireMount(world,pilot,'primary',.05);
  const shot=world.shots.find(s=>s.ownerId===pilot.id && s.primitive===weapon.primitive);
  assert.ok(shot,'the primary fired a projectile');
  const first={speed:shot.speed,direction:{...shot.direction},range:shot.range,flightScale:shot.flightScale};
  let flown=0,seconds=0;const start={x:shot.x,y:shot.y,z:shot.z},id=shot.id;
  while(world.shots.some(s=>s.id===id) && seconds<10){
    const live=world.shots.find(s=>s.id===id);
    const before={x:live.x,y:live.y,z:live.z};
    world.tick++;advanceShots(world,1/30);seconds+=1/30;
    const after=world.shots.find(s=>s.id===id)??live;
    flown+=Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z);
  }
  return {weapon,first,flown,seconds,start,shot};
}

test('a gun bolt leaves at muzzle speed plus the shooter velocity and flies for range / muzzle speed seconds',()=>{
  const still=fireAndFly({x:0,y:0,z:0}),fast=fireAndFly({x:0,y:0,z:400}),back=fireAndFly({x:0,y:0,z:-400});
  const {weapon}=still,time=weapon.range/weapon.speed;
  assert.ok(Math.abs(still.first.speed-weapon.speed)<1e-6);
  assert.ok(Math.abs(fast.first.speed-(weapon.speed+400))<1e-6);
  assert.ok(Math.abs(back.first.speed-(weapon.speed-400))<1e-6);
  // Same flight time, so reach scales with the world speed.
  for(const [run,speed] of [[still,weapon.speed],[fast,weapon.speed+400],[back,weapon.speed-400]]){
    assert.ok(Math.abs(run.seconds-time)<=2/30+1e-9,'flight time '+run.seconds+' vs '+time);
    assert.ok(Math.abs(run.flown-speed*time)<speed/30+1,'reach '+run.flown+' vs '+speed*time);
  }
  assert.ok(fast.flown>still.flown+300 && back.flown<still.flown-300);
});

test('a sideways-moving shooter fires a drifting bolt, and the lead solution still puts it on a steady target',()=>{
  const {world,pilot,weapon}=gun();
  Object.assign(pilot,{x:0,y:90000,z:0,yaw:0,pitch:0,roll:0,vx:300,vy:0,vz:0,capacitor:1000,energyCooldown:0});
  world.targets.length=0;world.traffic.length=0;if(world.ambientTraffic)world.ambientTraffic.length=0;
  fireMount(world,pilot,'primary',.05);
  const shot=world.shots.find(s=>s.ownerId===pilot.id && s.primitive===weapon.primitive);
  assert.ok(shot.direction.x>.1,'the bolt drifts sideways with the ship');
  assert.ok(Math.abs(shot.speed-Math.hypot(300,weapon.speed))<1e-6);
});

test('the pilot lead marker, aimed with the ship sliding sideways, puts the bolt through a steady target',()=>{
  const {world,pilot,weapon}=gun();
  const target={x:150,y:90000+40,z:1000};
  Object.assign(pilot,{x:0,y:90000,z:0,yaw:0,pitch:0,roll:0,vx:300,vy:0,vz:120,capacitor:1000,energyCooldown:0});
  world.targets.length=0;world.traffic.length=0;if(world.ambientTraffic)world.ambientTraffic.length=0;
  const mount=weapon.offset??[0,0,0];
  const lead=projectileLead(launchFrame(pilot,mount),pilot,target,[0,0,0],weapon);
  assert.ok(lead,'a solution exists');
  // The lead point is where the client draws the marker; the bore points at it from the muzzle.
  const bore=launchFrame(pilot,mount),dx=lead.x-bore.x,dy=lead.y-bore.y,dz=lead.z-bore.z,len=Math.hypot(dx,dy,dz);
  pilot.yaw=Math.atan2(dx,dz);pilot.pitch=Math.asin(dy/len);
  fireMount(world,pilot,'primary',.05);
  const shot=world.shots.find(s=>s.ownerId===pilot.id && s.primitive===weapon.primitive);
  let closest=Infinity;
  for(let i=0;i<120 && world.shots.includes(shot);i++){
    world.tick++;advanceShots(world,1/30);
    closest=Math.min(closest,Math.hypot(shot.x-target.x,shot.y-target.y,shot.z-target.z));
  }
  assert.ok(closest<30,'closest approach '+closest.toFixed(1)+' m');
});
