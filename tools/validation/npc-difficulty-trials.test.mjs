import test from 'node:test';
import assert from 'node:assert/strict';
import {maneuverStep,summarize,quantile,maneuvers} from './npc-difficulty-trials.mjs';

const obs=range=>({pilot:{x:0,y:0,z:0,vx:0,vy:0,vz:0},target:{x:0,y:0,z:range}});

test('maneuver closes when far, backs off when near, and flips strafe on schedule',()=>{
  const cfg=maneuvers.reference,m={dir:0,vdir:1,nextFlip:0},rand=()=>.1;
  assert.ok(maneuverStep(m,cfg,0,obs(900),rand).thrust>0);
  assert.ok(maneuverStep(m,cfg,0,obs(100),rand).thrust<0);
  const first=maneuverStep(m,cfg,0,obs(260),rand).strafe;
  assert.equal(maneuverStep(m,cfg,10000,obs(260),rand).strafe,-first);
  assert.equal(maneuverStep(m,cfg,10001,obs(260),rand).strafe,-first);
});

test('summarize reports outcome rates and quantiles',()=>{
  const row=(outcome,seconds,remaining=1)=>({outcome,seconds,remaining,foeRemaining:.5,shots:{player:10,npc:20},hits:{player:2,npc:1}});
  const s=summarize([row('win',20,.8),row('win',40,.6),row('loss',15),row('draw',150)]);
  assert.equal(s.win,.5);assert.equal(s.loss,.25);assert.equal(s.draw,.25);
  assert.equal(s.remainWin,.7);assert.equal(s.ttdMed,15);assert.equal(quantile([1,2,3,4,5],.5),3);
});
