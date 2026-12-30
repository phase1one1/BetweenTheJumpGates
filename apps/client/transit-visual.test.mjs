import assert from 'node:assert/strict';
import test from 'node:test';
import {mouthFraction,transitProgress,transitVisual} from './transit-visual.mjs';
import {vortexSeconds} from '../../packages/sim/jump-timing.mjs';

test('outside the vortex phases the hull is untouched',()=>{
  for(const jump of [null,undefined,{phase:'charging',remaining:3},{phase:'queued',remaining:5}])
    assert.deepEqual(transitVisual(jump),{stretch:1,squeeze:1,flash:0,fov:0,phase:null});
});

test('entry stretches the hull along its axis as it accelerates and flashes at the vortex mouth',()=>{
  const at=t=>transitVisual({phase:'crossing',remaining:vortexSeconds*(1-t)});
  assert.equal(at(0).stretch,1);
  assert.ok(at(.5).stretch>at(.2).stretch && at(.9).stretch>at(.5).stretch,'grows monotonically');
  assert.ok(at(1).stretch>3 && at(1).squeeze<.6);
  assert.ok(at(mouthFraction).flash>.95,'flash peaks as the hull reaches the mouth');
  assert.ok(at(.05).flash===0,'no flash far from the mouth');
  assert.ok(at(1).flash>.5,'a second flash as the hull is swallowed');
  assert.equal(at(.4).phase,'entry');
});

test('exit relaxes from a stretched hull to its true shape, with a flash as it emerges',()=>{
  const at=t=>transitVisual({phase:'arriving',remaining:vortexSeconds*(1-t)});
  assert.ok(at(0).stretch>2.5);
  assert.ok(at(.5).stretch<at(.1).stretch);
  assert.ok(Math.abs(at(1).stretch-1)<1e-9 && Math.abs(at(1).squeeze-1)<1e-9);
  assert.ok(at(.12).flash>.95);
  assert.equal(at(.4).phase,'exit');
});

test('reduced motion never stretches the hull and the flash is dim and short',()=>{
  for(const phase of ['crossing','arriving'])for(let t=0;t<=1.001;t+=.05){
    const full=transitVisual({phase,remaining:vortexSeconds*(1-t)}),calm=transitVisual({phase,remaining:vortexSeconds*(1-t)},true);
    assert.equal(calm.stretch,1);assert.equal(calm.squeeze,1);assert.equal(calm.fov,0);
    assert.ok(calm.flash<=.35+1e-9);
    assert.ok(calm.flash<=full.flash+1e-9);
  }
  const wide=t=>transitVisual({phase:'crossing',remaining:vortexSeconds*(1-t)});
  const short=t=>transitVisual({phase:'crossing',remaining:vortexSeconds*(1-t)},true);
  const lit=(f)=>Array.from({length:101},(_,i)=>f(i/100)).filter(v=>v.flash>0).length;
  assert.ok(lit(short)<lit(wide));
});

test('the view opens as the ship is drawn in, is widest where the lane takes over, and has settled when the ship is out',()=>{
  const fov=(phase,t)=>transitVisual({phase,remaining:vortexSeconds*(1-t)}).fov;
  assert.equal(fov('crossing',0),0);assert.ok(fov('crossing',.9)>fov('crossing',.5));
  assert.ok(Math.abs(fov('crossing',1)-fov('arriving',0))<1e-9);assert.ok(fov('crossing',1)<=.09,'a few degrees');
  assert.ok(fov('arriving',.5)<fov('arriving',.1));assert.equal(fov('arriving',1),0);
});

test('passing through an intermediate gate gives one brief flash and never a free-flying hull',()=>{
  const at=(t,reduced)=>transitVisual({phase:'passing',remaining:.8*(1-t)},reduced);
  assert.equal(at(.5).phase,'pass');assert.ok(at(.5).flash>.95);assert.equal(at(0).flash,0);assert.equal(at(1).flash,0);
  assert.ok(at(.5).stretch>3);
  assert.equal(at(.5,true).stretch,1);assert.ok(at(.5,true).flash<=.35+1e-9);
});

test('progress is clamped to the vortex window',()=>{
  assert.equal(transitProgress({phase:'crossing',remaining:vortexSeconds*2}),0);
  assert.equal(transitProgress({phase:'arriving',remaining:-1}),1);
  assert.equal(transitProgress({phase:'charging',remaining:1}),undefined);
});
