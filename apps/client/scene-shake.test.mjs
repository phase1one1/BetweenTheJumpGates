// A quake in a mission step plays once, where the pilot is, and obeys the camera-motion setting (scene-shake.mjs).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {berthFrames,createSceneShake} from './scene-shake.mjs';

function rig(motion=true){
  const log=[],state={now:0};
  const shake=createSceneShake({motionAllowed:()=>motion,now:()=>state.now,rumble:()=>log.push('rumble'),shakeView:()=>log.push('view'),shakeBerth:frames=>{assert.ok(frames.length>4);log.push('berth');}});
  return {log,state,shake};
}
const spec={id:'r:n:shake',in:2,seconds:1.5,strength:.6};
const scene=(here=true)=>({activeRuns:[{joined:true,shake:spec,scene:{kind:'landing',here}}]}),flight={activeRuns:[{joined:true,shake:{...spec,systemId:'epsilon'}}]};

test('at a berth it waits for its second, shakes the room once and rumbles once',()=>{
  const {log,state,shake}=rig(),there={docked:true,systemId:'epsilon'};
  shake.update(scene(false),there);state.now=5000;shake.update(scene(false),there);assert.deepEqual(log,[],'not in that room');
  shake.update(scene(),there);state.now=6900;shake.update(scene(),there);assert.deepEqual(log,[]);
  state.now=7000;for(let i=0;i<3;i++)shake.update(scene(),there);
  assert.deepEqual(log,['rumble','berth']);
});
test('in flight it shakes the view, only in the system of the step',()=>{
  const {log,state,shake}=rig();
  shake.update(flight,{flying:true,systemId:'sol'});state.now=9000;shake.update(flight,{flying:true,systemId:'sol'});assert.deepEqual(log,[]);
  shake.update(flight,{flying:true,systemId:'epsilon'});state.now=11000;shake.update(flight,{flying:true,systemId:'epsilon'});
  assert.deepEqual(log,['rumble','view']);
});
test('without camera motion only the rumble is left',()=>{
  const {log,state,shake}=rig(false);
  shake.update(flight,{flying:true,systemId:'epsilon'});state.now=2000;shake.update(flight,{flying:true,systemId:'epsilon'});
  assert.deepEqual(log,['rumble']);
});
test('the room comes to rest where it was',()=>{
  const frames=berthFrames(spec);assert.equal(frames.at(-1).transform,'none');
  assert.ok(frames.every(frame=>(frame.transform.match(/-?[\d.]+(?=px)/g)??[]).every(px=>Math.abs(px)<=7)));
});
