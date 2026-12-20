import test from 'node:test';
import assert from 'node:assert/strict';
import {createNuclearLaunchAlert,nuclearLaunchText} from './nuclear-launch-alert.mjs';
import {renderNuclearLaunch,renderBlastWarning,renderMissileLock} from './action-audio.js';
test('deduplicates repeating snapshots, batches salvo and expires',()=>{
  const update=createNuclearLaunchAlert(),event={id:1,worldId:1,weapon:'Anvil Nuclear Missile',distance:4999,bearing:270};
  const state={systemId:'narn',nuclearLaunches:[event]};
  let result=update(state,0);assert.equal(result.cue,true);assert.equal(nuclearLaunchText(result.alert),'5.0 km to port · relative bearing 270°');
  assert.equal(update(state,.1).cue,false);
  state.nuclearLaunches.push({...event,id:2});result=update(state,.2);assert.equal(result.cue,false);assert.equal(result.alert.count,2);
  assert.equal(update(state,4.3).alert,undefined);assert.equal(update(state,5).cue,false);
  state.nuclearLaunches.push({...event,id:3});assert.equal(update(state,6).cue,true);
  assert.equal(update(state,6.1,false).alert,undefined);
  state.nuclearLaunches.push({...event,id:4});assert.equal(update(state,6.2,false).cue,false);
  assert.equal(update(state,6.3,true).cue,false);
  state.nuclearLaunches.push({...event,id:5});assert.equal(update(state,7).cue,true);
  assert.equal(update({systemId:'epsilon',nuclearLaunches:[]},7.1).alert,undefined);
  assert.equal(update(state,7.2).cue,false);
});
test('distinct deterministic two-tone cue has a quiet gap',()=>{
  const wave=renderNuclearLaunch();assert.deepEqual(wave,renderNuclearLaunch());assert.equal(wave.length,9261);
  assert.ok(wave.slice(500,3000).some(x=>Math.abs(x)>.5));assert.ok(wave.slice(4000,4700).every(x=>x===0));
  assert.ok(wave.slice(5000,7500).some(x=>Math.abs(x)>.5));
  assert.notDeepEqual(wave,renderBlastWarning());assert.notDeepEqual(wave,renderMissileLock());
});
test('bearing labels use the pilot-relative quadrant',()=>{
  const event={distance:900,count:1};
  for(const [bearing,label] of [[0,'ahead'],[90,'to starboard'],[180,'astern'],[270,'to port']])
    assert.match(nuclearLaunchText({...event,bearing}),new RegExp('900 m '+label));
});
