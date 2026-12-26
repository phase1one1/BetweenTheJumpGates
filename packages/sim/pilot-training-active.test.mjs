import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AIM_ASSIST,assistSteering} from './aim-assist.mjs';
import {activateTechnique,cooldownRemaining,dogfightInputs,meditationTuning,restoreCooldowns,secondWindModifiers,stepTechnique} from './pilot-training-active.mjs';
import {PILOT_TRAINING_ACTIVE_RULES} from './pilot-training.mjs';

const base=()=>({duel:false,controlAvailable:true,assistEnabled:true,windChargeAvailable:true,input:{},
  pilot:{x:0,y:0,z:0,yaw:0,pitch:0,roll:0},target:{id:'f',hullId:'starfury',hull:100,x:400,y:0,z:800,yaw:0,pitch:0},
  targetGroup:'traffic',selectedId:'f',sameSystem:true,hostile:true,protected:false,obstructed:false,aim:{x:400,y:0,z:800},obstacles:[]});
const start=(slot,c=base(),rank=5)=>activateTechnique(restoreCooldowns({},0),slot,rank,c,0).state;

test('second wind ranks modify only speed and allocated drain; braking, expiry and cooldown preserve their rules',()=>{
  const c=base();
  c.input={overdrive:true,thrust:1};
  for(let rank=1;rank<=5;rank++){
    const state=start('secondWind',c,rank),m=secondWindModifiers(state);
    assert.ok(m.speedMultiplier>1&&m.speedMultiplier<=1.25);assert.ok(m.drainMultiplier>=.67-1e-9&&m.drainMultiplier<1);
  }
  let state=start('secondWind',c);assert.deepEqual(secondWindModifiers(state),{speedMultiplier:1.25,drainMultiplier:1-.33});
  assert.equal(stepTechnique(state,{...c,input:{}},1).released,false);
  const result=stepTechnique(state,{...c,input:{brake:true}},2);
  assert.equal(result.reason,'wind-controls');assert.deepEqual(secondWindModifiers(result.state),{speedMultiplier:1,drainMultiplier:1});
  state=restoreCooldowns(cooldownRemaining(result.state,2),100);
  const left=PILOT_TRAINING_ACTIVE_RULES.secondWind.cooldown-2;// two seconds already passed
  assert.equal(activateTechnique(state,'secondWind',5,c,100+left-1).reason,'cooldown');
  assert.equal(activateTechnique(state,'secondWind',5,c,100+left).accepted,true);
  assert.equal(stepTechnique(start('secondWind',c),c,6).reason,'timeout');
});

test('duels, missing control, disabled aim and overlap reject without spending cooldown',()=>{
  const c=base(),empty=restoreCooldowns({},0);
  for(const patch of [{duel:true},{controlAvailable:false}])for(const slot of ['secondWind','dogfightAssist','focusedMeditation','coldDrift','shieldTransfer'])
    assert.equal(activateTechnique(empty,slot,1,{...c,...patch},0).accepted,false);
  assert.equal(activateTechnique(empty,'focusedMeditation',1,{...c,assistEnabled:false},0).reason,'assist-disabled');
  const wind=start('secondWind',{...c,input:{overdrive:true,thrust:1}}),overlap=activateTechnique(wind,'dogfightAssist',5,c,1);
  assert.equal(overlap.reason,'overlap');assert.equal(cooldownRemaining(overlap.state,1).dogfightAssist,0);
  assert.equal(stepTechnique(start('focusedMeditation',c),{...c,assistEnabled:false},1).reason,'assist-disabled');
  assert.equal(stepTechnique(start('focusedMeditation',c),{...c,duel:true},1).reason,'duel');
  assert.equal(stepTechnique(start('focusedMeditation',c),{...c,controlAvailable:false},1).reason,'control');
});

test('fighter admission uses real classifications and rejects stale, protected, friendly and player contacts',()=>{
  const c=base(),empty=restoreCooldowns({},0);
  assert.equal(activateTechnique(empty,'dogfightAssist',5,c,0).accepted,true);
  const blocked=activateTechnique(empty,'dogfightAssist',5,{...c,obstructed:true},0);
  assert.equal(blocked.reason,'obstruction');assert.equal(cooldownRemaining(blocked.state,0).dogfightAssist,0);
  for(const change of [{hostile:false},{protected:true},{protected:undefined},{sameSystem:false},{targetGroup:'pilots'},
    {target:{...c.target,hullId:'omega'}},{target:{...c.target,invulnerable:true}},{target:{...c.target,hull:0}},
    {target:{...c.target,x:2001,z:0}},{selectedId:'other'}])
    assert.equal(activateTechnique(empty,'dogfightAssist',5,{...c,...change},0).accepted,false,JSON.stringify(change));
  assert.equal(activateTechnique(empty,'dogfightAssist',5,{...c,aim:null},0).accepted,true);
  assert.equal(activateTechnique(empty,'dogfightAssist',5,{...c,weaponSightSupported:false},0).reason,'sight');
  assert.equal(activateTechnique(empty,'dogfightAssist',5,{...c,target:null,aim:null},0).reason,'target');
  assert.equal(activateTechnique(empty,'dogfightAssist',5,{...c,input:{thrust:1}},0).accepted,true);
});

test('dogfight releases on every handoff without power, fire or target commands',()=>{
  const c={...base(),input:{}},state=start('dogfightAssist',c);
  for(const input of [{turn:.1},{look:-.1},{roll:1},{thrust:1},{strafe:1},{lift:1},{brake:true}]){
    const r=stepTechnique(state,{...c,input},1);assert.equal(r.reason,'manual');assert.equal(r.cue,'Your controls');
  }
  for(const [patch,reason] of [[{obstructed:true},'obstruction'],[{selectedId:'other'},'target'],
    [{hostile:false},'target'],[{target:{...c.target,x:2501,z:0}},'target'],[{duel:true},'duel'],[{controlAvailable:false},'control']])
    assert.equal(stepTechnique(state,{...c,...patch},1).reason,reason);
  assert.equal(stepTechnique(state,c,11).reason,'timeout');
  const helm=dogfightInputs(state,c);
  assert.deepEqual(Object.keys(helm).sort(),['brake','drift','lift','look','overdrive','roll','strafe','thrust','turn']);
  assert.equal(helm.drift,true);assert.equal(helm.overdrive,false);
  assert.ok(Math.abs(helm.turn)<=1&&Math.abs(helm.look)<=1);
  assert.deepEqual(helm,dogfightInputs(structuredClone(state),structuredClone(c)));
  const straight={...c,target:{...c.target,x:0}};
  const around=dogfightInputs(state,{...straight,obstacles:[[0,0,225,100]]});assert.notDeepEqual(dogfightInputs(state,straight),around);
});

test('Dogfight Assist tracks the sight after alignment until expiry and resumes pursuit when the firing solution drops',()=>{
  const c={...base(),input:{}};c.pilot={...c.pilot,x:400,z:450};
  let state=start('dogfightAssist',c);state=stepTechnique(state,c,1).state;assert.equal(state.active.phase,'aim');
  assert.ok(dogfightInputs(state,{...c,aim:{x:450,y:0,z:1100}}).turn>0);
  const trailing=stepTechnique(state,{...c,aim:null},2);
  assert.equal(trailing.released,false);
  assert.equal(trailing.state.active.phase,'trail');
  assert.equal(stepTechnique(trailing.state,c,3).state.active.phase,'aim');
  assert.equal(stepTechnique(state,c,2).state.active.phase,'aim');
  const moved={...c,target:{...c.target,y:50,vy:25},aim:{x:400,y:50,z:800}};
  const tracking=dogfightInputs(stepTechnique(state,moved,3).state,moved);
  assert.ok(tracking.look>0 && tracking.lift>0);
});

test('all Dogfight Assist ranks get their full time on helm and a 45-second cooldown',()=>{
  const c={...base(),input:{}};
  for(const [i,seconds] of [6,8,9.5,10.5,11].entries()){
    const rank=i+1,state=start('dogfightAssist',c,rank);
    assert.equal(stepTechnique(state,c,seconds-.01).released,false);
    const done=stepTechnique(state,c,seconds);
    assert.equal(done.reason,'timeout');
    assert.equal(activateTechnique(done.state,'dogfightAssist',rank,c,44.99).reason,'cooldown');
    assert.equal(activateTechnique(done.state,'dogfightAssist',rank,c,45).accepted,true);
  }
});

test('meditation strengthens the existing assist without changing its zone, caps or player exclusions',()=>{
  const state=start('focusedMeditation'),tuning=meditationTuning(state);
  assert.equal(tuning.leadPullMax,AIM_ASSIST.leadPullMax);assert.equal(tuning.beamPullMax,AIM_ASSIST.beamPullMax);
  assert.ok(Math.abs(tuning.leadPullPerRad/AIM_ASSIST.leadPullPerRad-1.33)<1e-9);
  assert.equal(tuning.leadPullPerRad/AIM_ASSIST.leadPullPerRad,tuning.beamPullPerRad/AIM_ASSIST.beamPullPerRad);
  const args={enabled:true,group:'traffic',weapon:{primitive:'projectile',range:3000},pilot:{x:0,y:0,z:0,yaw:0,pitch:0,roll:0},aim:{x:1,y:0,z:1000},turn:0,look:0};
  assert.ok(assistSteering({...args,tuning}).turn>assistSteering(args).turn);
  assert.equal(assistSteering({...args,group:'pilots',tuning}).engaged,false);
  assert.equal(assistSteering({...args,aim:{x:200,y:0,z:1000},tuning}).engaged,false);
});
