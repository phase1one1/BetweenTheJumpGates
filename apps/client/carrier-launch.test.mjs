import test from 'node:test';
import assert from 'node:assert/strict';
import {carrierLaunchTracker} from './carrier-launch.mjs';
import {eventSpec} from './audio-mix.mjs';
import {clipFiles} from './sound-clips.js';

test('only a fresh sortie makes one launch cue across both contact lists',()=>{
  const poll=carrierLaunchTracker(),a={id:'a',launchSeconds:2},b={...a,id:'b'};
  assert.deepEqual(poll({traffic:[a]},false),[]);
  assert.deepEqual(poll({traffic:[a,b],targets:[b]},true),[b]);
  assert.deepEqual(poll({},true),[]);
  assert.deepEqual(poll({targets:[b,{id:'late',launchSeconds:.2}]},true),[]);
  poll({},false);
  assert.deepEqual(poll({targets:[a]},true),[a]);
  assert.equal(clipFiles[eventSpec('ship.launch').source.file].loop,false);
});
