import test from 'node:test';
import assert from 'node:assert/strict';
import {techniqueBlocked,trainingHudRows,trainingRejection,trainingKeySlot,validTrainingBindings,DEFAULT_TRAINING_BINDINGS} from './pilot-training-hud-model.mjs';

test('replay locks rank changes without swallowing the technique keys',()=>{
  const pilot={training:{editable:false,ranks:{'active-1':1,'active-2':1,'active-3':1,'cold-1':1,'transfer-1':1}}};
  for(const [index,row] of trainingHudRows(pilot).entries()){
    const key={code:DEFAULT_TRAINING_BINDINGS[index],target:{tagName:'CANVAS'}};
    assert.equal(row.enabled,true);
    assert.equal(trainingKeySlot(key,DEFAULT_TRAINING_BINDINGS,techniqueBlocked(pilot,false)),index);
    assert.equal(trainingKeySlot(key,DEFAULT_TRAINING_BINDINGS,techniqueBlocked(pilot,true)),-1);
  }
  assert.equal(techniqueBlocked({...pilot,docked:true},false),true);
  assert.equal(techniqueBlocked(null,false),true);
});

test('trained techniques report readiness, active control and cooldown',()=>{
  const pilot={training:{ranks:{'active-1':3,'active-2':3},cooldowns:{secondWind:4.2},technique:{slot:'dogfightAssist',remaining:2}}};
  const rows=trainingHudRows(pilot);assert.equal(rows[0].enabled,false);assert.equal(rows[1].status,'Active 2.0 s');assert.equal(rows[1].timer,2);assert.equal(rows[2].status,'Not trained');
  pilot.training.technique={};assert.equal(trainingHudRows(pilot)[0].status,'Cooling 5 s');assert.equal(trainingHudRows(pilot)[0].timer,5);assert.equal(trainingHudRows(pilot)[1].timer,null);assert.equal(trainingHudRows(pilot)[1].status,'Ready');
  pilot.docked=true;assert.equal(trainingHudRows(pilot)[1].status,'Undock to use');
});
test('rejection explains the condition without preventing a retry',()=>{
  const pilot={training:{ranks:{'active-2':1},cooldowns:{},technique:{},lastRejection:{slot:'dogfightAssist',reason:'target'}}};
  assert.match(trainingRejection(pilot.training),/Select a hostile fighter/);assert.equal(trainingHudRows(pilot)[1].enabled,true);
  pilot.training.lastRejection.reason='sight';assert.match(trainingRejection(pilot.training),/usable sight/);
  pilot.training.lastRejection.reason='manual';assert.match(trainingRejection(pilot.training),/Release steering/);
});
test('cooldown cover tracks the fraction remaining even while a technique is active',()=>{
  const pilot={training:{ranks:{'active-1':1,'active-2':1,'active-3':1},cooldowns:{secondWind:40,dogfightAssist:22.5,focusedMeditation:60},technique:{slot:'focusedMeditation',remaining:6.8}}};
  const rows=trainingHudRows(pilot);
  assert.deepEqual(rows.slice(0,3).map(row=>row.cooldownFraction),[1,.5,1]);
  assert.equal(rows[2].active,true);
  pilot.training.technique=null;
  pilot.training.cooldowns={secondWind:0,dogfightAssist:-1,focusedMeditation:NaN};
  assert.ok(trainingHudRows(pilot).every(row=>row.cooldownFraction===0));
});
test('bindings reject collisions and input suppression stops repeats and chat',()=>{
  assert.equal(validTrainingBindings(DEFAULT_TRAINING_BINDINGS,['KeyW']),true);
  assert.equal(validTrainingBindings(['KeyW','KeyW','KeyE']),false);assert.equal(validTrainingBindings(DEFAULT_TRAINING_BINDINGS,['Numpad7']),false);
  const event={code:'Numpad7',shiftKey:true,target:{tagName:'CANVAS'}};
  assert.equal(trainingKeySlot(event,DEFAULT_TRAINING_BINDINGS),0);
  assert.equal(trainingKeySlot({...event,repeat:true},DEFAULT_TRAINING_BINDINGS),-1);
  assert.equal(trainingKeySlot({...event,isComposing:true},DEFAULT_TRAINING_BINDINGS),-1);
  assert.equal(trainingKeySlot({...event,ctrlKey:true},DEFAULT_TRAINING_BINDINGS),-1);
  assert.equal(trainingKeySlot({...event,shiftKey:false},DEFAULT_TRAINING_BINDINGS),0);
  assert.equal(trainingKeySlot({...event,code:'Numpad8'},DEFAULT_TRAINING_BINDINGS),1);
  assert.equal(trainingKeySlot({...event,code:'Numpad9'},DEFAULT_TRAINING_BINDINGS),2);
  assert.equal(trainingKeySlot({...event,code:'KeyI'},DEFAULT_TRAINING_BINDINGS),-1);
  assert.equal(trainingKeySlot({...event,code:'Digit1',shiftKey:false},DEFAULT_TRAINING_BINDINGS),-1);
  assert.equal(trainingKeySlot({code:'Numpad1',target:{tagName:'CANVAS'}},['Numpad1','Numpad2','Numpad3']),0);
  assert.equal(trainingKeySlot({...event,target:{tagName:'INPUT'}},DEFAULT_TRAINING_BINDINGS),-1);
  assert.equal(trainingKeySlot({...event,target:{isContentEditable:true}},DEFAULT_TRAINING_BINDINGS),-1);
  assert.equal(trainingKeySlot(event,DEFAULT_TRAINING_BINDINGS,true),-1);
});
