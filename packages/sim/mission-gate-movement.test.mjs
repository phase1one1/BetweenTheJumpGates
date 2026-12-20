import test from 'node:test';
import assert from 'node:assert/strict';
import {gateLocal,gatePoint} from './gate-frame.mjs';
import {gateApproachDistance,gateChargeSweep,vortexSeconds} from './jump-timing.mjs';
import {gateApproachGoal,startWardGateRun,stepWardGateRun,wardGateActivity} from './ward-gate.mjs';

test('a ship behind a rotated gate routes around it before lining up on the inner side',()=>{
  const gate={x:100,y:20,z:-300,yaw:1.1},ship={...gatePoint(gate,100,0,900)};
  let goal=gateApproachGoal(ship,gate),local=gateLocal(gate,goal);
  assert.equal(ship.missionGateApproach.phase,'side');
  assert.ok(Math.hypot(local.x,local.y)>=1199);
  Object.assign(ship,goal);goal=gateApproachGoal(ship,gate);local=gateLocal(gate,goal);
  assert.equal(ship.missionGateApproach.phase,'front');
  assert.ok(local.z< -gateApproachDistance);
  Object.assign(ship,goal);goal=gateApproachGoal(ship,gate);local=gateLocal(gate,goal);
  assert.equal(ship.missionGateApproach.phase,'stage');
  assert.ok(Math.abs(local.z+gateApproachDistance)<1e-6);
});

test('shared departure lanes stay separated throughout a rotated gate run',()=>{
  const gate={x:0,y:0,z:0,yaw:.8};
  const ships=[-100,100].map(x=>({...gatePoint(gate,x,0,-gateApproachDistance)}));
  for(const ship of ships){startWardGateRun(ship);ship.missionGateRun.parallel=true;}
  for(let i=0;i<60;i++){
    for(const ship of ships)stepWardGateRun(ship,gate,(gateChargeSweep+vortexSeconds)/60);
    assert.ok(Math.hypot(ships[0].x-ships[1].x,ships[0].y-ships[1].y,ships[0].z-ships[1].z)>199);
  }
});

test('authored gate arrival publishes arriving gate activity',()=>{
  const ship={missionGateIncoming:{phase:'charge',elapsed:.2}};
  assert.equal(wardGateActivity({traffic:[ship]}).direction,'arriving');
  ship.missionGateIncoming.phase='emerge';
  assert.equal(wardGateActivity({traffic:[ship]}).phase,'open');
});
