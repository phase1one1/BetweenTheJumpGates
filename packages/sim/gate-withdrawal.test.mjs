import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion} from './regional.mjs';
import {addPilot,tick} from './flight.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {moveWithdrawingRaiders,withdrawalGateActivity} from './gate-withdrawal.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {compoundSweep,hullBound} from './compound-sweep.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';

test('Narn patrols vacating an occupied homeworld keep their hulls clear and depart one at a time',()=>{
  const region=createRegion(),world=region.get('narn'),gate=world.gate;
  addPilot(world,'watch','Watch');
  Object.assign(world.pilots.get('watch'),{docked:false,...gatePoint(gate,650,0,-500)});
  stampWorldWar(world,2259,{},false);
  tick(world,.1);
  const patrol=world.fleetWaves.filter(w=>w.standing && w.faction==='narn').flatMap(w=>w.members);
  assert.ok(patrol.some(s=>s.hullId==='gquan') && patrol.some(s=>s.hullId==='dagkar'));
  stampWorldWar(world,2259,{'canon.narnSurrender':true},false);
  const seen=new Set();
  for(let frame=0;frame<3000 && !patrol.every(s=>s.departed);frame++){
    world.fleetGateBlocked=!!withdrawalGateActivity(world);
    tick(world,.1);
    const live=patrol.filter(s=>!s.destroyed),inGate=live.filter(s=>s.withdrawal==='transit');
    assert.ok(inGate.length<=1,'one withdrawal owns the aperture');
    for(const ship of patrol)assert.notEqual(ship.lastCollision?.tick,world.tick,
      `${ship.id} (${ship.name}) collided with ${ship.lastCollision?.name} at ${frame/10} s`);
    for(const ship of inGate)seen.add(ship.id);
    const near=live.filter(s=>Math.hypot(s.x-gate.x,s.y-gate.y,s.z-gate.z)<1400);
    for(let i=0;i<near.length;i++)for(const b of near.slice(i+1)){
      const a=near[i],ab=shipBoxes(a),bb=shipBoxes(b);
      if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>hullBound(ab)+hullBound(bb))continue;
      const hit=compoundSweep(a,a,ab,b,b,bb);
      assert.ok(!hit || hit.depth<.1,a.name+' overlaps '+b.name+' at '+(frame/10)+' s');
    }
  }
  assert.equal(seen.size,patrol.length,'every patrol ship reached its own gate transit');
  assert.ok(patrol.every(s=>s.departed),'all patrol ships left alive through the gate');
});

test('mission traffic shares the aperture with raiders and leaves after its transit',()=>{
  const world=createRegion().get('narn'),gate=world.gate;
  world.fleetWaves=[];world.traffic=[];world.raiders=[];world.targets=[];
  const ship=(id,x)=>({id,name:id,kind:'raider',hullId:'frazi',...gatePoint(gate,x,0,-700),
    yaw:gateYaw(gate,0),pitch:0,roll:0,vx:0,vy:0,vz:0,hull:100,withdrawal:'approach',missionEntity:true});
  const mission=ship('mission',-80),raider=ship('raider',80);
  world.traffic.push(mission);world.raiders.push(raider);
  const order=[];
  for(let i=0;i<3000 && (world.traffic.length || world.raiders.length);i++){
    moveWithdrawingRaiders(world,.1);
    const transit=[mission,raider].filter(s=>s.withdrawal==='transit');
    assert.ok(transit.length<=1);
    if(transit.length){assert.ok(withdrawalGateActivity(world));if(!order.includes(transit[0].id))order.push(transit[0].id);}
  }
  assert.deepEqual(order,['raider','mission']);
  assert.equal(world.traffic.length+world.raiders.length,0);
});

test('an inbound hunter blocks the queue and disabling its leader releases the next ship',()=>{
  const world=createRegion().get('narn'),gate=world.gate;
  world.fleetWaves=[];world.traffic=[];world.raiders=[];world.targets=[];
  const ship=(id,x)=>({id,name:id,kind:'raider',hullId:'frazi',...gatePoint(gate,x,0,-400),
    yaw:gateYaw(gate,0),pitch:0,roll:0,vx:0,vy:0,vz:0,hull:100,withdrawal:'approach'});
  const first=ship('first',-100),second=ship('second',100),arrival={id:'incoming',bountyContract:'hunt',inTransit:true,bountyArrival:0,hull:100};
  world.targets.push(first,second);world.raiders.push(arrival);
  for(let i=0;i<200;i++)moveWithdrawingRaiders(world,.1);
  assert.equal(first.withdrawal,'approach');assert.equal(second.withdrawal,'approach');
  first.disabled=true;world.raiders=[];
  for(let i=0;i<300 && second.withdrawal==='approach';i++)moveWithdrawingRaiders(world,.1);
  assert.equal(second.withdrawal,'transit');
});
