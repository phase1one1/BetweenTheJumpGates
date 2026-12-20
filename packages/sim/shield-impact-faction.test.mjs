import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,snapshot} from './flight.mjs';
import {createDrone,fireMount} from './flight-combat.mjs';
import {describeLoadout} from './flight-content.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';

test('real shield impacts publish the target operating faction at hit time for every observer',()=>{
  const world=createWorld('epsilon');addPilot(world,'shooter','Shooter');
  const pilot=world.pilots.get('shooter');Object.assign(pilot,{docked:false,x:4500,y:0,z:4500});
  const gun=describeLoadout(pilot.loadoutId).primary;
  const target=createDrone('target','Target',pilot.x+gun.offset[0],pilot.y+gun.offset[1],pilot.z+gun.offset[2]+300,100,5);
  Object.assign(target,{hullId:'nial',faction:'civilian',fleetFaction:'centauri'});world.targets=[target];
  fireMount(world,pilot,'primary',1/30);
  const hit=world.impacts.find(e=>e.targetId===target.id);
  assert.equal(hit?.layer,'shield');assert.equal(hit.targetFaction,'centauri');
  target.fleetFaction='narn';world.targets=[];
  assert.equal(snapshot(world).impacts.find(e=>e.id===hit.id).targetFaction,'centauri');
});

test('an uncommissioned pilot impact publishes the flown hull for origin fallback',()=>{
  const world=createWorld('epsilon');addPilot(world,'shooter','Shooter');addPilot(world,'defender','Defender');
  const shooter=world.pilots.get('shooter'),defender=world.pilots.get('defender');
  Object.assign(shooter,{docked:false,x:4500,y:0,z:4500});
  const gun=describeLoadout(shooter.loadoutId).primary;
  Object.assign(defender,{docked:false,x:shooter.x+gun.offset[0],y:shooter.y+gun.offset[1],z:shooter.z+gun.offset[2]+300,hullId:'nial'});
  startTestDuel(world,shooter,defender);fireMount(world,shooter,'primary',1/30);
  const hit=snapshot(world).impacts.find(e=>e.targetId===defender.id);
  assert.equal(hit?.layer,'shield');assert.equal(hit.targetFaction,undefined);assert.equal(hit.targetHullId,'nial');
});
