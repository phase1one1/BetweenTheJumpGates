import assert from 'node:assert/strict';
import test from 'node:test';
import {modalFlightInput} from './modal-flight-input.mjs';

const intent={thrust:1,turn:1,fire:true};
const flying={blocked:true,airborne:true,assisted:true,fullMomentum:false};

test('an open dialog releases the controls and brakes an assisted ship',()=>{
  const sent=modalFlightInput(intent,flying);
  assert.equal(sent.thrust,0);assert.equal(sent.turn,0);assert.equal(sent.fire,false);assert.equal(sent.brake,true);
});

test('an open dialog does not brake a ship that the gate autopilot is flying (the star chart is a dialog)',()=>{
  // Regression: the brake was read by the room as the pilot taking the helm, so every course set from the chart was dropped.
  const sent=modalFlightInput(intent,{...flying,autopilot:true});
  assert.equal(sent.brake,false);assert.equal(sent.thrust,0);assert.equal(sent.turn,0);
});

test('an open dialog also drops overdrive',()=>{
  assert.equal(modalFlightInput({...intent,overdrive:true},flying).overdrive,false);
});

test('without a dialog the intent passes through untouched',()=>{
  assert.equal(modalFlightInput(intent,{...flying,blocked:false}),intent);
  assert.equal(modalFlightInput(intent,{...flying,airborne:false}),intent);
});
