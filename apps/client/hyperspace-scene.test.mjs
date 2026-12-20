import assert from 'node:assert/strict';
import {test} from 'node:test';

import * as mod from './hyperspace-lane-math.mjs';
import {createBendMap} from '../../packages/sim/hyperspace-bends.mjs';
const skip=false;

test('lane clock follows the snapshots smoothly and resets on a new instance',{skip},()=>{
  const clock=mod.createLaneClock();
  const view=(milli,instance='a')=>({instance,progressMilli:milli});
  let last;
  for(let i=0;i<40;i++)last=clock.step(view(1000+i*40),i*.1,.1);
  assert.ok(last.rate>.3 && last.rate<.5,'rate near .4 lu/s, got '+last.rate);
  assert.ok(Math.abs(last.lu-(1000+39*40)/1000)<.2);
  assert.equal(clock.step(view(0,'b'),5,.1).lu,0,'new instance resets');
});

test('one waypoint orb per system between the origin and the exit, visible ahead and just behind',{skip},()=>{
  const nodes=[0,1.1,2.3,3.4,4.5];
  assert.deepEqual(mod.orbWindow(nodes,0,4,.12,9),[1,2,3],'every intermediate system, none at the origin or the exit');
  assert.deepEqual(mod.orbWindow(nodes,2.35,4),[2,3],'the orb just passed is still drawn briefly');
  assert.deepEqual(mod.orbWindow(nodes,2.6,4),[3],'then it is gone');
  assert.deepEqual(mod.orbWindow(nodes,0,2),[1],'a drop-out exit has no orb of its own');
  assert.deepEqual(mod.orbWindow(nodes,0,4,.12,1.2),[1],'only within the window ahead');
  assert.equal(mod.beaconWindow,undefined,'the beacon gates are gone');
  assert.equal(mod.orbRadius(100),60);
  assert.ok(mod.orbRadius(6000)>=180,'far orbs stay large');
});

test('signed lane clock follows reverse and settles immediately on a stopped snapshot',()=>{
  const clock=mod.createLaneClock();
  const view={instance:'a',progressMilli:0,lu:.02,metresPerLu:4000,vel:{z:-400}};
  assert.deepEqual(clock.step(view,0,.1),{lu:.02,rate:-.1});
  assert.ok(clock.step(view,.1,.1).lu<.02);
  assert.ok(clock.step({...view,lu:-.01},.3,.1).lu<0,'render position may cross the start even with bounded HUD progress');
  assert.deepEqual(clock.step({...view,lu:-.015,vel:{z:0}},.4,.1),{lu:-.015,rate:0});
  assert.deepEqual(clock.step({...view,lu:-.015,vel:{z:0}},1,.1),{lu:-.015,rate:0});
});

test('render uses absolute pilot z in transit and adds the fixed handoff origin once in combat',()=>{
  const transit={controlMode:'manual'};
  assert.deepEqual(mod.laneRenderPosition(transit,.5,4000,1800,true),{laneZ:1800,worldZ:0,shiftZ:-1800});
  assert.deepEqual(mod.laneRenderPosition(transit,0,4000,-50,true),{laneZ:-50,worldZ:0,shiftZ:50});
  const combat={controlMode:'combat',combat:{active:true,originLu:.5}};
  assert.deepEqual(mod.laneRenderPosition(combat,.5,4000,-300,true),{laneZ:1700,worldZ:-300,shiftZ:-2000});
  assert.deepEqual(mod.laneRenderPosition({},.5,4000,1800,true),{laneZ:2000,worldZ:0,shiftZ:-2000});
});
