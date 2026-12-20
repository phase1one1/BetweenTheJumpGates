import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkEffectLimits} from './effect-limits.mjs';

const effect = () => ({op:'offerMission',version:1,scope:'character',missionId:'mission.test.demo'});
test('counts a small parsed-JSON effect list without evaluation', () => {
  assert.deepEqual(checkEffectLimits([effect()]),{ok:true,nodes:6});
  assert.deepEqual(checkEffectLimits([]),{ok:true,nodes:1});
});
test('rejects oversized list, arrays, objects and strings', () => {
  assert.equal(checkEffectLimits(Array.from({length:129},effect)).error,'max_effects');
  assert.equal(checkEffectLimits([{data:Array.from({length:129},()=>0)}]).error,'max_array');
  assert.equal(checkEffectLimits([Object.fromEntries(Array.from({length:33},(_,i)=>[`f${i}`,i]))]).error,'max_fields');
  assert.equal(checkEffectLimits([{data:'x'.repeat(4097)}]).error,'max_string');
});
test('rejects deep, cyclical and shared structures iteratively', () => {
  let chain = {}; for (let i=0;i<10000;i++) chain = {next:chain};
  assert.equal(checkEffectLimits([chain]).error,'max_depth');
  const cycle = {}; cycle.self = cycle;
  assert.equal(checkEffectLimits([cycle]).error,'repeated_reference');
  const shared = {};
  assert.equal(checkEffectLimits([{a:shared,b:shared}]).error,'repeated_reference');
});
test('rejects accessors, exotic objects, array holes and non-JSON values', () => {
  let called = false; const obj = {};
  Object.defineProperty(obj,'op',{enumerable:true,get(){called=true; return 'offerMission';}});
  assert.equal(checkEffectLimits([obj]).error,'invalid_property');
  assert.equal(called,false);
  assert.equal(checkEffectLimits([new Date()]).error,'non_plain');
  assert.equal(checkEffectLimits([Infinity]).error,'invalid_effect');
  assert.equal(checkEffectLimits([{n:NaN}]).error,'invalid_value');
  assert.equal(checkEffectLimits([{n:undefined}]).error,'invalid_value');
  const sparse = new Array(1); assert.equal(checkEffectLimits(sparse).error,'invalid_array');
});
test('enforces aggregate node cap even when local fanout is valid', () => {
  const many = Array.from({length:128},()=>Object.fromEntries(Array.from({length:32},(_,i)=>[`f${i}`,i])));
  assert.equal(checkEffectLimits(many).error,'max_nodes');
});
