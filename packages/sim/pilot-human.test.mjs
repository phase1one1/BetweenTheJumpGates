// The player model's mission-fight traits (pilot-model.mjs fight(), pilot-attention.mjs, pilot-tactics.mjs) on the open-space bench
// (pilot-bench.mjs): real hulls, the real mission spawn and mover, real controls and combat. Relations only, never tuning numbers.
// The quick checks; the long duels are in pilot-human-slow.test.mjs (SLOW_FILES).
import test from 'node:test';
import assert from 'node:assert/strict';
import {bench,median} from './pilot-bench.mjs';
import {SKILLS,pilotModel} from './pilot-model.mjs';
import {createAttention} from './pilot-attention.mjs';
import {rng} from './aim-assist-eval.mjs';

test('attention: a hostile behind is engaged later by a novice than by a skilled pilot, and both later than the instant model',{timeout:120000},()=>{
  const behind=[{name:'bad',hullId:'frazi',position:[0,0,-1800]}];
  const engaged=(skill,overrides=null)=>median([1,2,3].map(seed=>bench({skill,seed,overrides,seconds:25,groups:behind,until:out=>Object.keys(out.engagedAt).length>0}).engagedAt['bench:bad:0']??25));
  const novice=engaged('novice'),skilled=engaged('skilled'),instant=engaged('average',{attention:false});
  assert.ok(novice>skilled,'novice '+novice+' s after skilled '+skilled+' s');
  assert.ok(skilled>instant,'skilled '+skilled+' s after the instant model '+instant+' s');
});

test('attention: impact ids are counted per world, so hits in a second world are seen after a jump',()=>{
  const attention=createAttention(SKILLS.average),pilot={id:'p',x:0,y:0,z:0,yaw:0,pitch:0,hull:10,maxHull:10};
  const bandit={id:'b',x:0,y:0,z:-2000,yaw:0,pitch:0,hull:10,maxHull:10};
  attention.begin(0);
  attention.observe({pilot,world:{impacts:[{id:900,ownerId:'x',targetId:'p'}]},hostiles:[bandit],t:0});
  attention.observe({pilot,world:{impacts:[{id:3,ownerId:'b',targetId:'p'}]},hostiles:[bandit],t:1});
  assert.equal(attention.record('b').firedAtMe,1,'the hit in the new world (id 3, under the old world\'s 900) was seen');
  attention.begin(0);
  attention.observe({pilot,world:{impacts:[{id:2,ownerId:'b',targetId:'p'}]},hostiles:[bandit],t:.5});
  assert.equal(attention.record('b').firedAtMe,.5,'begin() resets the count too');
});

test('a model carried into a second fight starts it fresh: same first trigger pull as a new model',{timeout:180000},()=>{
  const model=pilotModel({skill:'average',seed:1,random:rng(5)});
  const first=bench({skill:'average',seed:1,seconds:100,groups:[{name:'bad',hullId:'starfury',count:2,position:[0,0,1500]}],model});
  const far=[{name:'bad',hullId:'cargo',position:[0,0,2000],idle:true}];
  const runsBefore=model.stats.runs;
  const second=bench({skill:'average',seed:2,seconds:20,groups:far,model,until:out=>out.fireAt!==undefined});
  const fresh=bench({skill:'average',seed:2,seconds:20,groups:far,until:out=>out.fireAt!==undefined});
  assert.ok(first.survived>60,'the first fight ran long ('+first.survived+' s)');
  assert.ok(second.fireAt!==undefined&&second.fireAt<=fresh.fireAt+1.5,'the carried model opened fire after '+second.fireAt+' s, a new one after '+fresh.fireAt+' s');
  assert.equal(model.stats.runs,runsBefore,'no run was started in the second fight');
  assert.equal(second.stats.runs,first.stats.runs,'no run was started in the second fight');
});

test('fixation: a novice chases a stray past the ward leash far longer than a skilled pilot, who turns back',{timeout:180000},()=>{
  const groups=[{name:'ward',hullId:'cargo',position:[0,0,-2500],hostile:false},{name:'stray',hullId:'frazi',position:[0,0,900],passive:true}];
  const held=skill=>median([1,2].map(seed=>(bench({skill,seed,seconds:40,wardGroup:'ward',groups}).targetTicks?.['bench:stray:0']??0)/30));
  const novice=held('novice'),skilled=held('skilled');
  assert.ok(novice>skilled+5,'novice held the stray '+novice.toFixed(1)+' s, skilled '+skilled.toFixed(1)+' s');
  assert.ok(skilled<SKILLS.novice.fixateSeconds,'skilled let go before a novice\'s fixation would');
});

test('overdrive: sooner to the first trigger pull from outside firing range, to a ward 4.5 km off and to the gate on a run, never under the floor',{timeout:240000},()=>{
  const cases={
    target:[{groups:[{name:'bad',hullId:'cargo',position:[0,0,6000],idle:true}]},'fireAt'],// Start beyond the courier's extended reach so closing speed matters.
    rejoin:[{wardGroup:'ward',groups:[{name:'ward',hullId:'cargo',position:[0,0,4500],hostile:false},{name:'far',hullId:'cargo',position:[0,0,-9000],idle:true}]},'wardReachedAt'],
    // A long run: out of the hunters’ reach this pilot moves power from engines to shields, which hides the gain over 5 km.
    escape:[{goal:[0,0,9000],escape:true,groups:[{name:'bad',hullId:'starfury',count:2,position:[0,0,-1200]}]},'goalReachedAt']
  };
  for(const [name,[options,key]] of Object.entries(cases)){
    const run=overrides=>[1,2,3].map(seed=>bench({skill:'average',seed,overrides,seconds:60,...options,until:out=>out[key]!==undefined}));
    const withIt=run(null),without=run({overdrive:false}),at=list=>median(list.map(out=>out[key]??60));
    assert.ok(at(withIt)<at(without),name+': '+at(withIt).toFixed(1)+' s with overdrive against '+at(without).toFixed(1)+' s without');
    assert.ok(withIt.every(out=>out.overdriveTicks>0),name+': the overdrive was used');
    assert.equal(withIt.reduce((sum,out)=>sum+out.overdriveFloorBreaches,0),0,name+': the capacitor stayed at or above the overdrive floor');
  }
});

// A Starfury, not a Frazi: a Frazi or Sentri launches a missile about 0.4 s before its guns first hit (calibrated aim, 2026-12-12), and the
// missile warning then breaks the pilot in both arms, so the comparison saw only the warning.
test('evasion: a pilot lined up on breaks before the first hit more often with the trait than without',{timeout:180000},()=>{
  const early=overrides=>[1,2,3,4,5,6].map(seed=>bench({skill:'skilled',seed,overrides,seconds:25,groups:[{name:'bad',hullId:'starfury',position:[0,0,2600]}],until:out=>out.hitTakenAt!==undefined}))
    .filter(out=>out.evadeAt!==undefined&&(out.hitTakenAt===undefined||out.evadeAt<out.hitTakenAt)).length;
  const withIt=early(null),without=early({aimedSeconds:99});
  assert.ok(withIt>without,'broke before the first hit in '+withIt+' of 6 with the trait, '+without+' without (missile warnings only)');
});

test('friendly line: a novice lets go late and lands at least as many hits on the ward in the line as a skilled pilot',{timeout:180000},()=>{
  const groups=[{name:'ward',hullId:'cargo',position:[0,0,700],hostile:false},{name:'bad',hullId:'frazi',position:[0,0,1500],idle:true}];
  const hits=skill=>[1,2,3,4].reduce((sum,seed)=>sum+bench({skill,seed,seconds:30,wardGroup:'ward',groups}).friendlyHits,0);
  const novice=hits('novice'),skilled=hits('skilled');
  assert.ok(novice>=skilled,'friendly hits novice '+novice+', skilled '+skilled);
});

test('every trait is set for every tier and the tiers are ordered where the order is the skill',()=>{
  const keys=Object.keys(SKILLS.average);
  for(const tier of ['novice','skilled'])assert.deepEqual(Object.keys(SKILLS[tier]).sort(),[...keys].sort());
  for(const key of ['noticeForward','noticeBehind','noticeHit','noticeMissile','glanceSeconds','orientSeconds','fixateSeconds','stickiness','evadeReact','brakeError','friendlyReact','stressAim','stressReact','holdDeg','holdSeconds'])
    assert.ok(SKILLS.novice[key]>=SKILLS.average[key]&&SKILLS.average[key]>=SKILLS.skilled[key],key);
  for(const key of ['wWard','breakHull','returnShield','maxRuns'])assert.ok(SKILLS.novice[key]<=SKILLS.average[key]&&SKILLS.average[key]<=SKILLS.skilled[key],key);
  assert.equal(SKILLS.novice.overdrive,false);assert.equal(SKILLS.skilled.drift,true);
});
