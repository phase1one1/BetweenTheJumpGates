import test from 'node:test';
import assert from 'node:assert/strict';
import {PILOT_TRAINING_SKILLS,PILOT_TRAINING_RANK_FACTORS,pilotTrainingLevel,pilotTrainingXpForLevel,validatePilotTrainingRanks} from '../../packages/sim/pilot-training.mjs';
import {createTrainingEditor,pilotTrainingUiKey,trainingRestriction,trainingRankValue,capacityPreview,escortCapacityPreview} from './pilot-training-ui.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';

const adapter={catalogue:PILOT_TRAINING_SKILLS,factors:PILOT_TRAINING_RANK_FACTORS,level:pilotTrainingLevel,validate:validatePilotTrainingRanks};
const snapshot=(revision=0,ranks={},xp=pilotTrainingXpForLevel(10))=>({revision,ranks,xp});
test('preview uses the selected hull and projected ranks without stacking saved capacity bonuses',()=>{
  const saved={'cargo-1':5,'mass-1':5},draft={'cargo-1':1,'mass-1':2};
  const hull=describeLoadout('meridian-courier',saved).hull,next=describeLoadout('meridian-courier',draft).hull;
  const preview=id=>capacityPreview(hull,PILOT_TRAINING_SKILLS.find(s=>s.id===id),draft);
  assert.equal(preview('cargo-1'),next.cargoCrates+' crates');
  assert.equal(preview('mass-1'),next.outfitMassKg+' kg');
  assert.equal(preview('drive-1'),'');
});
test('training preview rounds each hired hold independently and can remove an existing bonus',()=>{
  const first={'cargo-1':1},full={'cargo-1':5};
  const hires=[{capacity:6},{capacity:6}];
  assert.equal(escortCapacityPreview(hires,{},first),'Escorts · 12 → 14 crates');
  const projected=hires.map(h=>({baseCapacity:h.capacity,capacity:8}));
  assert.equal(escortCapacityPreview(projected,full,first),'Escorts · 16 → 14 crates');
  assert.equal(escortCapacityPreview(projected,full,{}),'Escorts · 16 → 12 crates');
  assert.equal(escortCapacityPreview([],full,{}),'');
});
test('rank descriptions show both effects of Second Wind and Inertial mastery',()=>{
  const skill=id=>PILOT_TRAINING_SKILLS.find(s=>s.id===id);
  assert.equal(trainingRankValue(skill('active-1'),5,PILOT_TRAINING_RANK_FACTORS),'25% speed · −33% drain');
  assert.equal(trainingRankValue(skill('veteran-2'),5,PILOT_TRAINING_RANK_FACTORS),'25% drift correction · 15% braking');
  assert.equal(trainingRankValue(skill('active-2'),5,PILOT_TRAINING_RANK_FACTORS),'11 s');
});

test('training sends one rank immediately and waits for its authoritative snapshot',()=>{
  const sent=[],editor=createTrainingEditor(adapter,row=>sent.push(row));
  editor.sync(snapshot());
  assert.equal(editor.train('beam-1'),true);
  assert.equal(editor.train('beam-1'),false);
  assert.deepEqual(sent,[{revision:0,action:'train',skillId:'beam-1'}]);
  editor.result({ok:true,revision:1});
  editor.sync(snapshot());
  assert.equal(editor.state().available,9);assert.equal(editor.state().pending,true);
  editor.sync(snapshot(1,{'beam-1':1}));
  assert.equal(editor.state().pending,false);assert.equal(editor.state().available,8);
});
test('prerequisites and rank limits are enforced on the confirmed ranks',()=>{
  const editor=createTrainingEditor(adapter,()=>{});
  editor.sync(snapshot(0,{},pilotTrainingXpForLevel(40)));
  assert.match(editor.reason('active-2'),/Second Wind.*rank 1/);
  assert.equal(editor.train('active-2'),false);
  editor.sync(snapshot(1,{'active-1':5},pilotTrainingXpForLevel(40)));
  assert.equal(editor.reason('active-2'),'');assert.equal(editor.reason('active-1'),'Mastered');
  editor.sync(snapshot(2,{'beam-1':1},pilotTrainingXpForLevel(2)));
  assert.equal(editor.train('gun-1'),false);
});
test('a reset requires a grant, spent points and confirmation, and spends nothing on rejection',()=>{
  const sent=[],editor=createTrainingEditor(adapter,row=>sent.push(row));
  const training=snapshot(2,{'beam-1':2});
  editor.sync(training);editor.confirmReset(true);assert.equal(editor.resetSkills(),false);
  editor.sync({...training,resets:2});
  assert.equal(editor.resetSkills(),false);
  editor.confirmReset(true);editor.confirmReset(false);assert.equal(editor.resetSkills(),false);
  editor.confirmReset(true);assert.equal(editor.train('beam-1'),false);
  assert.equal(editor.resetSkills(),true);assert.equal(editor.resetSkills(),false);
  assert.deepEqual(sent,[{revision:2,action:'reset'}]);
  editor.result({ok:false,reason:'Unload your escort.'});
  assert.equal(editor.state().message,'Unload your escort.');assert.equal(editor.state().resets,2);
  assert.equal(editor.state().available,7);assert.equal(editor.resetSkills(),false);
  editor.confirmReset(true);editor.resetSkills();
  editor.sync({...snapshot(3),resets:1});editor.result({ok:true,revision:3});
  assert.equal(editor.state().resets,1);assert.equal(editor.state().available,9);
  assert.equal(editor.state().pending,false);assert.ok(editor.resetReason());
});
test('docked, a confirmed reset needs no banked reset, and undocking closes an open confirmation',()=>{
  const sent=[],editor=createTrainingEditor(adapter,row=>sent.push(row)),training=snapshot(2,{'beam-1':2},pilotTrainingXpForLevel(9));
  // The client pilot carries its training record, as the server snapshot does.
  const at=(docked,record=training)=>({docked,training:record});
  editor.sync(training,'',at(true));
  assert.equal(editor.state().free,true);assert.equal(editor.resetReason(),'');
  assert.equal(editor.resetSkills(),false,'one confirmation comes first');
  editor.confirmReset(true);
  editor.sync(training,'',at(false));
  assert.equal(editor.state().confirming,false);assert.match(editor.resetReason(),/Dock/);
  editor.sync(training,'',at(true));editor.confirmReset(true);
  assert.equal(editor.resetSkills(),true);assert.deepEqual(sent,[{revision:2,action:'reset'}]);
  const veteran=snapshot(3,{'beam-1':2});editor.sync(veteran,'',at(true,veteran));
  assert.equal(editor.state().free,false);assert.match(editor.resetReason(),/banked/);
});
test('unsafe flight states and active techniques explain why training waits',()=>{
  const editor=createTrainingEditor(adapter,()=>{}),training={...snapshot(0,{'gun-1':1}),resets:1};
  for(const pilot of [{disabled:true},{hull:0},{trainingRecoverySeconds:1},{training:{technique:{slot:'dogfightAssist'}}}]){
    const why=trainingRestriction(pilot);assert.ok(why);
    editor.sync(training);editor.confirmReset(true);editor.sync(training,why);
    assert.equal(editor.train('beam-1'),false);assert.equal(editor.resetReason(),why);assert.equal(editor.state().confirming,false);
  }
  assert.equal(trainingRestriction({jump:{phase:'hyperspace'},hyper:{}}),'','a jump is no bar to training');
  editor.sync(training,trainingRestriction({}));assert.equal(editor.train('beam-1'),true);
});
test('a stale rejection waits for the newer snapshot and replay or session changes clear requests',()=>{
  const editor=createTrainingEditor(adapter,()=>{});editor.sync(snapshot());editor.train('beam-1');
  editor.result({ok:false,revision:1});assert.equal(editor.train('beam-1'),false);
  editor.sync(snapshot(1,{'gun-1':1}));assert.equal(editor.state().ranks['gun-1'],1);
  assert.equal(editor.train('beam-1'),true);
  editor.sync({...snapshot(),editable:false});
  assert.equal(editor.state().pending,false);assert.match(editor.reason('beam-1'),/read-only/);
  assert.equal(editor.train('beam-1'),false);editor.reset();assert.equal(editor.state().ready,false);
});
test('reset rewards redraw the skills page but cooldown ticks do not',()=>{
  const pilot={docked:true,training:{...snapshot(),cooldowns:{a:4}}};const key=pilotTrainingUiKey(pilot);
  pilot.training.cooldowns.a=3;assert.equal(pilotTrainingUiKey(pilot),key);
  pilot.training.resets=1;assert.notEqual(pilotTrainingUiKey(pilot),key);
});
