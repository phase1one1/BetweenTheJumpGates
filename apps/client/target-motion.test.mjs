import assert from 'node:assert/strict';
import test from 'node:test';
import {relativeMotionReadout} from './target-motion.mjs';

test('target course follows pilot axes while closing speed includes both ships',()=>{
  const pilot={x:0,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:100};
  const target={x:0,y:0,z:300};
  assert.equal(relativeMotionReadout(pilot,target,[0,0,25]),'25 m/s · Forward · Closing 75 m/s');
  assert.equal(relativeMotionReadout(pilot,target,[0,0,150]),'150 m/s · Forward · Opening 50 m/s');
  assert.equal(relativeMotionReadout(pilot,target,[0,0,0]),'0 m/s · Stationary · Closing 100 m/s');
  assert.equal(relativeMotionReadout({...pilot,roll:Math.PI/2},target,[60,0,0]),'60 m/s · Up · Closing 100 m/s');
  assert.equal(relativeMotionReadout(pilot,target,[]),'Measuring motion…');
});
