// Real content, real NPC launchers and guns (the balance kit's missile bench): guided rounds hit a pilot who holds a heading and can still be beaten by a
// hard break; rails are led. See tools/balance/lib/missile-bench.mjs and missileGuidance / npcGunnery in flight-combat.mjs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {runMissileBench,runGunBench} from '../../tools/balance/lib/missile-bench.mjs';
import {missileGuidance,missileAimPoint,npcGunnery,aimError,closeError} from './flight-combat.mjs';

function missileRate(spec,seeds){
  let hits=0,n=0;
  for(let seed=1;seed<=seeds;seed++)for(const m of runMissileBench(spec,seed).missiles){n++;if(m.hit)hits++;}
  return {rate:n?hits/n:0,n};
}

test("a Dag'Kar missile at 2 km hits a pilot flying straight, and a hard last-moment break beats some of them",()=>{
  const straight=missileRate({launcher:'dagkar',range:2000,behaviour:'straight'},12);
  assert.ok(straight.n>=12 && straight.rate===1,`straight pilot hit rate ${straight.rate} over ${straight.n}`);
  const broken=missileRate({launcher:'dagkar',range:2000,behaviour:'lastbreak'},30);
  assert.ok(broken.n>=30 && broken.rate<.9 && broken.rate>.2,`last-moment break: hit rate ${broken.rate} over ${broken.n}`);
});

test('a capital rack missile can still be dodged with a late break',()=>{
  const broken=missileRate({launcher:'capital',range:2000,behaviour:'lastbreak'},30);
  assert.ok(broken.n>=30 && broken.rate<.8 && broken.rate>.1,`capital missile vs late break: ${broken.rate} over ${broken.n}`);
});

test('an NPC rail is led: it hits a straight pilot at 2 km, and a jinking pilot survives a good share of shots at 3 km',()=>{
  let fired=0,hits=0;
  for(let seed=1;seed<=10;seed++){const run=runGunBench({hullId:'artemis',range:2000,behaviour:'straight'},seed);fired+=run.fired;hits+=run.hits;}
  assert.ok(fired>=20 && hits/fired>=.8,`rail vs straight pilot: ${hits}/${fired}`);
  fired=hits=0;
  for(let seed=1;seed<=20;seed++){const run=runGunBench({hullId:'artemis',range:3000,behaviour:'average'},seed);fired+=run.fired;hits+=run.hits;}
  // Owner 2026-11-29: NPC rails keep the +50 % speed (5125 to 7690 m/s); a jinking pilot is hit more often (23/40 measured) but
  // the owner's playtest found it still avoidable. The bar stays: a jinking pilot must not be hit nearly every time.
  assert.ok(fired>=40 && hits/fired<.65,`rail vs jink at 3 km: ${hits}/${fired}`);
});

test('close NPC rails remain fallible and their deterministic aim error shrinks with range',()=>{
  // The owner flies the small, fast Aurora (strafe 214 m/s, hull half-width about 7 m); a courier's jink is too slow to ever dodge a rail.
  const gun=(seed,ship)=>{let f=0,h=0;for(let s=1;s<=seed;s++){const r=runGunBench({hullId:'artemis',range:1000,behaviour:'average',ship},s);f+=r.fired;h+=r.hits;}return h/f;};
  const rail=gun(30,'aurora-standard');
  assert.ok(rail>.2 && rail<.8,`rail at 1 km vs an Aurora jink: ${rail}`);
  assert.ok(gun(30)>.5,'rail at 1 km still hits a courier jink more often than not');
  {let f=0,h=0;for(let s=1;s<=30;s++){const r=runGunBench({hullId:'artemis',range:1000,behaviour:'strafe',ship:'aurora-standard'},s);f+=r.fired;h+=r.hits;}
    assert.ok(h/f>.25 && h/f<.8,`rail at 1 km vs a full Aurora strafe: ${h}/${f} (was 4-10% with the 15-22 m error disk)`);}
  assert.equal(gun(5),gun(5));
  assert.ok(closeError(1000)>10 && closeError(1000)<=aimError.errorMax && closeError(2500)<2 && closeError(600)>=closeError(1000));
});

test('missile lead aims ahead of a moving target and not at all for a still one',()=>{
  const shot={x:0,y:0,z:0,speed:800},still={x:0,y:0,z:1600};
  assert.deepEqual(missileAimPoint({...shot},still),still);
  const moving={x:0,y:0,z:1600,vx:200,vy:0,vz:0};
  const aim=missileAimPoint({...shot},moving,1/30);
  assert.ok(aim.x>0 && aim.x<=200*missileGuidance.leadMaxSeconds*(missileGuidance.leadGain+missileGuidance.steadyGain)+1e-6);
  assert.ok(npcGunnery.leadFactor>0 && npcGunnery.railLeadFactor>0 && npcGunnery.leadMaxSeconds>1.1);
});

test('steady missile lead solves the forward intercept and respects the remaining flight horizon',()=>{
  const target={x:0,y:0,z:1600,vx:200,vy:0,vz:0};
  const shot={x:0,y:0,z:0,speed:800,range:4000,traveled:0};
  const aim=missileAimPoint({...shot},target);
  const time=aim.x/target.vx;
  assert.ok(Math.abs(Math.hypot(aim.x,aim.z)-shot.speed*time)<1e-8,'lead reaches the intercept at missile speed');
  const limited=missileAimPoint({...shot,range:800,traveled:400},target);
  assert.equal(limited.x,100,'remaining range limits prediction to half a second');
  const distant=missileAimPoint({...shot,range:10000},{...target,z:8000});
  assert.equal(distant.x,200*missileGuidance.leadMaxSeconds,'prediction respects the existing horizon');
});

test('steady target motion earns more prediction than an abrupt transverse reversal',()=>{
  const target={x:0,y:0,z:1600,vx:200,vy:0,vz:0};
  const steady={x:0,y:0,z:0,speed:800,trackVelocity:{x:200,y:0,z:0}};
  const reversed={...steady,trackVelocity:{x:-200,y:0,z:0}};
  const aim=missileAimPoint(steady,target,1/30),breaking=missileAimPoint(reversed,target,1/30);
  assert.ok(aim.x>200,'steady motion gains predictive lead');
  assert.ok(breaking.x<0 && Math.abs(breaking.x)<Math.abs(aim.x)*.4,'a reversal keeps lag but loses the steady-motion boost');
});

test('missiles track straight acceleration but a late break can still evade',()=>{
  for(const launcher of ['dagkar','capital'])for(const ship of ['aurora-standard','meridian-courier']){
    let straight=0,avoided=0;
    for(let seed=1;seed<=16;seed++){
      const spec={launcher,range:2000,ship,varyShotIds:true};
      straight+=runMissileBench({...spec,behaviour:'straight'},seed).missiles.filter(m=>m.cause==='hit').length;
      avoided+=runMissileBench({...spec,behaviour:'lastbreak'},seed).missiles.filter(m=>m.cause==='outturned').length;
    }
    assert.equal(straight,16,`${launcher} against straight ${ship}`);
    assert.ok(avoided>=4,`${launcher} against late-breaking ${ship}: ${avoided}/16 evaded`);
  }
});

test('real missiles improve against repeated Aurora strafes while a courier can still break late',()=>{
  const saved=missileGuidance.steadyGain;
  const avoided=(ship,behaviour)=>{
    let count=0,n=0;
    for(const launcher of ['dagkar','capital'])for(let seed=1;seed<=30;seed++){
      for(const missile of runMissileBench({launcher,range:2000,behaviour,ship},seed).missiles){n++;if(missile.cause==='outturned')count++;}
    }
    assert.equal(n,60);return count;
  };
  try{
    missileGuidance.steadyGain=0;
    const baseline=avoided('aurora-standard','strafe');
    missileGuidance.steadyGain=saved;
    const tuned=avoided('aurora-standard','strafe');
    const late=avoided('meridian-courier','lastbreak');
    assert.ok(tuned<=baseline*.6 && tuned>=15,`baseline ${baseline}, tuned ${tuned}`);
    assert.ok(late>=21,`courier late-break avoided ${late}/60`);
  }finally{missileGuidance.steadyGain=saved;}
});

test('the fitted Vorchan rack hits an Aurora coasting at 160 m/s on reachable courses',()=>{
  for(const [range,geometry] of [[1000,'headon'],[1000,'crossing'],[2000,'crossing']])for(let seed=1;seed<=12;seed++){
    const run=runMissileBench({launcher:'vorchan',range,geometry,behaviour:'drift160',ship:'aurora-standard',varyShotIds:true},seed);
    assert.equal(run.launched,1);assert.equal(run.missiles.length,1);
    assert.equal(run.missiles[0].pilotSpeed,160);
    assert.equal(run.missiles[0].cause,'hit',`${range} m ${geometry}, seed ${seed}: ${run.missiles[0].cause}`);
  }
});

test('single-launch bench attributes a hit, interception and obstruction to real events',()=>{
  const hit=runMissileBench({launcher:'dagkar',range:2000,behaviour:'straight'},1).missiles;
  assert.equal(hit.length,1);assert.equal(hit[0].cause,'hit');
  const stopped=runMissileBench({launcher:'dagkar',range:1000,behaviour:'pd'},1).missiles;
  assert.equal(stopped.length,1);assert.equal(stopped[0].cause,'intercepted');
  // Seed 32 launches beside an outer-belt asteroid, which takes the missile. (The old Omega seed-22 case struck something
  // 0.03 s after launch; the rebuilt Omega's rack moved and that launch now flies clear.)
  const rock=runMissileBench({launcher:'dagkar',range:2000,behaviour:'straight'},32).missiles;
  assert.equal(rock.length,1);assert.equal(rock[0].cause,'obstruction');
  const anvil=runMissileBench({launcher:'anvil',range:2000,behaviour:'straight'},1).missiles;
  assert.equal(anvil.length,1);assert.equal(anvil[0].cause,'hit');
  assert.equal(anvil[0].blast,true);assert.ok(anvil[0].splashDamage>0,'nearby bystander damage is recorded separately');
});
