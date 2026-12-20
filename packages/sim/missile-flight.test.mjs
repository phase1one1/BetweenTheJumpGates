import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {advanceShots,applyHit,createDrone,missileFlight,missileFlightFraction,missileSpeedAt,missileTurnAt} from './flight-combat.mjs';
import {weapons} from './flight-content.mjs';
import {portById} from './port-services.mjs';

const seeker={...weapons.seeker,id:'seeker'};
const gun=Object.values(weapons).find(w=>w.primitive!=='guided_projectile' && w.primitive!=='beam' && w.endDamage<1 && w.fullRange<w.range);

function dummy(){return {shield:0,armor:0,hull:100000,maxHull:100000,shieldMax:0,armorMax:0};}
function damageDealt(weapon,range){
  const target=dummy(),before=target.hull;
  applyHit(target,weapon,range,{x:0,y:0,z:0});
  return before-target.hull;
}

test('guided rounds deal full damage out to maximum range; unguided rounds keep their falloff',()=>{
  const close=damageDealt(seeker,50);
  assert.ok(close>0);
  assert.equal(damageDealt(seeker,seeker.range*.95),close);
  assert.equal(damageDealt(seeker,seeker.range),close);
  assert.ok(seeker.fullRange<seeker.range && seeker.endDamage<1,'content still carries a falloff the rule must ignore');
  assert.ok(gun,'an unguided weapon with falloff exists');
  assert.ok(damageDealt(gun,gun.range)<damageDealt(gun,1)*.999,'unguided damage still falls with range');
});

test('missile speed rises and turn rate falls linearly with distance flown',()=>{
  assert.equal(missileSpeedAt(seeker.speed,0),seeker.speed);
  assert.equal(missileTurnAt(seeker.turnRate,0),seeker.turnRate);
  assert.ok(Math.abs(missileSpeedAt(seeker.speed,.5)-seeker.speed*(1+(missileFlight.endSpeed-1)/2))<1e-9);
  assert.ok(Math.abs(missileTurnAt(seeker.turnRate,.5)-seeker.turnRate*(1+(missileFlight.endTurn-1)/2))<1e-9);
  assert.ok(Math.abs(missileSpeedAt(seeker.speed,1)-seeker.speed*1.35)<1e-9);
  assert.ok(Math.abs(missileTurnAt(seeker.turnRate,1)-seeker.turnRate*.55)<1e-9);
  assert.equal(missileFlightFraction({traveled:5000,range:4000}),1);
});

// A seeker tracks a target reversing its lateral velocity each leg.
function flight(startDistance,lateralSpeed,legSeconds){
  const world=createWorld(portById.get('station').systemId);
  addPilot(world,'owner','Owner');
  const owner=world.pilots.get('owner');
  const altitude=9000; // Keep the path clear of the station, traffic and the asteroid belt.
  Object.assign(owner,{x:0,y:altitude,z:0,docked:false});
  const target=createDrone('t','Target',0,altitude,startDistance,100000,10);
  world.targets=[target];
  const shot={id:++world.serial,ownerId:'owner',weaponId:'seeker',primitive:'guided_projectile',kind:'missile',x:0,y:altitude,z:0,yaw:0,pitch:0,
    direction:{x:0,y:0,z:1},speed:seeker.speed,launchSpeed:seeker.speed,range:seeker.range,traveled:0,life:0,lockId:'t',impact:false,birthTick:0,
    interceptHealth:1,licenses:undefined,damage:seeker.damage,ownerGeneration:owner.account.shipGeneration||0};
  world.shots.push(shot);
  const dt=1/30,speeds=[];
  for(let step=0;step<400 && world.shots.includes(shot);step++){
    const start={x:target.x,y:target.y,z:target.z};
    const time=(step+1)*dt,leg=Math.floor(time/legSeconds),into=time-leg*legSeconds;
    target.x=lateralSpeed*(leg%2 ? legSeconds-into : into);
    target.vx=(leg%2?-1:1)*lateralSpeed;
    target.vz=0;
    world.tick++;
    advanceShots(world,dt,new Map([[target.id,start]]));
    speeds.push(shot.speed);
  }
  const hit=target.hull<100000;
  return {hit,speeds,shot};
}

test('missile speed in flight follows the ramp and range, not time, ends the flight',()=>{
  const result=flight(seeker.range*.975,0,1);
  assert.ok(result.hit,'a stationary target near maximum range is hit');
  assert.ok(result.speeds[0]>=seeker.speed && result.speeds[0]<seeker.speed*1.02);
  assert.ok(result.speeds.at(-1)>seeker.speed*1.3);
  assert.ok(result.speeds.every((s,i)=>!i || s>=result.speeds[i-1]-1e-9));
  const beyond=flight(seeker.range+100,0,1);
  assert.ok(!beyond.hit,'a stationary target beyond maximum range is missed');
  assert.equal(beyond.shot.traveled,seeker.range);
});

test('a hard weave can evade a seeker that hits the same stationary target',()=>{
  for(const distance of [900,3800]){
    assert.ok(flight(distance,0,1).hit,`stationary target at ${distance} m`);
    let evasions=0;
    for(const legSeconds of [.4,.6,.8,1])for(const lateral of [150,250,350,450]){
      if(!flight(distance,lateral,legSeconds).hit)evasions++;
    }
    assert.ok(evasions>=4,`${evasions}/16 hard weaves evaded at ${distance} m`);
  }
});
