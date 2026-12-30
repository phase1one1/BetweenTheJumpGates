import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';

// The host times the step of every star system (apps/server/diag-log.mjs). The sim only calls out; it reads no clock.
test('a host that listens hears every system and part of a step, and the campaign goes the same way',()=>{
  const run=note=>{const region=createRegion();addPilot(region.get('epsilon'),'one','One');for(let i=0;i<90;i++)tickRegion(region,1/30,{note});return region;};
  const heard=new Map(),listened=run((system,part)=>heard.set(system,(heard.get(system)??new Set()).add(part))),alone=run();
  for(const system of listened.keys())assert.deepEqual([...heard.get(system)].sort(),['movement','pilots','traffic','upkeep','weapons'],system);
  assert.deepEqual([...heard.get('between systems')],['travel']);
  const seen=region=>JSON.stringify([...region.values()].map(world=>[world.systemId,world.tick,world.traffic.map(ship=>[ship.id,ship.x,ship.y,ship.z,ship.hull])]));
  assert.equal(seen(listened),seen(alone));
});
