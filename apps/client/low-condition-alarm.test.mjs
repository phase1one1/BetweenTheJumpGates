import test from 'node:test';
import assert from 'node:assert/strict';
import {createLowConditionAlarm,ALARM_ON,ALARM_OFF} from './low-condition-alarm.mjs';

const ship=(hull,shield,maxShield=100)=>({hull,maxHull:100,shield,maxShield});

test('sounds only when hull AND shields are both below 25 % (owner 2026-11-27)',()=>{
  assert.equal(createLowConditionAlarm()(ship(100,100)),false);
  assert.equal(createLowConditionAlarm()(ship(24,100)),false,'low hull with healthy shields is silent');
  assert.equal(createLowConditionAlarm()(ship(100,24)),false,'low shields with a healthy hull is silent');
  assert.equal(createLowConditionAlarm()(ship(24,24)),true);
  assert.equal(createLowConditionAlarm()(ship(25,24)),false,'exactly 25 % hull is not below the threshold');
});

test('stops as soon as shields are back above 25 %; hull uses a 25-30 % band',()=>{
  const alarm=createLowConditionAlarm();
  assert.equal(alarm(ship(20,10)),true);
  assert.equal(alarm(ship(20,26)),false,'shields above 25 % stop it');
  assert.equal(alarm(ship(20,20)),true,'and it returns when shields drop again');
  assert.equal(alarm(ship(27,20)),true,'hull inside the band holds the alarm');
  assert.equal(alarm(ship(ALARM_OFF*100,20)),false,'hull at 30 % clears it');
  assert.equal(alarm(ship(27,20)),false,'and it does not return inside the band');
  assert.ok(ALARM_OFF>ALARM_ON);
});

test('a ship without shields uses hull only; no ship, no alarm',()=>{
  const alarm=createLowConditionAlarm();
  assert.equal(alarm({hull:60,maxHull:100,shield:0,maxShield:0}),false);
  assert.equal(alarm({hull:20,maxHull:100,shield:0,maxShield:0}),true);
  assert.equal(alarm(undefined),false);
  assert.equal(alarm({hull:0,maxHull:0,shield:0,maxShield:0}),false);
});
