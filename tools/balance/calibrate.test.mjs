// Tests of the pilot calibrator: weapon classes (real catalogue), pooling, log sources, file writing, tier placement, and recovery of a known aim error.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SKILLS} from '../../packages/sim/pilot-model.mjs';
import {createHash} from 'node:crypto';
import {classifyWeapon,baseWeaponId} from './lib/weapon-class.mjs';
import {readSources,describeSources,poolWeapons,poolLocks,fittableClasses,placeAmongTiers,writeCalibrationFile,calibrationFile,loadCalibration,
  jointScore,clampVector,clusterSE,searchJoint,sensitivityOf} from './lib/calibration.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {calibrate,buildScenarios,pickFit,enemyHulls,parseArgs,evaluate,REFERENCE_ENEMIES} from './calibrate.mjs';
import {runDuel} from './lib/duel.mjs';
import {stockShipCarrying} from './lib/catalog.mjs';

const RAIL='railgun_u_m1045_ct110_fr240_ps250_rk310Weapon',BEAM='laserHead_u_m1024_fr50_cc95_fd120_rg125_fl200Weapon',PULSE='pulseHead_u_m989_fr80_cc160_rg215_ps210_fl195Weapon';
const GUIDED='heavyLauncher_u_m950_fr80_mg135_ms110_lt130_tr180Weapon',PD='defenseMinigun_u_m1036_fr115_cc260_sd375Weapon';
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const fight=(save,weapons,extra={})=>({time:'2026-01-01T00:00:00Z',save,kind:'combat',ship:'meridian-courier',weapons,locks:{attempts:0,completions:0},...extra});

test('weapon ids map to a base weapon and a class through the real catalogue',()=>{
  const rows=[[BEAM,'laserHead','beam'],[PULSE,'pulseHead','pulse'],[RAIL,'railgun','kinetic'],[GUIDED,'heavyLauncher','guided'],[PD,'defenseMinigun','pointDefence'],
    ['lumen','lumen','beam'],['rangerFusion','rangerFusion','pulse'],['laserPointDefense','laserPointDefense','pointDefence'],['railgun_r1_fr190Weapon','railgun','kinetic']];
  for(const [id,base,cls] of rows){
    const info=classifyWeapon(id);
    assert.equal(info.known,true,id);assert.equal(info.base,base,id);assert.equal(info.cls,cls,id);
  }
  assert.equal(classifyWeapon(PD).aimFit,false);assert.equal(classifyWeapon(BEAM).aimFit,true);assert.equal(classifyWeapon(GUIDED).aimFit,false);
  assert.equal(baseWeaponId('laserHead_r2_fr65Weapon'),'laserHead');
  const unknown=classifyWeapon('notAGun_u_m1_fr1Weapon');
  assert.equal(unknown.known,false);assert.match(unknown.reason,/notAGun/);
});

test('pooling is per weapon, base and class, with point defence and unknown ids set aside',()=>{
  const fights=[fight('x',{[BEAM]:{fired:500,hit:250,unit:'tick'},[PULSE]:{fired:100,hit:30,unit:'shot'},[PD]:{fired:50,hit:25,unit:'shot'},mystery_u_m1Weapon:{fired:10,hit:1,unit:'shot'}}),
    fight('x',{[BEAM]:{fired:100,hit:50,unit:'tick'},lumen:{fired:300,hit:90,unit:'tick'}})];
  const pool=poolWeapons(fights);
  assert.equal(pool.classes.beam.fired,900);assert.equal(pool.classes.beam.hit,390);assert.equal(pool.bases.laserHead.fired,600);
  assert.equal(pool.classes.pulse.rate,.3);assert.equal(pool.excluded.pointDefence.fired,50);
  assert.deepEqual(pool.unknown.map(row=>row.id),['mystery_u_m1Weapon']);
  assert.deepEqual(fittableClasses(pool),['beam','pulse'],'beam has 900 ticks (>=400) and pulse 100 shots (>=60); PD is never an aim class');
  assert.equal(poolLocks([fight('x',{},{locks:{attempts:4,completions:3}}),fight('x',{},{locks:{attempts:6,completions:3}})]).rate,.6);
});

test('log sources skip temporary.jsonl and save:temporary lines by default',()=>{
  const dir=mkdtempSync(join(tmpdir(),'calibrate-'));
  try{
    const line=(save,id='a')=>JSON.stringify(fight(save,{[id]:{fired:1,hit:0,unit:'shot'}}));
    writeFileSync(join(dir,'captain.jsonl'),[line('captain'),line('captain'),line('temporary'),JSON.stringify({kind:'mission'}),'not json'].join('\n')+'\n');
    writeFileSync(join(dir,'temporary.jsonl'),[line('temporary'),line('temporary')].join('\n')+'\n');
    const sources=readSources(dir);
    assert.equal(sources.fights.length,2);assert.equal(sources.files.length,1);assert.equal(sources.skippedFiles.length,1);
    assert.match(describeSources(sources),/used 2 fights from captain\.jsonl \(2\); skipped temporary\.jsonl/);
    assert.equal(readSources(dir,{includeTemporary:true}).fights.length,5);
    assert.equal(readSources(join(dir,'captain.jsonl')).fights.length,2,'a single file is accepted');
    assert.equal(readSources([join(dir,'captain.jsonl'),join(dir,'missing.jsonl')]).files.length,1);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('tier placement and the measured/parameters split in the written file',()=>{
  const tiers={novice:4,average:2,skilled:.8};
  assert.match(placeAmongTiers(1.4,tiers).text,/between average and skilled, 50% of the way from average toward skilled/);
  assert.match(placeAmongTiers(5,tiers).text,/worse than novice/);assert.match(placeAmongTiers(.5,tiers).text,/better than skilled/);
  const shippedBefore=hash(calibrationFile),dir=mkdtempSync(join(tmpdir(),'calibrate-'));
  try{
    const out=join(dir,'out.json'),measured={errorDeg:1.5,delayMs:null,classes:{}};
    let doc=writeCalibrationFile(out,{measured,source:'test'},loadCalibration(calibrationFile));
    assert.equal(doc.measured.errorDeg,1.5);assert.deepEqual(doc.parameters,{},'no tier is touched without --assign');assert.equal(doc.calibrated,false);
    doc=writeCalibrationFile(out,{measured,assign:'average',source:'test'},loadCalibration(out));
    assert.equal(doc.parameters.average.errorDeg,1.5);assert.equal(doc.calibrated,true);assert.equal(JSON.parse(readFileSync(out,'utf8')).measured.errorDeg,1.5);
  }finally{rmSync(dir,{recursive:true,force:true});}
  assert.equal(hash(calibrationFile),shippedBefore,'the shipped pilot-calibration.json is not modified');
});

test('enemy hulls are read from the log lines when present, in any of the supported shapes',()=>{
  assert.deepEqual(enemyHulls({}),{});
  assert.deepEqual(enemyHulls({enemies:['starfury','frazi','starfury','nonsense']}),{starfury:2,frazi:1});
  assert.deepEqual(enemyHulls({enemies:[{hull:'frazi',count:3}]}),{frazi:3});
  assert.deepEqual(enemyHulls({enemies:{thentus:2}}),{thentus:2});
});

test('scenario choice uses the logged fit when it resolves and reports the ones that do not',()=>{
  const aurora='aurora-standard',fights=[
    fight('x',{[BEAM]:{fired:3000,hit:1500,unit:'tick'}},{ship:'aurora-standard~notARealPart~~'}),
    fight('x',{lumen:{fired:3000,hit:1200,unit:'tick'}},{ship:'meridian-courier'}),
    fight('x',{[PULSE]:{fired:300,hit:90,unit:'shot'}},{ship:aurora})];
  const pool=poolWeapons(fights),plan=buildScenarios(fights,pool,{});
  const lumen=plan.scenarios.find(s=>s.ship==='meridian-courier');
  assert.ok(lumen&&lumen.via==='logged fit'&&lumen.targets.lumen.cls==='beam');
  assert.ok(plan.skipped.some(row=>/does not resolve/.test(row.reason)),JSON.stringify(plan.skipped));
  assert.deepEqual(lumen.enemies,[...REFERENCE_ENEMIES],'reference enemies when the log has none');
  const pulse=plan.scenarios.find(s=>Object.values(s.targets).some(t=>t.cls==='pulse'));
  assert.ok(pulse||plan.uncovered.includes('pulse'),'the pulse class gets a scenario or is reported as uncovered, never silently dropped');
  assert.ok(plan.skipped.some(row=>/not in the resolved fit/.test(row.reason)||row.base),'a logged fit that lacks the logged pulse gun is skipped with a reason');
});

test('pickFit reports a class that no error value can reproduce instead of forcing it',()=>{
  const points=[.5,1,2,4].map((errorDeg,i)=>({errorDeg,byClass:{beam:{fired:500,rate:.9-i*.1},pulse:{fired:100,rate:.6-i*.05}}}));
  const fit=pickFit(points,{beam:{rate:.7,fired:1000},pulse:{rate:.2,fired:1000}});
  assert.equal(fit.classes.beam.fitted,true);assert.equal(fit.classes.beam.errorDeg,2);
  assert.equal(fit.classes.pulse.fitted,false);assert.match(fit.classes.pulse.reason,/closest is/);
});

test('the real enemies shape is read and weights scenarios by count; unknown hulls are reported dropped',()=>{
  const enemies=[{hull:'frazi',tier:'standard',faction:'narn',count:3,killed:2},{hull:'starfury',tier:'green',faction:'earth',count:1,killed:1},{hull:'notAHull',tier:'x',faction:'y',count:5,killed:0}];
  const dropped={};
  assert.deepEqual(enemyHulls({enemies},dropped),{frazi:3,starfury:1});assert.deepEqual(dropped,{notAHull:1});
  const fights=[fight('x',{lumen:{fired:3000,hit:1200,unit:'tick'}},{ship:'meridian-courier',enemies,enemiesOmitted:2})];
  const plan=buildScenarios(fights,poolWeapons(fights),{});
  assert.deepEqual(plan.scenarios[0].enemies,['frazi','starfury']);assert.equal(plan.scenarios[0].enemySource,'log');assert.deepEqual(plan.dropped,{notAHull:1});
  assert.equal(plan.matched.beam.fired,3000,'matched pool is what the scenarios fly');
});

test('a mis-shaped graded id is unknown, not mapped to a base',()=>{
  const bad=classifyWeapon('laserHead_u_m1024_garbageWeapon');
  assert.equal(bad.known,false);assert.match(bad.reason,/mis-shaped/);
  assert.equal(classifyWeapon('laserHead_u_m1024_fr50_cc95_fd120_rg125_fl200Weapon').base,'laserHead');
});

test('command line is strict: missing values, option-like values, non-numbers and unknown hulls are refused',()=>{
  assert.throws(()=>parseArgs(['--out']),/needs a value/);
  assert.throws(()=>parseArgs(['--out','--assign','average']),/needs a value/);
  assert.throws(()=>parseArgs(['--runs','abc']),/positive number/);
  assert.throws(()=>parseArgs(['--runs','0']),/positive number/);
  assert.throws(()=>parseArgs(['--runs','1.5']),/whole number/);
  assert.throws(()=>parseArgs(['--limit','NaN']),/positive number/);
  assert.throws(()=>parseArgs(['--enemies','starfury,nothull']),/nothull/);
  assert.throws(()=>parseArgs(['--assign','expert']),/novice, average or skilled/);
  assert.throws(()=>parseArgs(['--bogus']),/unknown option/);
  assert.throws(()=>parseArgs(['--path','sideways']),/fight or step/);
  assert.throws(()=>parseArgs(['--base','ace']),/novice, average or skilled/);
  assert.throws(()=>parseArgs(['--budget','2.5']),/whole number/);
  assert.equal(parseArgs([]).path,'fight','the fight() path is the default');
  const ok=parseArgs(['--log','a','--log','b','--runs','2','--enemies','starfury,frazi','--write-shipped']);
  assert.deepEqual(ok.log,['a','b']);assert.equal(ok.runs,2);assert.deepEqual(ok.enemies,['starfury','frazi']);assert.equal(ok.flags['write-shipped'],true);
});

test('a run without --out or --write-shipped writes nothing, and the shipped file stays byte-identical',()=>{
  const dir=mkdtempSync(join(tmpdir(),'calibrate-')),before=hash(calibrationFile);
  try{
    writeFileSync(join(dir,'empty.jsonl'),'');
    const out=execFileSync(process.execPath,[fileURLToPath(new URL('./calibrate.mjs',import.meta.url)),'--log',dir],{encoding:'utf8'});
    assert.match(out,/nothing written/);assert.equal(hash(calibrationFile),before);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('pickFit demands the noise bound and a bracket: an isolated dip is not a fit',()=>{
  const mk=rates=>rates.map((rate,i)=>({errorDeg:[1,2,3,4][i],byClass:{pulse:{fired:100,rate,se:Math.sqrt(rate*(1-rate)/100)}}}));
  const logged={pulse:{rate:.3,fired:2000}};
  assert.equal(pickFit(mk([.7,.31,.72,.7]),logged).classes.pulse.fitted,false,'close, but the neighbours do not bracket the logged rate');
  assert.match(pickFit(mk([.7,.31,.72,.7]),logged).classes.pulse.reason,/isolated dip/);
  const good=pickFit(mk([.7,.5,.3,.2]),logged);
  assert.equal(good.classes.pulse.fitted,true);assert.equal(good.classes.pulse.errorDeg,3);assert.deepEqual(good.fittedClasses,['pulse']);
  assert.equal(pickFit(mk([.7,.65,.6,.55]),logged).classes.pulse.fitted,false);assert.equal(pickFit(mk([.7,.65,.6,.55]),logged).joint,null);
});

// The model flown at a known error produces its own log; the calibrator must recover that error. One beam ship, a fixed firing window, a coarse grid.
// The older per-class errorDeg fit on the step() path (--path step), kept for comparison.
test('a log flown by the model at 3 deg is recovered within 0.75 deg, from a curve that is sensitive to errorDeg',{timeout:300000},()=>{
  const TRUE=3,ship=stockShipCarrying('vorlonLance',id=>classifyWeapon(id).base),enemies=['starfury'],window=25,fights=[],TRIGGER={fireDeg:4};// the step() path fires only inside fireDeg: held at the pre-calibration 4 deg so it fires enough// a heavy beam: its hit rate falls steeply with errorDeg between 1 and 5 deg
  for(let seed=0;seed<3;seed++){
    const run=runDuel({ship,enemy:enemies[0],kind:'average',limit:window,topUp:true,calibration:{average:{...TRIGGER,errorDeg:TRUE}}},5001+seed);
    fights.push(fight('synthetic',Object.fromEntries(Object.entries(run.combat.weapons).map(([id,w])=>[id,{fired:w.fired,hit:w.hit,unit:w.unit}])),{ship}));
  }
  const plan=buildScenarios(fights,poolWeapons(fights),{max:1,enemies});
  const near=evaluate(plan.scenarios,{...TRIGGER,errorDeg:TRUE},{window,runs:1}).byClass.heavyBeam,far=evaluate(plan.scenarios,{...TRIGGER,errorDeg:12},{window,runs:1}).byClass.heavyBeam;
  assert.ok(Math.abs(near.rate-far.rate)>.05,'the model rate must move with errorDeg (3 deg '+near.rate.toFixed(2)+', 12 deg '+far.rate.toFixed(2)+'), or recovery proves nothing');
  const dir=mkdtempSync(join(tmpdir(),'calibrate-'));
  try{
    writeFileSync(join(dir,'synthetic.jsonl'),fights.map(row=>JSON.stringify(row)).join('\n')+'\n');
    // Match the three synthetic fights with three independent model runs at
    // each point. One duel can produce an isolated dip the fitter must reject.
    const lines=[],{measured}=calibrate({log:dir,runs:fights.length,window,max:1,locks:false,enemies,grid:[1.5,2.25,3,4],path:'step',fixed:TRIGGER,print:text=>lines.push(text)});
    assert.equal(measured.fitted,true,lines.join('\n'));
    assert.ok(Math.abs(measured.errorDeg-TRUE)<=.75,'recovered '+measured.errorDeg+' for true '+TRUE+'\n'+lines.join('\n'));
  }finally{rmSync(dir,{recursive:true,force:true});}
});

// ---- The joint fit (fight path) ----
test('jointScore, clampVector and the per-duel standard error',()=>{
  const logged={beam:{rate:.4},pulse:{rate:.3}};
  const s=jointScore({beam:{fired:500,rate:.5},pulse:{fired:100,rate:.3}},logged,['beam','pulse']);
  assert.ok(Math.abs(s.score-(.01+.01))<1e-9);assert.ok(Math.abs(s.max-.1)<1e-9);assert.equal(s.residuals.pulse,0);
  assert.equal(jointScore({beam:{fired:10,rate:.4}},logged,['beam']).residuals.beam,null,'too few model samples is not a residual');
  assert.deepEqual(clampVector({errorDeg:50,holdDeg:-3,holdSeconds:.123456,fireDeg:2}),{errorDeg:12,holdDeg:0,holdSeconds:.12,fireDeg:2});
  assert.equal(clusterSE([{fired:100,hit:50}]),null,'one duel has no spread');
  assert.equal(clusterSE([{fired:100,hit:50},{fired:100,hit:50}]),0);
  assert.ok(clusterSE([{fired:100,hit:90},{fired:100,hit:10}])>.3,'two disagreeing duels give a large error, whatever the tick count');
});

// A synthetic response surface with the structure the real model shows: errorDeg moves every class (differently), holdDeg only beams a little,
// holdSeconds nothing at all. The search must recover the true vector's identifiable part and the sensitivity check must call the rest weak.
test('joint search recovers a known vector on a synthetic surface and flags what the data cannot pin',()=>{
  const surface=v=>({
    beam:{rate:Math.max(0,Math.min(1,.9-.18*v.errorDeg-.004*v.holdDeg)),fired:500,se:.01},
    heavyBeam:{rate:Math.max(0,Math.min(1,1-.3*v.errorDeg)),fired:500,se:.01},
    pulse:{rate:Math.max(0,Math.min(1,.95-.1*v.errorDeg-.02*v.fireDeg)),fired:200,se:.01}});
  const truth={errorDeg:1.8,holdDeg:10,holdSeconds:.5,fireDeg:3},logged=Object.fromEntries(Object.entries(surface(truth)).map(([cls,c])=>[cls,{rate:c.rate,fired:5000}]));
  let calls=0;const evalAt=v=>{calls++;return {byClass:surface(v)};};
  const found=searchJoint(evalAt,logged,{start:{errorDeg:2,holdDeg:8,holdSeconds:.25,fireDeg:2.5},coarse:{errorDeg:[.7,1.1,1.8,3,5],triggers:[{holdDeg:0,holdSeconds:0},{holdDeg:30,holdSeconds:1.2}]},budget:40});
  assert.ok(found.evaluations<=40&&calls===found.evaluations,'the budget bounds the evaluations and the cache avoids repeats');
  assert.ok(Math.abs(found.best.vector.errorDeg-truth.errorDeg)<=.2,'errorDeg '+found.best.vector.errorDeg);
  assert.ok(found.best.max<=.02,'every class within 2 points at the best vector: '+JSON.stringify(found.best.residuals));
  const again=searchJoint(evalAt,logged,{start:{errorDeg:2,holdDeg:8,holdSeconds:.25,fireDeg:2.5},coarse:{errorDeg:[.7,1.1,1.8,3,5],triggers:[{holdDeg:0,holdSeconds:0},{holdDeg:30,holdSeconds:1.2}]},budget:40});
  assert.deepEqual(again.best.vector,found.best.vector,'deterministic');
  const sens=sensitivityOf(evalAt,found.best.vector,['beam','heavyBeam','pulse']);
  assert.equal(sens.errorDeg.pinned,true);assert.equal(sens.holdSeconds.pinned,false,'holdSeconds moves nothing: weak');
});

test('the controller flies the model on the fight() path when asked, and the step() path stays available',()=>{
  const ship=stockShipCarrying('lumen',id=>classifyWeapon(id).base);
  const fight=runDuel({ship,enemy:'starfury',kind:'skilled',limit:6,topUp:'targets',path:'fight'},11),step=runDuel({ship,enemy:'starfury',kind:'skilled',limit:6,topUp:true,path:'step'},11);
  assert.ok(fight.combat&&step.combat);
  assert.ok(fight.reactor&&Math.abs(fight.reactor.engines+fight.reactor.defenses+fight.reactor.weapons-1)<.05,'reactor shares are reported: '+JSON.stringify(fight.reactor));
  assert.ok(fight.healthMin>=.45,'the pilot is refilled under half health in a targets top-up: '+fight.healthMin);
  assert.throws(()=>runDuel({ship,enemy:'starfury',kind:'skilled',limit:1,path:'bogus'},1),/unknown controller path/);
  assert.deepEqual(runDuel({ship,enemy:'starfury',kind:'skilled',limit:6,topUp:'targets',path:'fight'},11).combat.weapons,fight.combat.weapons,'deterministic');
});

// The model flown on the fight path at a known vector writes its own log (other seeds than the fit flies); the joint fit must recover errorDeg.
// Against moving fighters the pulse rates for neighbouring angles overlap. Score both the pulse
// and the held beam at fixed trigger settings, spending the duel budget on independent samples.
test('a log flown by the model at a known vector is recovered by the joint fit (fight path)',{timeout:120000},()=>{
  // Keep the trigger angle fixed at the fitter's base tier while varying aim error.
  const TRUE={errorDeg:1.2,holdDeg:8,holdSeconds:.25,fireDeg:SKILLS.skilled.fireDeg},ship=stockShipCarrying('vorlonLance',id=>classifyWeapon(id).base),enemies=['starfury'],window=8,fights=[];
  for(let seed=0;seed<4;seed++){
    const run=runDuel({ship,enemy:enemies[0],kind:'skilled',limit:window,topUp:'targets',path:'fight',calibration:{skilled:TRUE}},5001+seed);
    fights.push(fight('synthetic',Object.fromEntries(Object.entries(run.combat.weapons).map(([id,w])=>[id,{fired:w.fired,hit:w.hit,unit:w.unit}])),{ship}));
  }
  const dir=mkdtempSync(join(tmpdir(),'calibrate-'));
  try{
    writeFileSync(join(dir,'synthetic.jsonl'),fights.map(row=>JSON.stringify(row)).join('\n')+'\n');
    const lines=[],{measured}=calibrate({log:dir,runs:6,window,max:1,locks:false,enemies,base:'skilled',budget:3,secondary:false,tiers:false,sensitivity:false,only:['pulse','heavyBeam'],
      coarse:{errorDeg:[.6,1.2,2.4],triggers:[{holdDeg:8,holdSeconds:.25}]},print:text=>lines.push(text)});
    assert.deepEqual([...measured.scoredClasses].sort(),['heavyBeam','pulse'],lines.join('\n'));
    const rates=lines.filter(line=>/^ {2}#\d/.test(line));
    assert.ok(rates.length>=3,'the coarse grid was flown:\n'+lines.join('\n'));
    assert.ok(Math.abs(measured.vector.errorDeg-TRUE.errorDeg)<=.5,'recovered errorDeg '+measured.vector.errorDeg+' for true '+TRUE.errorDeg+'\n'+lines.join('\n'));
    for(const cls of measured.scoredClasses){
      const row=measured.classes[cls];
      assert.ok(row.modelN>0&&Number.isFinite(row.residual)&&Math.abs(row.residual)<=Math.max(.05,2*row.se),'the recovered vector reproduces the synthetic rate within noise: '+JSON.stringify(row));
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test('the measured block is safe to commit: basenames, base weapon and hull keys, no fit ids',()=>{
  const measured={source:'used 3 fights from captain.jsonl (3)',files:[{file:'captain.jsonl',fights:3}],scenarios:[{key:'aurora-standard [pulseHead]'}],vector:{errorDeg:1},classes:{}};
  const dir=mkdtempSync(join(tmpdir(),'calibrate-'));
  try{
    const out=join(dir,'out.json'),doc=writeCalibrationFile(out,{measured,assign:'skilled',source:measured.source},loadCalibration(calibrationFile));
    assert.deepEqual(doc.parameters.skilled,{errorDeg:1},'--assign lays the whole fitted vector over the tier');
    const text=readFileSync(out,'utf8');
    assert.doesNotMatch(text,/[A-Za-z]:\\|\/mnt\/|\/home\/|_u_m\d/,'no local paths or rolled fit ids');
  }finally{rmSync(dir,{recursive:true,force:true});}
});
