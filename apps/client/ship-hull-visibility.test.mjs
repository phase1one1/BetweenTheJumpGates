import test from 'node:test';
import assert from 'node:assert/strict';
import {shipHullVisible} from './ship-hull-visibility.mjs';
import {createWorld,snapshot,tick} from '../../packages/sim/flight.mjs';
import {createDrone} from '../../packages/sim/flight-combat.mjs';
import {destroyShip} from '../../packages/sim/flight-traffic.mjs';

test('reactor warning retains the hull, detonation removes it, disabled prizes stay',()=>{
  for(const ship of [{destroyed:true,hull:0},{hp:0},{hull:0,boardable:true,boardingState:'destroyed'}]){
    assert.equal(shipHullVisible(ship,{critical:true}),true);
    assert.equal(shipHullVisible(ship,{detonated:true}),false);
    assert.equal(shipHullVisible(ship),false);
  }
  assert.equal(shipHullVisible({disabled:true,boardable:true,hull:12}),true);
  assert.equal(shipHullVisible({disabled:true,boardable:true,hull:12},{detonated:true}),false);
  assert.equal(shipHullVisible({hull:100}),true);
});

test('real snapshot keeps a destroyed drone until its reactor detonates',()=>{
  const world=createWorld();world.targets=[];world.traffic=[];
  const drone=createDrone('probe','Probe',5400,0,0,100,6);world.targets.push(drone);destroyShip(world,drone,null);
  const visible=()=>{
    const state=snapshot(world),ship=state.targets.find(s=>s.id===drone.id),event=state.impacts.find(h=>h.targetId===drone.id&&Number.isFinite(h.detonateTick));
    return shipHullVisible(ship,{critical:!!event&&!event.detonated,detonated:!!event?.detonated});
  };
  assert.equal(visible(),true);for(let i=0;i<90;i++)tick(world,1/30);assert.equal(visible(),false);
});
