import test from 'node:test';
import assert from 'node:assert/strict';
import {renderVortexSound} from './vortex-sound.mjs';

const rate=24000;
function rms(data,start,end){
  const a=Math.round(start*rate),b=Math.round(end*rate);
  let sum=0;
  for(let i=a;i<b;i++)sum+=data[i]**2;
  return Math.sqrt(sum/(b-a));
}

for(const kind of ['arrive','depart']){
  test(kind+' produces four seconds of repeatable mono audio with a clean start and end',()=>{
    const data=renderVortexSound(rate,kind);
    assert.ok(data instanceof Float32Array);
    assert.equal(data.length,4*rate);
    assert.deepEqual(data,renderVortexSound(rate,kind));
    assert.ok(data.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
    assert.ok(Math.abs(data[0])+Math.abs(data.at(-1))<1e-6);
    const open=rms(data,.75,1.2),crossing=rms(data,2.06,2.32);
    assert.ok(open>rms(data,0,.4)*3,'the mouth opens after the wind-up');
    assert.ok(crossing>open,'the crossing is stronger than ignition');
    assert.ok(rms(data,3.75,4)<rms(data,3.1,3.3)*.15,'the wash fades before the cut');
  });
}

test('blue arrival pushes outward early, gold departure pulls tight and implodes as the stern clears',()=>{
  const arrive=renderVortexSound(rate,'arrive'),depart=renderVortexSound(rate,'depart');
  assert.ok(rms(arrive,.83,.98)>rms(depart,.83,.98));
  assert.ok(rms(depart,2.04,2.12)<rms(depart,1.83,1.97));
  assert.ok(rms(depart,2.98,3.22)>rms(arrive,2.98,3.22)*1.5);
});

test('the cue also fits a native 48 kHz buffer',()=>{
  const data=renderVortexSound(48000,'arrive');
  assert.equal(data.length,4*48000);
  assert.ok(data.every(Number.isFinite));
  assert.throws(()=>renderVortexSound(NaN,'arrive'),RangeError);
  assert.throws(()=>renderVortexSound(rate,'unknown'),RangeError);
});
