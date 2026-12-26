import test from 'node:test';
import assert from 'node:assert/strict';
import {fitSteps,FIT_STEPS} from './target-card-fit.mjs';

const run=(height,room,options)=>{
  const applied=[];let now='';
  const result=fitSteps(()=>height(now)>room,value=>{now=value;applied.push(value);},options);
  return {result,applied};
};
const heights={'':420,small:380,'small side':330,'small side tight':290,'small side tight noview':230,aside:100};

test('the card stops at the first step that fits above the weapons panel',()=>{
  assert.equal(run(step=>heights[step],500).result,'');
  assert.equal(run(step=>heights[step],340).result,'small side');
  assert.equal(run(step=>heights[step],10).result,FIT_STEPS.at(-1));
});

test('the card steps aside only for an open menu that leaves it no room',()=>{
  assert.equal(run(step=>heights[step],150,{menuOpen:true}).result,'aside');
  assert.equal(run(step=>heights[step],300,{menuOpen:true}).result,'small side tight');
});
