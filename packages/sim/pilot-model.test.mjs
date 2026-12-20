import test from 'node:test';
import assert from 'node:assert/strict';
import {playFlown,combatLeaves} from './mission-combat-flight.mjs';
import {definitions} from './mission-autoplay-support.mjs';
import {createCombatTelemetry} from './combat-telemetry.mjs';
import {skillParameters,SKILLS} from './pilot-model.mjs';
import {watchRegion} from '../../tools/balance/lib/hook.mjs';

// Real content throughout: a real contract mission (intercept: a real raider), the real Frazi retrofit with its seeker, real controls.
const mission=definitions.find(d=>d.id==='contract-strike-ragesh-port-0')??definitions.find(d=>Object.values(d.nodes).some(n=>combatLeaves(n).some(l=>l.type==='destroy')));

test('the player model fires its seeker through a real lock, spends ammo and the telemetry sees it',{timeout:120000},()=>{
  const telemetry=createCombatTelemetry({only:'ace'});
  const result=watchRegion((region,world)=>{if(world.pilots.has('ace'))telemetry.sample(region,1/30);},()=>playFlown(mission,{loadout:'frazi-retrofit',pilot:{skill:'average',seed:3}}));
  assert.equal(result.error,undefined);
  const fights=telemetry.finish(),pooled=fights.reduce((s,f)=>({fired:s.fired+(f.weapons.seeker?.fired??0),attempts:s.attempts+f.locks.attempts,done:s.done+f.locks.completions,missiles:s.missiles+f.missiles.fired}),{fired:0,attempts:0,done:0,missiles:0});
  assert.ok(pooled.fired>=1,'a seeker was fired');
  assert.ok(pooled.attempts>=1&&pooled.done>=1&&pooled.done<=pooled.attempts,'locks were attempted and completed');
  assert.equal(pooled.missiles,pooled.fired);
  assert.ok(result.pilot.ammo<8,'the seeker magazine (8 rounds) was spent: '+result.pilot.ammo);
  assert.ok(result.model.stats.secondaryTicks>0);
});

test('without the option nothing changes: no model, no secondary fired',{timeout:120000},()=>{
  // The plain human model loses this fight on some seeds, and a death returns early without a model field. Winning is not what this test is
  // about, so it takes the first seed that lives.
  let result;
  for(const seed of [1,2,3,4,5,6,7,8]){result=playFlown(mission,{loadout:'frazi-retrofit',human:{seed,aimer:'two'}});if(!result.error)break;}
  assert.equal(result.error,undefined);
  assert.equal(result.model,null);
  assert.equal(result.pilot.ammo,8,'the old pilots never fire the secondary');
});

test('skills are ordered and a calibration overrides one skill only',()=>{
  assert.ok(SKILLS.novice.errorDeg>SKILLS.average.errorDeg&&SKILLS.average.errorDeg>SKILLS.skilled.errorDeg);
  assert.equal(skillParameters('average',{parameters:{average:{errorDeg:1.25}}}).errorDeg,1.25);
  assert.equal(skillParameters('skilled',{parameters:{average:{errorDeg:1.25}}}).errorDeg,SKILLS.skilled.errorDeg);
  assert.throws(()=>skillParameters('ace'));
});

// A held beam (2026-12-12): the pilot sees the line miss and lets go a reaction time after its strikes stop, instead of sweeping it
// through the wide trigger-hold cone. Behaviour, not tuning: no run of missing ticks outlasts the beam's minimum hold plus the reaction time.
test('a held beam is let go once it stops striking: no long sweep of a live beam over empty space',{timeout:300000},async()=>{
  const {bench}=await import('./pilot-bench.mjs');
  const {pilotModel,SKILLS}=await import('./pilot-model.mjs');
  const {rng}=await import('./aim-assist-eval.mjs');
  const {vorlonFighterFitId}=await import('./vorlon-ships.mjs');
  for(const skill of ['skilled','novice']){
    let streak=0,longest=0,live=0,world=null;
    const model=pilotModel({skill,seed:1,random:rng(7919+13)}),fight=model.fight;
    model.fight=args=>{world=args.world;return fight(args);};
    bench({skill,seed:1,model,loadout:vorlonFighterFitId,seconds:20,groups:[{name:'bad',hullId:'starfury',position:[0,0,1500]}],until:()=>{
      const beam=(world?.shots??[]).find(shot=>shot.ownerId==='p'&&shot.held);
      if(beam){live++;streak=beam.impact?0:streak+1;longest=Math.max(longest,streak);}else streak=0;
      return false;
    }});
    const p=SKILLS[skill],limit=Math.ceil(30*(.3+p.reactSeconds*(1+p.stressReact)))+3;
    assert.ok(live>0,skill+' opened its beam');
    assert.ok(longest<=limit,skill+' held a missing beam '+longest+' ticks (limit '+limit+')');
  }
});

// A charged secondary (2026-12-12): the coil is wound while the target is ahead, held full, and let go on the aim. Letting go of an
// unfinished coil cancels it, so a pilot that wound only while already on aim never finished one. Real logged fit (laser + railgun).
const RAIL_FIT='aurora-standard~laserHead_u_m1035_fr75_cc150_fd170_rg125_fl305~sheathShield~laserHead_u_m1043_fr85_cc110_fd155_rg190_fl305~regimeMarines_u_m977~regimePlating_u_m1021~listeningArray_u_m993~houseDrive_u_m1021_th145~houseReactor_u_m970~vernierJets_u_m1012_rl145@wing-gun=railgun_u_m1045_ct110_fr240_ps250_rk310';
test('a charged secondary is wound ahead of the aim and released on it: skilled and average pilots fire their railgun in a duel',{timeout:300000},async()=>{
  const {bench}=await import('./pilot-bench.mjs');
  // Average (2026-12-12): its nose lags a turning fighter by several degrees, so it releases on the widening patience cone.
  for(const skill of ['skilled','average']){
    const releases=[1,2].map(seed=>bench({skill,seed,loadout:RAIL_FIT,seconds:30,groups:[{name:'bad',hullId:'salt-jackal',position:[0,0,1500]}]}).stats.chargeReleases);
    assert.ok(releases.some(n=>n>0),skill+' released '+releases.join('/')+' charged shots');
  }
});
