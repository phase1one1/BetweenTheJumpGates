import assert from 'node:assert/strict';
import test from 'node:test';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {SYSTEM_RADIUS} from '../../packages/sim/outer-asteroids.mjs';

const muzzle={x:41,y:8,z:92},pilot={vx:110,vy:-33,vz:195};
const rapier=weapons.rapier;
const still0=()=>({vx:0,vy:0,vz:0});
test('Rapier lead puts a shot carrying the pilot velocity through a moving target',()=>{
  assert.equal(rapier.speed,1305);
  const target={x:68,y:12,z:782},velocity=[-100,74,153];
  const aim=projectileLead(muzzle,pilot,target,velocity,rapier);
  const time=aim.boreDistance/rapier.speed;
  for(const [i,axis] of ['x','y','z'].entries()){
    const heading=(aim[axis]-muzzle[axis])/aim.boreDistance;
    const impact=muzzle[axis]+time*(pilot['v'+axis]+rapier.speed*heading);
    assert.ok(Math.abs(impact-(target[axis]+velocity[i]*time))<1e-8);
  }
});
test('lead uses world-space fuse distance and hides inapplicable solutions',()=>{
  const origin={x:0,y:0,z:0},target={x:0,y:0,z:Math.round(rapier.range*.9)}; // 90 % of the weapon's fuse range, as the test's original 1100 m was of 1220 m
  assert.ok(projectileLead(origin,pilot,target,[110,-33,0],rapier));
  const coast={vx:0,vy:0,vz:600};
  // Range is a flight time (owner 2026-11-29): a ship coasting at 600 m/s toward the target reaches it in the same time as a still one.
  assert.ok(projectileLead(origin,coast,target,[0,0,600],rapier));
  assert.equal(projectileLead(origin,still0(),{x:0,y:0,z:Math.round(rapier.range*1.1)},[0,0,0],rapier),undefined);
  const still={vx:0,vy:0,vz:0};
  assert.equal(projectileLead(origin,still,target,[0,0,rapier.speed],rapier),undefined);
  assert.ok(projectileLead(origin,still,target,[0,0,-rapier.speed],rapier));
  for(const primitive of ['beam','guided_projectile'])assert.equal(projectileLead(origin,still,target,[0,0,0],{...rapier,primitive}),undefined);
  assert.equal(projectileLead(origin,still,target,[NaN,0,0],rapier),undefined);
});

test('Tungsten rail lead extends to the new slug cap and still respects the system rim',()=>{
  const rail=weapons.tungstenRail,origin={x:0,y:0,z:0},target=z=>({x:0,y:0,z});
  assert.ok(projectileLead(origin,still0(),target(11000),[0,0,0],rail));
  assert.equal(projectileLead(origin,still0(),target(11300),[0,0,0],rail),undefined);
  assert.equal(projectileLead(target(SYSTEM_RADIUS-1000),still0(),target(SYSTEM_RADIUS+100),[0,0,0],rail),undefined);
  assert.equal(projectileLead(origin,still0(),target(5100),[0,0,0],weapons.rail),undefined);
});
