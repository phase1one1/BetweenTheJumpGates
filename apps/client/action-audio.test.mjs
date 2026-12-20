import assert from 'node:assert/strict';
import test from 'node:test';
import {pilotAction,renderActionCue} from './action-audio.js';
import {eventSpec} from './audio-mix.mjs';

test('level latch is a short synthesized cue routed through the UI bus',()=>{
  const cue=renderActionCue('levelLatch');
  assert.ok(cue.length>0&&cue.length<22050*.25);assert.ok(cue.some(sample=>sample!==0));
  assert.equal(eventSpec('ui.levelLatch').category,'ui');assert.equal(eventSpec('ui.levelLatch').source.synth,'levelLatch');
});

test('confirmed pilot changes distinguish repair, loading, payment and mining',()=>{
  const p={docked:true,hull:50,ammo:10,account:{credits:15,crates:0}};
  assert.equal(pilotAction(p,{...p,hull:54}),'repair');
  assert.equal(pilotAction(p,{...p,ammo:12}),'breech');
  assert.equal(pilotAction(p,{...p,account:{...p.account,credits:11}}),'ledger');
  assert.equal(pilotAction(p,{...p,account:{...p.account,credits:11,commodityCargo:{medical:1}}}),'cargo');
  assert.equal(pilotAction(p,{...p,account:{...p.account,receipt:'Order declined'}}),undefined);
  const flight={...p,docked:false};
  assert.equal(pilotAction(flight,{...flight,account:{...p.account,ore:1}}),'pickup');
  assert.equal(pilotAction(flight,flight),undefined);
});

test('only settled trade and commanded power changes signal acceptance and switching',()=>{
  const p={docked:false,power:'manual',manualPower:{engines:.5,weapons:.3,defenses:.2},account:{credits:120}};
  const settled={...p,account:{credits:165,exchangeReceipt:'Exchange completed with both captains.'}};
  assert.equal(pilotAction(p,settled),'accepted');
  assert.equal(pilotAction(settled,settled),undefined);
  assert.equal(pilotAction(p,{...p,account:{...p.account,exchangeReceipt:'Player trade cancelled.'}}),undefined);
  assert.equal(pilotAction(p,{...p,manualPower:{engines:.55,weapons:.25,defenses:.2}}),'switch');
  assert.equal(pilotAction(p,{...p,allocation:{engines:.53}}),undefined);
});
