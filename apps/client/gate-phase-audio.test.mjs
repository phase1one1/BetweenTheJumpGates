import test from 'node:test';
import assert from 'node:assert/strict';
import {primeLevel,primeMix,primePulseHz,primeHumHz,primeHumGain,collapsePlan,gateDistanceGain,collapseSeconds,reducedCollapseSeconds} from './gate-phase-audio.mjs';
import {gateApproachDistance} from '../../packages/sim/jump-timing.mjs';

const gate={x:0,y:0,z:0};
const armed=(distance,extra={})=>({id:'a',x:distance,y:0,z:0,docked:false,jump:null,gateStage:{armed:true,staged:false},...extra});

test('priming level ramps from far to staged and is zero when not armed', () => {
  assert.equal(primeLevel(armed(5000),gate),.05);
  assert.equal(primeLevel(armed(gateApproachDistance),gate),1);
  assert.ok(primeLevel(armed(gateApproachDistance+450),gate)>.4 && primeLevel(armed(gateApproachDistance+450),gate)<.6);
  assert.equal(primeLevel(armed(10,{gateStage:{armed:true,staged:true}}),gate),1);
  assert.equal(primeLevel(armed(500,{gateStage:{armed:false}}),gate),0);
  assert.equal(primeLevel(armed(500,{jump:{phase:'charging'}}),gate),0);
  assert.equal(primeLevel(armed(500,{docked:true}),gate),0);
});
test('pulse rate quickens with priming progress, matching the visual terminals', () => {
  assert.ok(Math.abs(primePulseHz(0)-1.05)<1e-9);
  assert.ok(Math.abs(primePulseHz(1)-3.9)<1e-9);
  let last=0;for(let l=0;l<=1;l+=.1){assert.ok(primePulseHz(l)>=last);last=primePulseHz(l);}
  assert.ok(primeHumHz(1)>primeHumHz(0) && primeHumGain(1)>primeHumGain(0));
});
test('other pilots prime only as a quiet bed', () => {
  const own=armed(gateApproachDistance),other={...armed(gateApproachDistance),id:'b'};
  assert.equal(primeMix([own,other],'a',gate),1);
  assert.ok(primeMix([other],'a',gate)<.3);
  assert.equal(primeMix([],'a',gate),0);
});
test('distance falloff', () => {
  assert.equal(gateDistanceGain({x:0,y:0,z:0},gate),1);
  assert.equal(gateDistanceGain({x:3000,y:0,z:0},gate),0);
  assert.equal(gateDistanceGain({x:1,y:0,z:0,docked:true},gate),0);
  assert.equal(gateDistanceGain(undefined,gate),0);
});
test('collapse envelope length follows the visual, entry darker than exit', () => {
  const entry=collapsePlan('orange'),exit=collapsePlan('blue'),reduced=collapsePlan('orange',true);
  assert.equal(entry.duration,collapseSeconds);assert.equal(entry.duration,.85);
  assert.equal(reduced.duration,reducedCollapseSeconds);
  assert.equal(entry.impactAt,entry.duration);
  assert.ok(reduced.total<entry.total && entry.total<2.5);
  assert.ok(entry.thumpFrom<exit.thumpFrom && entry.windFrom<exit.windFrom && entry.filterHz<exit.filterHz);
  assert.equal(exit.kind,'blue');assert.equal(collapsePlan('anything').kind,'orange');
});
