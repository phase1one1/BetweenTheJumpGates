import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,removePilot} from './flight.mjs';
import {fireMount,advanceShots} from './flight-combat.mjs';
import {resolvePilotLoadoutSafe,weapons} from './flight-content.mjs';

function scene(ranks={},loadout='meridian-courier'){
  const world=createWorld('new_harbor');addPilot(world,'p','Pilot',loadout);
  const pilot=world.pilots.get('p');Object.assign(pilot,{x:3100,y:100,z:3000,capacitor:100});
  pilot.account.training={xp:2925,revision:0,ranks,cooldowns:{}};
  const target=world.targets[0];Object.assign(target,{x:3100,y:100,z:3500,shield:0,armor:0,hull:1000,hp:1000,maxHull:1000});
  return {world,pilot,target};
}
test('real pulse shot has trained cadence and energy cost while preserving the template',()=>{
  const stock=scene({},'kestrel-interceptor'),trained=scene({'gun-1':5,'charge-2':5},'kestrel-interceptor');
  const base=resolvePilotLoadoutSafe(trained.pilot).weaponGroups.primary[0],before=structuredClone(weapons[base.id]);
  fireMount(stock.world,stock.pilot,'primary',.1);fireMount(trained.world,trained.pilot,'primary',.1);
  assert.ok(trained.pilot.capacitor>stock.pilot.capacitor);
  assert.ok(trained.pilot.energyCooldown<stock.pilot.energyCooldown);
  assert.deepEqual(weapons[base.id],before);
});
test('real missile carries range, turning and damage improvements after the shooter departs',()=>{
  const {world,pilot}=scene({'missile-1':5,'missile-2':5,'missile-3':5},'kestrel-interceptor');
  const base=resolvePilotLoadoutSafe(pilot).weaponGroups.secondary.find(w=>w.primitive==='guided_projectile');assert.ok(base);
  const original=structuredClone(weapons[base.id]);
  for(let i=0;i<100&&!world.shots.length;i++)fireMount(world,pilot,'secondary',1/30);
  const missile=world.shots[0];assert.ok(missile);
  assert.ok(missile.trainingProfile.range>base.range);assert.ok(missile.trainingProfile.turnRate>base.turnRate);assert.ok(missile.damage>base.damage);
  assert.deepEqual(weapons[base.id],original);
  removePilot(world,pilot.id);advanceShots(world,1/30);
  assert.equal(missile.trainingProfile.turnRate,base.turnRate*1.33);
  assert.equal(missile.damage,base.damage*1.25);
});
