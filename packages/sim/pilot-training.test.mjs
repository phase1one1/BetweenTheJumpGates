import test from 'node:test';
import assert from 'node:assert/strict';
import {PILOT_TRAINING_SKILLS, PILOT_TRAINING_RANK_FACTORS, pilotTrainingLevel, pilotTrainingXpForLevel, validatePilotTrainingRanks, derivePilotTrainingEffects, applyPilotTrainingWeapon, pilotTrainingDamageAtRange, trainingCapacity} from './pilot-training.mjs';
import {weapons} from './flight-content.mjs';

test('catalogue contains every stable ID and all rank gates',()=>{
  assert.equal(PILOT_TRAINING_SKILLS.length,33);
  assert.equal(new Set(PILOT_TRAINING_SKILLS.map(s=>s.id)).size,33);
  for(const s of PILOT_TRAINING_SKILLS) for(let rank=1;rank<=5;rank++) {
    const ranks={};
    for(let d=1;d<s.depth;d++) ranks[`${s.path}-${d}`]=3;
    ranks[s.id]=rank;
    const at=validatePilotTrainingRanks(ranks,s.gate+rank-1);
    assert.ok(!at.errors.some(e=>e.id===s.id && e.code==='gate'),s.id);
    assert.ok(validatePilotTrainingRanks(ranks,s.gate+rank-2).errors.some(e=>e.id===s.id && e.code==='gate'),s.id);
  }
});
test('level and point boundaries are derived from XP',()=>{
  assert.equal(pilotTrainingLevel(0),1);assert.equal(pilotTrainingLevel(Infinity),1);
  let previousCost=0;
  for(let level=2;level<=40;level++){
    const threshold=pilotTrainingXpForLevel(level),cost=threshold-pilotTrainingXpForLevel(level-1);
    assert.ok(cost>previousCost);previousCost=cost;
    assert.equal(pilotTrainingLevel(threshold-1),level-1);
    assert.equal(pilotTrainingLevel(threshold),level);
  }
  assert.equal(pilotTrainingXpForLevel(25),1800);
  assert.equal(pilotTrainingXpForLevel(40),3510);
  assert.equal(validatePilotTrainingRanks({'beam-1':2},2).ok,false);
  assert.deepEqual(validatePilotTrainingRanks({'beam-1':1},2),{ok:true,errors:[],spent:1,available:0});
});
test('rejects invalid drafts, unknown IDs and prerequisite refunds',()=>{
  for(const bad of [NaN,Infinity,-1,1.5,6,'1',null]) assert.ok(validatePilotTrainingRanks({'beam-1':bad},40).errors.some(e=>e.code==='rank'));
  assert.ok(validatePilotTrainingRanks({'not-a-skill':1},40).errors.some(e=>e.code==='unknown'));
  assert.ok(validatePilotTrainingRanks({'beam-1':0,'beam-2':1},40).errors.some(e=>e.code==='prerequisite'));
  assert.ok(validatePilotTrainingRanks(Object.assign(Object.create({'beam-1':3}),{'beam-2':1}),40).errors.some(e=>e.code==='prerequisite'));
  assert.ok(validatePilotTrainingRanks(null,40).errors.some(e=>e.code==='ranks'));
  const draft=Object.fromEntries(PILOT_TRAINING_SKILLS.map(s=>[s.id,5]));
  assert.ok(validatePilotTrainingRanks(draft,40).errors.some(e=>e.code==='overspend'));
});
test('independent capacity skills start at level two and use the common rank curve',()=>{
  for(const id of ['cargo-1','mass-1'])assert.ok(validatePilotTrainingRanks({[id]:1},2).ok);
  assert.deepEqual(trainingCapacity(),{cargo:0,mass:0});
  for(const [rank,factor] of PILOT_TRAINING_RANK_FACTORS.entries()){
    assert.deepEqual(trainingCapacity({'cargo-1':rank,'mass-1':rank}),{cargo:.25*factor,mass:.1*factor});
  }
});
test('one rank opens the next skill and the last rank cannot be refunded',()=>{
  for(const {path} of PILOT_TRAINING_SKILLS.filter(s=>s.depth===3)){
    const ranks={[`${path}-1`]:1,[`${path}-2`]:1,[`${path}-3`]:1};
    assert.equal(validatePilotTrainingRanks(ranks,40).ok,true,path);
    for(const depth of [1,2])assert.ok(validatePilotTrainingRanks({...ranks,[`${path}-${depth}`]:0},40).errors.some(e=>e.code==='prerequisite'),path);
  }
});
test('specialties are exclusive by discipline, including weapons; swaps work',()=>{
  const ranks={'beam-1':3,'beam-2':3,'beam-3':1,'gun-1':3,'gun-2':3,'gun-3':1};
  assert.ok(validatePilotTrainingRanks(ranks,40).errors.some(e=>e.code==='specialty'));
  ranks['beam-3']=0; assert.equal(validatePilotTrainingRanks(ranks,40).ok,true);
  ranks['shield-1']=3; ranks['shield-2']=3; ranks['shield-3']=1;
  assert.equal(validatePilotTrainingRanks(ranks,40).ok,true);
});
test('diminishing totals and combined improvements are bounded',()=>{
  for(let rank=0;rank<=5;rank++) assert.equal(derivePilotTrainingEffects({'beam-1':rank}).beamFullRange,.5*PILOT_TRAINING_RANK_FACTORS[rank]);
  const ranks={'shield-2':5,'shield-3':5,'drive-1':5,'drive-3':5,'jets-2':5,'veteran-2':5,'beam-3':5};
  const e=derivePilotTrainingEffects(ranks,{shieldRatio:.2,speedRatio:.8});
  assert.equal(e.shieldRecharge,.33); assert.equal(e.forwardAcceleration,.33); assert.equal(e.braking,.25); assert.equal(e.beamFalloffRecovery,.35);
  assert.equal(derivePilotTrainingEffects(ranks,{shieldRatio:.3,speedRatio:.5}).shieldRecharge,.16);
  assert.equal(derivePilotTrainingEffects(ranks,{shieldRatio:.3,speedRatio:.5}).forwardAcceleration,.20);
});
test('isolated rank-five effects apply the approved normal and conditional limits',()=>{
  // This deliberately combines mutually exclusive specialties to exercise every effect independently; it is not a playable build.
  const ids=['beam-1','beam-2','beam-3','gun-1','gun-2','gun-3','missile-1','missile-2','missile-3','charge-1','charge-2','charge-3','shield-1','shield-2','shield-3','drive-1','drive-2','drive-3','jets-1','jets-2','jets-3','veteran-1','veteran-2','veteran-3'];
  const ranks=Object.fromEntries(ids.map(id=>[id,5])),normal=derivePilotTrainingEffects(ranks),conditional=derivePilotTrainingEffects(ranks,{chargeRatio:.2,shieldRatio:.2,speedRatio:.8,reversingLateral:true,rangeRatio:0});
  for(const [name,expected] of Object.entries({beamFullRange:.5,beamRange:.18,beamFalloffRecovery:.35,pulseIntervalReduction:.15,kineticIntervalReduction:.18,missileRange:.25,missileTurnRate:.33,missileDamage:.25,capacitor:.25,energyCostReduction:.12,shieldCapacity:.2,shieldRecharge:.16,forwardAcceleration:.2,forwardSpeed:.12,lateralAcceleration:.2,braking:.25,driftCorrection:.25,turnResponse:.2}))assert.ok(Math.abs(normal[name]-expected)<1e-9,name);
  for(const [name,expected] of Object.entries({closeDamage:.25,energyCostReduction:.25,shieldRecharge:.33,forwardAcceleration:.33,lateralAcceleration:.33,turnResponse:.33}))assert.ok(Math.abs(conditional[name]-expected)<1e-9,name);
});
test('real fitted weapon copies retain affixes and respect band and damage limits',()=>{
  const beam=Object.values(weapons).find(w=>w.primitive==='beam' && w.fullRange<w.range);
  assert.ok(beam);
  const fitted={...beam,damage:beam.damage*1.1}, old={...fitted};
  const trained=applyPilotTrainingWeapon(fitted,{'beam-1':5,'beam-2':5,'charge-2':5},{kind:'beam'});
  assert.deepEqual(fitted,old); assert.ok(trained.range>fitted.range); assert.ok(trained.fullRange<=fitted.range);
  assert.ok(trained.energyCost<=fitted.energyCost); assert.equal(trained.damage,fitted.damage);
  const nearLimit={...fitted,fullRange:fitted.range*.95,falloffRange:undefined};
  assert.equal(applyPilotTrainingWeapon(nearLimit,{'beam-1':5,'beam-2':5},{kind:'beam'}).fullRange,nearLimit.range);
  assert.equal(pilotTrainingDamageAtRange(50,100,{'beam-3':5},{kind:'beam'}),67.5);
  assert.equal(pilotTrainingDamageAtRange(120,100,{'beam-3':5},{kind:'beam'}),100);
  const unusual={...fitted,falloffRange:fitted.fullRange/2};
  assert.deepEqual(applyPilotTrainingWeapon(unusual,{}, {kind:'beam'}),unusual);
});
test('conditional close damage and missile changes preserve unrelated fields',()=>{
  const missile=Object.values(weapons).find(w=>w.primitive==='guided_projectile'); assert.ok(missile);
  const copy=applyPilotTrainingWeapon(missile,{'missile-1':5,'missile-2':5,'missile-3':5},{kind:'missile'});
  assert.ok(copy.range>missile.range && copy.turnRate>missile.turnRate && copy.damage>missile.damage);
  assert.equal(copy.speed,missile.speed); assert.equal(copy.radius,missile.radius);
  assert.ok(Math.abs(pilotTrainingDamageAtRange(100,100,{'gun-3':5},{kind:'pulse',rangeRatio:.25})-125)<1e-9);
  assert.equal(pilotTrainingDamageAtRange(100,100,{'gun-3':5},{kind:'pulse',rangeRatio:.5}),100);
  assert.equal(applyPilotTrainingWeapon(null,{},{}),null);
});
test('sample builds and situational conditions retain the ordinary profile when inactive',()=>{
  assert.equal(validatePilotTrainingRanks({'drive-1':5,'drive-2':4},13).ok,true);
  assert.equal(validatePilotTrainingRanks({'drive-1':5,'drive-2':5,'drive-3':3,'jets-1':5,'jets-2':5},27).ok,true);
  const ranks={'charge-2':5,'charge-3':5,'jets-1':5,'jets-3':5,'veteran-1':5,'veteran-3':5};
  const normal=derivePilotTrainingEffects(ranks);
  assert.equal(normal.energyCostReduction,.12); assert.equal(normal.lateralAcceleration,.20); assert.equal(normal.turnResponse,.20);
  const active=derivePilotTrainingEffects(ranks,{chargeRatio:.24,reversingLateral:true,speedRatio:.71});
  assert.equal(active.energyCostReduction,.25); assert.equal(active.lateralAcceleration,.33); assert.equal(active.turnResponse,.33);
  const weapon={primitive:'charged_projectile',energyCost:20,cooldown:2};
  assert.ok(Math.abs(applyPilotTrainingWeapon(weapon,ranks,{energyWeapon:true,chargeRatio:.24}).energyCost-15)<1e-9);
  assert.equal(weapon.energyCost,20);
});
