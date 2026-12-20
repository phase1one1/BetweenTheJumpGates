import test from 'node:test';
import assert from 'node:assert/strict';
import {gateArrivalShot} from './gate-arrival-shot.mjs';
import {gateLocal,gatePoint} from '../../packages/sim/gate-frame.mjs';

test('gate shot stays on the near side and tracks the ship across a rotated gate',()=>{
  const gate={x:300,y:20,z:-400,yaw:1.2};
  const near=gateArrivalShot(gate,gatePoint(gate,0,0,-280));
  const far=gateArrivalShot(gate,gatePoint(gate,0,0,-445));
  const eye=gateLocal(gate,near.eye),a=gateLocal(gate,near.aim),b=gateLocal(gate,far.aim);
  assert.ok(eye.z < -445 && eye.x>0 && eye.y>0);
  assert.ok(b.z<a.z,'the aim follows the emerging ship');
  assert.ok(b.z> -445,'the gate remains in the composition');
});
test('gate shot falls back when the focus or gate is invalid',()=>{
  assert.equal(gateArrivalShot(null,{x:0,y:0,z:0}),null);
  assert.equal(gateArrivalShot({x:0,y:0,z:0},{x:NaN,y:0,z:0}),null);
});
