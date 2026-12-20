// Fits the simulated pilot (packages/sim/pilot-model.mjs) to the owner's playtest log:
//   node tools/balance/calibrate.mjs [--log <file|folder>...] [--out <file>] [--assign <tier>] [--runs 2] [--window 12] [--limit 30] [--max-scenarios 4]
//     [--enemies a,b,c] [--path fight|step] [--base skilled] [--budget 18] [--include-temporary] [--write-shipped] [--force-single] [--no-locks]
//     [--check-tiers] [--explore-firing]
// Output: a run prints its report and writes NOTHING unless --out <file> (a local scratch file, not for commit: it carries full ship fit ids under
// `detail`) or --write-shipped (the shipped tools/balance/pilot-calibration.json: its `measured` block, which carries only basenames and base
// weapon + hull keys; tier `parameters` change only with --assign and a fitted result).
// Scenarios. The log's {kind:'combat'} lines are pooled per weapon CLASS (lib/weapon-class.mjs: beam, heavyBeam, pulse, burst, kinetic; guided and
// point-defence weapons are reported, not aim-fitted). Scenarios are the log's most-used ship fits that resolve in the real catalogue
// (describeLoadout accepts a full logged fit id); a stock ship carrying the same base weapon is the fallback. Each scenario is flown against the
// hulls named by the log's `enemies` field ([{hull,tier,faction,count,killed}], weighted by count), or, when lines have none, the reference
// FIGHTERS below, in a fixed firing window of --window seconds (runDuel's harness option topUp keeps the targets alive).
// Method (--path fight, the default since 2026-12-12). The model is flown through fight() exactly as mission-combat-flight.mjs fly() flies it on the
// `pilot:` path (lib/controller.mjs path 'fight'), with the --base tier's other traits, and ONE vector (errorDeg, holdDeg, holdSeconds, fireDeg)
// is searched jointly over every aim class the model fires enough: a coarse grid (errorDeg x two trigger habits), then a pattern search, with
// common random numbers (the same duel seeds at every vector) and at most --budget evaluations (lib/calibration.mjs searchJoint). The result is
// "fitted" only when every scored class is within 5 points AND its per-duel standard error is under 5 points. Then: a sensitivity check per
// parameter (pinned or weak), health left in ordinary duels against the log, lock completion under behaviours that could lose a lock, reactor
// share, and the shipped tiers' own hit rates on the same scenarios. --check-tiers prints that last table alone.
// Method (--path step, the older one, kept for comparison): errorDeg alone, per class, on the model's step() path (pickFit below).
// Single process, seeded, one duel at a time. Runtime on the real log with --runs 2: see the README.
import {writeFileSync,existsSync} from 'node:fs';
import {join,dirname,resolve,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readSources,describeSources,poolWeapons,poolLocks,fittableClasses,minSample,placeAmongTiers,writeCalibrationFile,loadCalibration,calibrationFile,MIN_LOCKS,
  JOINT_PARAMETERS,jointNeed,searchJoint,sensitivityOf,clusterSE} from './lib/calibration.mjs';
import {classifyWeapon,AIM_CLASSES,classLabels} from './lib/weapon-class.mjs';
import {runDuel} from './lib/duel.mjs';
import {playerShips,stockShipCarrying} from './lib/catalog.mjs';
import {describeLoadout} from '../../packages/sim/flight-content.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {SKILLS} from '../../packages/sim/pilot-model.mjs';

const here=dirname(fileURLToPath(import.meta.url)),root=join(here,'..','..');
/**
 * Enemy hulls flown against when the log lines carry no `enemies` field: the armed fighters most often named as hostile spawns in content/missions
 * (hullId counts over the story missions and contract generators: salt-jackal 23, starfury 18, sentri 11, frazi 8; cargo, white-star, shadow and
 * vorlon hulls are wards or story ships and are left out). These are fighters, like the logged fights. Hit rates against capitals are not comparable.
 */
export const REFERENCE_ENEMIES=Object.freeze(['salt-jackal','starfury','sentri']);
export const ERROR_GRID=Object.freeze([.5,1,2,3,5,8,12]);
export const TOLERANCE=.05;
const DELAYS=[100,200,320];
const TRACKING=[.25,.5,.65,.85,1];
const pct=value=>value===null||value===undefined||!Number.isFinite(value)?'n/a':(value*100).toFixed(1)+'%';
const standardError=(rate,n)=>n>0?Math.sqrt(rate*(1-rate)/n):null;
/** Model samples required before a point counts: ticks come many to a second and are highly correlated, so beams need more. */
export const needModel=cls=>cls==='beam'||cls==='heavyBeam'?200:60;

/** Strict command line: {log:[...], out, assign, runs, window, limit, maxScenarios, enemies, flags}. Throws on a bad or missing value. */
export function parseArgs(argv){
  const values={log:[],out:null,assign:null,runs:2,window:12,limit:30,maxScenarios:4,enemies:null,path:'fight',base:'skilled',budget:JOINT_BUDGET,classes:null};
  const valued={log:'log',out:'out',assign:'assign',runs:'runs',window:'window',limit:'limit','max-scenarios':'maxScenarios',enemies:'enemies',path:'path',base:'base',budget:'budget',classes:'classes'};
  const numeric=new Set(['runs','window','limit','maxScenarios','budget']);
  const flags=new Set(['include-temporary','write-shipped','force-single','explore-firing','no-locks','check-tiers']),on={};
  for(let i=0;i<argv.length;i++){
    const arg=argv[i];
    if(!arg.startsWith('--'))throw new Error('unexpected argument '+arg);
    const name=arg.slice(2);
    if(flags.has(name)){on[name]=true;continue;}
    if(!(name in valued))throw new Error('unknown option '+arg);
    const value=argv[++i];
    if(value===undefined||value.startsWith('--'))throw new Error(arg+' needs a value');
    const key=valued[name];
    if(numeric.has(key)){
      if(!/^\d+(\.\d+)?$/.test(value)||Number(value)<=0)throw new Error(arg+' needs a positive number, got '+value);
      values[key]=Number(value);
    }else if(key==='log')values.log.push(value);
    else if(key==='enemies')values.enemies=checkEnemies(value.split(',').map(id=>id.trim()).filter(Boolean));
    else if(key==='classes'){values.classes=value.split(',').map(id=>id.trim()).filter(Boolean);const bad=values.classes.filter(cls=>!AIM_CLASSES.includes(cls));if(bad.length||!values.classes.length)throw new Error('--classes takes aim classes ('+AIM_CLASSES.join(', ')+'), got '+value);}
    else values[key]=value;
  }
  if(values.assign&&!SKILLS[values.assign])throw new Error('--assign takes novice, average or skilled');
  if(!SKILLS[values.base])throw new Error('--base takes novice, average or skilled');
  if(!['fight','step'].includes(values.path))throw new Error('--path takes fight or step');
  for(const key of ['runs','maxScenarios','budget'])if(!Number.isInteger(values[key]))throw new Error('--'+({runs:'runs',maxScenarios:'max-scenarios',budget:'budget'}[key])+' needs a whole number');
  return {...values,flags:on};
}
/** Hull ids must exist in the fleet catalogue; throws before any duel is flown. */
export function checkEnemies(ids){
  const bad=ids.filter(id=>!fleetFits[id]);
  if(bad.length||!ids.length)throw new Error('--enemies: '+(ids.length?'unknown hull id(s) '+bad.join(', ')+' (see packages/sim/faction-fleet.mjs fleetFits)':'no hulls given'));
  return ids;
}

/** Enemy hull counts of one log line: [{hull,tier,faction,count,killed}] (the real shape), or an array of ids, or {hull:count}. `tier` is not used by the duel. */
export function enemyHulls(fight,dropped=null){
  const raw=fight?.enemies,out={};
  if(!raw)return out;
  const add=(id,count=1)=>{
    if(typeof id==='string'&&fleetFits[id])out[id]=(out[id]??0)+(Number(count)||1);
    else if(dropped&&id!==undefined)dropped[String(id)]=(dropped[String(id)]??0)+1;
  };
  if(Array.isArray(raw))for(const row of raw)typeof row==='string'?add(row):add(row?.hull??row?.hullId??row?.id,row?.count);
  else if(typeof raw==='object')for(const [id,count] of Object.entries(raw))add(id,count);
  return out;
}
const resolves=fit=>{try{return !!describeLoadout(fit)?.hull;}catch{return false;}};
const weaponIdsOf=fit=>{const groups=describeLoadout(fit).weaponGroups??{};return new Set([...(groups.primary??[]),...(groups.secondary??[])].map(weapon=>weapon.id));};
const hullOf=ship=>String(ship).split('~')[0];
const scenarioKey=scenario=>hullOf(scenario.ship)+' ['+[...new Set(Object.keys(scenario.targets).map(id=>classifyWeapon(id).base??'?'))].join('+')+']';

/**
 * Picks the scenarios the model flies: each aim class's best resolvable fit first (rarest class first), then second fits, at most `max`.
 * Returns {scenarios:[{ship,via,matchBy,targets:{id:{fired,hit,cls}},enemies,enemySource,fights}], uncovered, skipped, dropped, matched:{cls:n}}.
 */
export function buildScenarios(fights,pool,{max=4,enemies=REFERENCE_ENEMIES}={}){
  const groups=new Map(),dropped={};
  for(const fight of fights){
    if(!fight.ship)continue;
    const g=groups.get(fight.ship)??groups.set(fight.ship,{ship:fight.ship,fights:0,weapons:{},enemies:{}}).get(fight.ship);
    g.fights++;
    for(const [id,row] of Object.entries(fight.weapons??{})){const w=g.weapons[id]??(g.weapons[id]={fired:0,hit:0});w.fired+=row.fired??0;w.hit+=Math.min(row.hit??0,row.fired??0);}
    for(const [hull,count] of Object.entries(enemyHulls(fight,dropped)))g.enemies[hull]=(g.enemies[hull]??0)+count;
  }
  const classes=fittableClasses(pool),picks=[],skipped=[];
  for(const cls of [...classes].sort((a,b)=>pool.classes[a].fired-pool.classes[b].fired)){
    const ranked=[...groups.values()].map(g=>{
      const ids=Object.keys(g.weapons).filter(id=>pool.weapons[id]?.info?.cls===cls);
      return {g,ids,fired:ids.reduce((a,id)=>a+g.weapons[id].fired,0)};
    }).filter(row=>row.fired>0).sort((a,b)=>b.fired-a.fired);
    let taken=0;
    for(const row of ranked){
      if(taken>=2)break;
      if(!resolves(row.g.ship)){skipped.push({hull:hullOf(row.g.ship),reason:'fit id does not resolve'});continue;}
      if(!row.ids.some(id=>weaponIdsOf(row.g.ship).has(id))){skipped.push({hull:hullOf(row.g.ship),reason:'logged '+cls+' weapons are not in the resolved fit'});continue;}
      picks.push({rank:taken,g:row.g});taken++;
    }
  }
  const chosen=new Map();for(const pick of [...picks].sort((a,b)=>a.rank-b.rank))if(!chosen.has(pick.g.ship))chosen.set(pick.g.ship,pick.g);
  const scenarios=[...chosen.values()].slice(0,max).map(g=>{
    const have=weaponIdsOf(g.ship),targets={};
    for(const [id,row] of Object.entries(g.weapons)){
      const cls=pool.weapons[id]?.info?.cls;
      if(AIM_CLASSES.includes(cls)&&have.has(id))targets[id]={fired:row.fired,hit:row.hit,cls};
    }
    // Enemies weighted by count: the logged hulls this fit met most, at most three.
    const named=Object.entries(g.enemies).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([hull])=>hull);
    return {ship:g.ship,via:'logged fit',matchBy:'id',targets,enemies:named.length?named:[...enemies],enemySource:named.length?'log':'reference',fights:g.fights};
  });
  const covered=new Set(scenarios.flatMap(s=>Object.values(s.targets).map(t=>t.cls))),uncovered=[];
  const idBases=new Set(scenarios.flatMap(s=>Object.keys(s.targets).map(id=>classifyWeapon(id).base)));
  for(const cls of classes){
    if(covered.has(cls))continue;
    let added=0;
    for(const [base,row] of Object.entries(pool.bases).filter(([,r])=>r.cls===cls).sort((a,b)=>b[1].fired-a[1].fired)){
      if(added>=2)break;
      if(idBases.has(base))continue;// already counted through an id-matched scenario: never twice
      const ship=stockShipCarrying(base,id=>classifyWeapon(id).base);
      if(!ship){skipped.push({base,reason:'no stock ship carries '+base});continue;}
      scenarios.push({ship,via:'stock ship carrying '+base,matchBy:'base',targets:{[base]:{fired:row.fired,hit:row.hit,cls}},enemies:[...enemies],enemySource:'reference',fights:null});
      added++;
    }
    if(!added)uncovered.push(cls);
  }
  return {scenarios,uncovered,skipped,dropped,matched:loggedByClass(scenarios)};
}
/** Logged totals over the weapons the scenarios actually fly (the matched pool), per class. */
export function loggedByClass(scenarios){
  const out={};
  for(const scenario of scenarios)for(const target of Object.values(scenario.targets)){const c=out[target.cls]??(out[target.cls]={fired:0,hit:0});c.fired+=target.fired;c.hit+=target.hit;}
  for(const c of Object.values(out))c.rate=c.fired?c.hit/c.fired:null;
  return out;
}

/**
 * Flies every scenario (each enemy, `runs` seeds) at one parameter set over a fixed firing window; returns {byClass:{cls:{fired,hit,rate,se}}, duels, errors}.
 * A duel that throws is recorded in `errors` and skipped; the rest go on.
 */
export function evaluate(scenarios,parameters,{runs=1,window=12,seedBase=1,path='step',topUp=path==='fight'?'targets':true,kind='average'}={}){
  const byClass={},errors=[],perDuel={},reactor={engines:0,defenses:0,weapons:0,duels:0};let duels=0;
  scenarios.forEach((scenario,index)=>{
    for(const enemy of scenario.enemies)for(let k=0;k<runs;k++){
      let result;
      // Common random numbers: the seed depends on the scenario and run only, never on the parameters.
      try{result=runDuel({ship:scenario.ship,enemy,kind,limit:window,topUp,path,calibration:parameters?{[kind]:parameters}:null},seedBase+index*101+k);}
      catch(error){errors.push({hull:hullOf(scenario.ship),enemy,error:String(error?.message??error).slice(0,120)});continue;}
      duels++;
      if(result.reactor){for(const key of ['engines','defenses','weapons'])reactor[key]+=result.reactor[key];reactor.duels++;}
      const mine={},duel=index+':'+enemy+':'+k;
      for(const [id,row] of Object.entries(result.combat.weapons)){
        const key=scenario.matchBy==='id'?id:classifyWeapon(id).base,target=scenario.targets[key];
        if(!target)continue;
        const c=byClass[target.cls]??(byClass[target.cls]={fired:0,hit:0}),hit=Math.min(row.hit,row.fired);c.fired+=row.fired;c.hit+=hit;
        const d=mine[target.cls]??(mine[target.cls]={i:duel,fired:0,hit:0});d.fired+=row.fired;d.hit+=hit;
      }
      for(const [cls,row] of Object.entries(mine))(perDuel[cls]??=[]).push(row);
    }
  });
  // The standard error is per duel (cluster): ticks and shots inside one duel are not independent.
  for(const [cls,c] of Object.entries(byClass)){c.rate=c.fired?c.hit/c.fired:null;c.se=c.fired?Math.max(clusterSE(perDuel[cls]??[])??0,standardError(c.rate,c.fired)):null;c.duels=(perDuel[cls]??[]).length;c.rows=perDuel[cls]??[];}
  const share=reactor.duels?Object.fromEntries(['engines','defenses','weapons'].map(key=>[key,reactor[key]/reactor.duels])):null;
  return {byClass,duels,errors,reactor:share};
}

/**
 * Per-class and joint fit over the evaluated points. Pure: `points` is [{errorDeg, byClass}], `logged` the matched logged rates per class.
 * Fitted = the closest point is within max(tolerance, 2 x its standard error) AND the point and its grid neighbours bracket the logged rate.
 */
export function pickFit(points,logged,{tolerance=TOLERANCE,minModel=needModel}={}){
  const need=typeof minModel==='function'?minModel:()=>minModel,classes={};
  for(const [cls,target] of Object.entries(logged)){
    const usable=points.filter(p=>(p.byClass[cls]?.fired??0)>=need(cls)).sort((a,b)=>a.errorDeg-b.errorDeg);
    if(!usable.length){classes[cls]={fitted:false,reason:'the model fired too few '+cls+' samples (under '+need(cls)+') at every error value'};continue;}
    let at=0;
    usable.forEach((p,i)=>{if(Math.abs(p.byClass[cls].rate-target.rate)<Math.abs(usable[at].byClass[cls].rate-target.rate))at=i;});
    const best=usable[at],m=best.byClass[cls],gap=m.rate-target.rate,rates=usable.map(p=>p.byClass[cls].rate);
    const near=usable.slice(Math.max(0,at-1),at+2).map(p=>p.byClass[cls].rate),bracketed=Math.min(...near)<=target.rate&&target.rate<=Math.max(...near);
    const allowed=Math.max(tolerance,2*(m.se??0)),close=Math.abs(gap)<=allowed,fitted=close&&bracketed;
    classes[cls]={fitted,errorDeg:best.errorDeg,modelRate:m.rate,se:m.se,residual:gap,modelFired:m.fired,
      range:{min:Math.min(...rates),max:Math.max(...rates),errorFrom:usable[0].errorDeg,errorTo:usable.at(-1).errorDeg},
      ...(fitted?{}:{reason:close?'the closest point ('+pct(m.rate)+' at '+best.errorDeg+' deg) is an isolated dip: its neighbours do not bracket the logged '+pct(target.rate):
        'the model rate ranges '+pct(Math.min(...rates))+' to '+pct(Math.max(...rates))+' over errorDeg '+usable[0].errorDeg+' to '+usable.at(-1).errorDeg+
        ', the closest is '+pct(m.rate)+' (+-'+pct(m.se)+') at '+best.errorDeg+' deg, against '+pct(target.rate)+' logged'})};
  }
  // Joint: the one errorDeg minimising the volume-weighted squared gap over the FITTED classes only.
  const names=Object.keys(logged).filter(cls=>classes[cls].fitted);
  let joint=null;
  for(const p of points){
    let score=0,count=0;
    for(const cls of names){const m=p.byClass[cls];if(!m||m.fired<need(cls))continue;score+=Math.sqrt(logged[cls].fired)*(m.rate-logged[cls].rate)**2;count++;}
    if(count===names.length&&names.length&&(!joint||score<joint.score))joint={score,errorDeg:p.errorDeg,point:p};
  }
  const rows={};
  if(joint)for(const cls of names)rows[cls]={modelRate:joint.point.byClass[cls].rate,residual:joint.point.byClass[cls].rate-logged[cls].rate};
  const degs=names.map(cls=>classes[cls].errorDeg),spread=degs.length>1?Math.max(...degs)/Math.min(...degs):1;
  return {classes,fittedClasses:names,joint:joint?{errorDeg:joint.errorDeg,rows}:null,disagreement:spread>1.6?{ratio:spread,min:Math.min(...degs),max:Math.max(...degs)}:null};
}

/** Lock success: logged against the model over a tracking sweep (ordinary duels). Reports whether any tested value reproduces it; never forces one. */
function lockStudy(logged,{runs,limit,errorDeg,log}){
  const ship=playerShips.find(s=>!s.special&&/seeker/.test((describeLoadout(s.loadout).weaponGroups.secondary??[]).map(w=>w.id).join()));
  if(!ship)return {studied:false,reason:'no stock ship carries a seeker secondary'};
  const rows=[];
  for(const tracking of TRACKING){
    let attempts=0,completions=0;
    for(let k=0;k<runs*3;k++){
      try{
        const result=runDuel({ship:ship.loadout,enemy:'starfury',kind:'average',limit,calibration:{average:{tracking,...(errorDeg?{errorDeg}:{})}}},9000+k);
        attempts+=result.combat.locks.attempts;completions+=result.combat.locks.completions;
      }catch(error){log('  locks: duel failed ('+String(error?.message).slice(0,80)+')');}
    }
    rows.push({tracking,attempts,completions,rate:attempts?completions/attempts:null});
    log('  locks: tracking '+tracking+' -> '+pct(rows.at(-1).rate)+' ('+completions+'/'+attempts+')');
  }
  const rates=rows.map(r=>r.rate).filter(rate=>rate!==null);
  if(!rates.length)return {studied:true,ship:ship.loadout,rows,modelMin:null,modelMax:null,reproducible:false,verdict:'the model made no lock attempts in any run, so nothing can be compared'};
  const near=rows.filter(r=>r.rate!==null&&Math.abs(r.rate-logged.rate)<=TOLERANCE);
  return {studied:true,ship:ship.loadout,sweep:'tracking',rows,modelMin:Math.min(...rates),modelMax:Math.max(...rates),reproducible:near.length>0,
    verdict:near.length?'tracking '+near.map(r=>r.tracking).join(', ')+' reproduces '+pct(logged.rate)+' (within 5 points)':
      'no tested tracking value ('+TRACKING.join(', ')+') reproduces '+pct(logged.rate)+': the model completes '+pct(Math.min(...rates))+' to '+pct(Math.max(...rates))+
      ' on '+rows.reduce((a,r)=>a+r.attempts,0)+' attempts. Tracking turns the nose; a lock fails when the target leaves the seeker cone or the trigger is released.'};
}

/** Diagnostic for a later task: the firing cone. Flies the scenarios over errorDeg x fireDeg. Not a fit. */
export function exploreFiring(plan,{errorDegs=[2,6],fireDegs=[4,12,30],runs=1,window=12,print=console.log}={}){
  const rows=[];
  for(const errorDeg of errorDegs)for(const fireDeg of fireDegs){
    const run=evaluate(plan.scenarios,{errorDeg,fireDeg},{runs,window});
    rows.push({errorDeg,fireDeg,byClass:run.byClass});
    print('  errorDeg '+errorDeg+' fireDeg '+fireDeg+': '+Object.entries(run.byClass).map(([cls,c])=>cls+' '+pct(c.rate)+' (n '+c.fired+')').join(', '));
  }
  return rows;
}

// ---- The joint fit on the fight() path (the default since 2026-12-12) ----
/** Evaluations the pattern search may spend (the coarse grid included); the sensitivity probes and tier check come on top. */
export const JOINT_BUDGET=22;
/** Coarse grid: errorDeg crossed with two trigger habits (fire only on target; hold the trigger while tracking). */
export const JOINT_COARSE=Object.freeze({errorDeg:[.8,1.6,3,5.5],triggers:[{holdDeg:0,holdSeconds:0},{holdDeg:30,holdSeconds:1.2}]});
const vectorText=vector=>Object.entries(vector).map(([name,value])=>name+' '+value).join(', ');
const quantile=(values,q)=>{const s=[...values].sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.floor(q*s.length))]:null;};
const round3=value=>value===null||value===undefined||!Number.isFinite(value)?null:Math.round(value*1000)/1000;

/** Health left at the end of ordinary (not topped-up) duels of the scenarios, against the logged health at the end of the same hulls' fights. */
function healthStudy(plan,fights,{kind,parameters,limit}){
  const hulls=new Set(plan.scenarios.map(s=>hullOf(s.ship))),logged=[],model=[],reactor=[];let won=0,duels=0;
  for(const fight of fights)if(hulls.has(hullOf(fight.ship))&&fight.healthStart>0&&Number.isFinite(fight.healthEnd))logged.push(Math.max(0,Math.min(1,fight.healthEnd/fight.healthStart)));
  plan.scenarios.forEach((scenario,index)=>{for(const enemy of scenario.enemies){
    try{
      const result=runDuel({ship:scenario.ship,enemy,kind,limit,path:'fight',calibration:{[kind]:parameters}},7000+index*101);
      duels++;if(result.won)won++;model.push(result.totalLeft);if(result.reactor)reactor.push(result.reactor);
    }catch{/* a failed duel is left out */}
  }});
  return {logged:{fights:logged.length,median:round3(quantile(logged,.5)),p10:round3(quantile(logged,.1))},
    model:{duels,won,median:round3(quantile(model,.5)),p10:round3(quantile(model,.1)),limitSeconds:limit},
    note:'model: ordinary 1v1 duels of the scenario fits against the reference fighters (a loss or timeout counts 0); logged: healthEnd/healthStart of the same hulls\' real fights'};
}

/** Lock completion on the fight path: the fitted vector and three behaviours that could lose a lock (heavier evasion, a slower hand, a wider aim). */
function lockStudyJoint(logged,{kind,parameters,limit,runs}){
  const ship=playerShips.find(s=>!s.special&&/seeker/.test((describeLoadout(s.loadout).weaponGroups.secondary??[]).map(w=>w.id).join()));
  if(!ship)return {studied:false,reason:'no stock ship carries a seeker secondary'};
  const variants=[['fitted',{}],['evades more (aimedSeconds .5, evadeSeconds 3, evadeReact .2)',{aimedSeconds:.5,evadeSeconds:3,evadeReact:.2}],
    ['slower hand (tracking .6)',{tracking:.6}],['wider aim (errorDeg x2)',{errorDeg:parameters.errorDeg*2}]];
  const rows=[];
  for(const [label,extra] of variants){
    let attempts=0,completions=0;
    for(let k=0;k<Math.max(3,runs*3);k++){
      try{const result=runDuel({ship:ship.loadout,enemy:'starfury',kind,limit,path:'fight',calibration:{[kind]:{...parameters,...extra}}},9000+k);attempts+=result.combat.locks.attempts;completions+=result.combat.locks.completions;}
      catch{/* left out */}
    }
    rows.push({variant:label,attempts,completions,rate:round3(attempts?completions/attempts:null)});
  }
  const near=rows.filter(r=>r.rate!==null&&Math.abs(r.rate-logged.rate)<=TOLERANCE);
  return {studied:true,ship:hullOf(ship.loadout),rows,reproducible:near.length>0,
    verdict:near.length?'reproduced by: '+near.map(r=>r.variant).join('; '):'no tested behaviour reproduces '+pct(logged.rate)+' (model '+rows.map(r=>pct(r.rate)).join(' / ')+
      '): the model holds the seeker trigger only while the target is in the acquisition cone and never lets go early, so a lock fails only when the cone is lost'};
}

/** Where each fitted parameter sits among the shipped tiers (lower is the better pilot for all four). */
function placeVector(vector){
  const out={};
  for(const name of Object.keys(vector))out[name]=placeAmongTiers(vector[name],Object.fromEntries(Object.entries(SKILLS).map(([tier,row])=>[tier,row[name]]))).text;
  return out;
}

/** The joint calibration: one vector over every aim class, flown on fight() exactly as mission measurements fly the model. */
function jointCalibrate({sources,pool,plan,matched,classes,fitClasses,lockLog,measured,detail,say,since,started,runs,window,limit,base,budget,coarse,locks,secondary,tiers,sensitivity=true,only=null}){
  if(!SKILLS[base])throw new Error('unknown base tier '+base);
  measured.method='joint fit of '+Object.keys(JOINT_PARAMETERS).join(', ')+' over every aim class, on the model\'s fight() path (as mission-combat-flight.mjs fly() flies it)';
  measured.path='fight';measured.baseTier=base;measured.topUp='targets refilled every tick; the pilot when under half health';
  const logged=Object.fromEntries(fitClasses.map(cls=>[cls,matched[cls]])),cache=new Map(),errors=[];let evaluations=0;
  const evalAt=vector=>{
    const key=JSON.stringify(vector);
    if(!cache.has(key)){const run=evaluate(plan.scenarios,vector,{runs,window,path:'fight',kind:base});errors.push(...run.errors);evaluations++;cache.set(key,run);}
    return cache.get(key);
  };
  const start=Object.fromEntries(Object.keys(JOINT_PARAMETERS).map(name=>[name,SKILLS[base][name]]));
  // A class enters the score only when the model fires it enough at the start vector; otherwise it is reported, not fitted.
  const probe=evalAt(start),fired=fitClasses.filter(cls=>(probe.byClass[cls]?.fired??0)>=jointNeed(cls));
  // --classes narrows the score to the named classes; the others are still flown and reported with their residual.
  const scored=only?fired.filter(cls=>only.includes(cls)):fired,left=fitClasses.filter(cls=>!fired.includes(cls));
  if(only)measured.onlyClasses=[...only];
  for(const cls of fired.filter(cls=>!scored.includes(cls)))say('  '+cls+': left out of the score by --classes (reported, not fitted)');
  for(const cls of left)say('  '+cls+': the model fired '+(probe.byClass[cls]?.fired??0)+' samples at the start vector (needs '+jointNeed(cls)+' per evaluation), so it is reported, not fitted');
  if(!scored.length){measured.fitted=false;measured.placement={text:'not placed: the model fires no aim class enough to fit'};say(measured.placement.text);return {measured,detail,fitted:false,plan};}
  say('joint search over '+scored.join(', ')+' (base tier '+base+', '+window+' s windows, '+plan.scenarios.reduce((a,s)=>a+s.enemies.length,0)*runs+' duels per point)');
  const search=searchJoint(evalAt,logged,{classes:scored,start,coarse,budget,log:(p,n)=>say('  #'+n+' '+vectorText(p.vector)+': '+scored.map(cls=>cls+' '+pct(p.byClass[cls]?.rate)).join(', ')+' score '+p.score.toFixed(4)+' ['+since()+']')});
  const best=search.best;
  const rows={};let fitted=true;
  for(const cls of fitClasses){
    const m=best.byClass[cls],target=logged[cls];
    const residual=m&&m.rate!==null?m.rate-target.rate:null,inScore=scored.includes(cls);
    const within=residual!==null&&Math.abs(residual)<=TOLERANCE,resolved=(m?.se??1)<TOLERANCE;
    if(inScore&&!(within&&resolved))fitted=false;
    rows[cls]={label:classLabels[cls],logged:round3(target.rate),loggedN:target.fired,model:round3(m?.rate),se:round3(m?.se),modelN:m?.fired??0,residual:round3(residual),within5:within,
      ...(inScore?{}:only&&!only.includes(cls)&&(m?.fired??0)>=jointNeed(cls)?{fitted:false,reason:'left out of the score by --classes'}:{fitted:false,reason:'the model fired '+(m?.fired??0)+' '+cls+' samples per evaluation (needs '+jointNeed(cls)+'): the model fires its kinetic secondary only inside the fire cone and within 90% of its range, about once a duel'})};
  }
  say('best '+vectorText(best.vector)+' after '+search.evaluations+' search points');
  for(const [cls,row] of Object.entries(rows))say('  '+cls.padEnd(9)+' logged '+pct(row.logged)+' (n '+row.loggedN+') model '+pct(row.model)+' +-'+pct(row.se)+' (n '+row.modelN+') residual '+(row.residual===null?'n/a':(row.residual*100).toFixed(1)+' pts')+(row.within5?' within 5':' OUTSIDE 5'));
  say('sensitivity at the best vector:');
  // At the search's last steps (their probes are cached), but never finer than half the default perturbation: too small a move is all noise.
  const perturb=Object.fromEntries(Object.entries(JOINT_PARAMETERS).map(([name,spec])=>[name,spec.factor?Math.max(search.steps[name]??spec.perturb,Math.sqrt(spec.perturb)):Math.max(search.steps[name]??spec.perturb,spec.perturb/2)]));
  const sens=sensitivity?sensitivityOf(evalAt,best.vector,scored,{perturb}):{};
  for(const [name,row] of Object.entries(sens))say('  '+name.padEnd(11)+' '+row.down+' -> '+row.up+': '+Object.entries(row.perClass).map(([cls,c])=>cls+' '+(c?((c.delta>=0?'+':'')+(c.delta*100).toFixed(1)+' (noise '+(c.noise*100).toFixed(1)+')'):'n/a')).join(', ')+(row.pinned?' PINNED':' weak'));
  Object.assign(measured,{fitted,vector:best.vector,classes:rows,scoredClasses:scored,
    quality:{maxResidual:round3(Math.max(...scored.map(cls=>Math.abs(rows[cls].residual??1)))),score:round3(best.score),allWithin5:scored.every(cls=>rows[cls].within5),
      rule:'fitted when every scored class is within 5 points and its model standard error (per duel) is under 5 points'},
    sensitivity:Object.fromEntries(Object.entries(sens).map(([name,row])=>[name,{down:row.down,up:row.up,pinned:row.pinned,
      delta:Object.fromEntries(Object.entries(row.perClass).map(([cls,c])=>[cls,c?round3(c.delta):null]))}])),
    reactor:{model:probe.reactor&&best.reactor?Object.fromEntries(Object.entries(best.reactor).map(([k,v])=>[k,round3(v)])):null,
      logged:(()=>{const hulls=new Set(plan.scenarios.map(s=>hullOf(s.ship))),rs=sources.fights.filter(f=>f.reactor&&hulls.has(hullOf(f.ship))).map(f=>f.reactor);
        return rs.length?{fights:rs.length,...Object.fromEntries(['engines','defenses','weapons'].map(k=>[k,round3(rs.reduce((a,r)=>a+(r[k]??0),0)/rs.length)]))}:null;})()},
    placement:{text:'parameters among the shipped tiers: '+Object.entries(placeVector(best.vector)).map(([name,text])=>name+' '+text).join('; '),perParameter:placeVector(best.vector)}});
  say(measured.placement.text);
  detail.searchPoints=search.points.map(p=>({vector:p.vector,score:p.score,rates:Object.fromEntries(Object.entries(p.byClass).map(([cls,c])=>[cls,{rate:c.rate,se:c.se,fired:c.fired}]))}));
  if(secondary){
    measured.health=healthStudy(plan,sources.fights,{kind:base,parameters:best.vector,limit:Math.max(limit,60)});
    say('health left: logged median '+measured.health.logged.median+' p10 '+measured.health.logged.p10+' ('+measured.health.logged.fights+' fights); model median '+measured.health.model.median+' p10 '+measured.health.model.p10+' ('+measured.health.model.won+'/'+measured.health.model.duels+' won)');
    say('reactor share: model '+JSON.stringify(measured.reactor.model)+' logged '+JSON.stringify(measured.reactor.logged));
    if(locks&&lockLog.attempts>=MIN_LOCKS){
      measured.locks={logged:lockLog,...lockStudyJoint(lockLog,{kind:base,parameters:best.vector,limit,runs})};
      say('locks: logged '+pct(lockLog.rate)+'; '+measured.locks.rows.map(r=>r.variant+' '+pct(r.rate)+' ('+r.completions+'/'+r.attempts+')').join('; '));
      say('locks: '+measured.locks.verdict);
    }else measured.locks={logged:lockLog,studied:false,reason:locks?'fewer than '+MIN_LOCKS+' logged lock attempts':'not run (--no-locks)'};
  }
  if(tiers)measured.tiers=checkTiers(plan,{runs,window,scored,print:say});
  if(errors.length)say('skipped '+errors.length+' failed duel(s): '+errors.slice(0,3).map(e=>e.hull+' vs '+e.enemy+': '+e.error).join('; '));
  measured.failedDuels=errors.length;measured.evaluations=evaluations;measured.date=new Date().toISOString().slice(0,10);
  measured.seconds=Math.round((Date.now()-started)/1000);
  say('joint fit '+(fitted?'FITTED':'NOT FITTED')+'; '+evaluations+' evaluations; runtime '+measured.seconds+' s');
  return {measured,detail,fitted,plan,usedHulls:[...new Set(plan.scenarios.flatMap(s=>s.enemies))]};
}

/** The shipped tiers as they stand (no calibration overlay), flown on the same scenarios: hit rate per class and tier. */
export function checkTiers(plan,{runs=1,window=12,scored=null,print=console.log}={}){
  const out={};
  for(const tier of Object.keys(SKILLS)){
    const run=evaluate(plan.scenarios,null,{runs,window,path:'fight',kind:tier});
    out[tier]=Object.fromEntries(Object.entries(run.byClass).filter(([cls])=>!scored||scored.includes(cls)).map(([cls,c])=>[cls,{rate:round3(c.rate),se:round3(c.se),n:c.fired}]));
    print('  tier '+tier.padEnd(8)+' '+Object.entries(out[tier]).map(([cls,c])=>cls+' '+pct(c.rate)+' +-'+pct(c.se)).join(', '));
  }
  return out;
}

/** The whole calibration. Returns {measured (safe to commit: basenames, base weapon + hull only), detail (scratch only), fitted}. */
export function calibrate(options={}){
  const {log=join(root,'logs','playtest'),runs=1,window=12,limit=30,max=4,includeTemporary=false,enemies=REFERENCE_ENEMIES,print=console.log,locks=true,grid=ERROR_GRID,
    path='fight',base='skilled',budget=JOINT_BUDGET,coarse=JOINT_COARSE,secondary=true,tiers:checkTiersToo=false,sensitivity=true,only=null,fixed={}}=options;// fixed: other parameters held at a value on the step path (tests)
  checkEnemies([...enemies]);
  const started=Date.now(),say=print,since=()=>((Date.now()-started)/1000).toFixed(0)+'s';
  const sources=readSources(log,{includeTemporary});
  say(describeSources(sources));
  const pool=poolWeapons(sources.fights),classes=fittableClasses(pool),lockLog=poolLocks(sources.fights);
  const measured={source:describeSources(sources),fights:sources.fights.length,files:sources.files.map(row=>({file:basename(row.file),fights:row.fights})),
    runs,window,referenceEnemies:[...enemies],classes:{},unknownWeaponIds:pool.unknown.length,
    excluded:{pointDefence:{fired:pool.excluded.pointDefence.fired},guided:{fired:pool.excluded.guided.fired,note:'missile hits depend on the seeker, not on aim'}}};
  const detail={unknownWeapons:pool.unknown,scenarios:[]};
  if(pool.unknown.length)say('unknown weapon ids (not guessed, not fitted): '+pool.unknown.length+' ids, '+pool.unknown.reduce((a,row)=>a+row.fired,0)+' samples (listed under detail in an --out file)');
  if(!classes.length){say('Uncalibrated: no aim class has enough logged samples (need '+AIM_CLASSES.map(cls=>cls+' '+minSample(cls)).join(', ')+').');measured.fitted=false;return {measured,detail,fitted:false};}
  const plan=buildScenarios(sources.fights,pool,{max,enemies}),matched=plan.matched;
  const usesReference=plan.scenarios.some(s=>s.enemySource==='reference'),hulls=[...new Set(plan.scenarios.flatMap(s=>s.enemies))];
  say('scenarios ('+plan.scenarios.length+'): '+plan.scenarios.map(s=>scenarioKey(s)+' ['+s.via+'; vs '+s.enemies.join('+')+' ('+s.enemySource+')]').join(' | '));
  if(usesReference)say('CAVEAT: the log lines carry no usable `enemies` for some scenarios, so they are flown against the reference fighters '+enemies.join(', ')+
    ' (the commonest hostile fighters in the story missions), not against what the owner fought. Targets are topped up for a fixed '+window+' s firing window; crew `tier` is not used (the duel cannot spawn tiers).');
  if(Object.keys(plan.dropped).length)say('dropped enemy hulls (not in the fleet catalogue): '+Object.entries(plan.dropped).map(([h,n])=>h+' x'+n).join(', '));
  for(const row of plan.skipped)say('  skipped '+(row.hull??row.base)+': '+row.reason);
  measured.scenarios=plan.scenarios.map(s=>({key:scenarioKey(s),via:s.via,enemies:s.enemies,enemySource:s.enemySource,weapons:Object.keys(s.targets).length}));
  measured.droppedEnemyHulls=plan.dropped;measured.tierUsed=false;
  detail.scenarios=plan.scenarios.map(s=>({ship:s.ship,targets:s.targets}));
  const fitClasses=classes.filter(cls=>matched[cls]&&matched[cls].fired>=minSample(cls));
  if(path==='fight')return jointCalibrate({sources,pool,plan,matched,classes,fitClasses,lockLog,measured,detail,say,since,started,runs,window,limit,base,budget,coarse,locks,secondary,tiers:checkTiersToo,sensitivity,only});
  measured.method='per-class errorDeg on the step() path (--path step)';
  const logged=Object.fromEntries(fitClasses.map(cls=>[cls,matched[cls]])),points=[],cache=new Map(),errors=[];
  const at=errorDeg=>{
    const key=String(errorDeg);
    if(!cache.has(key)){
      const run=evaluate(plan.scenarios,{...fixed,errorDeg},{runs,window});errors.push(...run.errors);
      cache.set(key,{errorDeg,...run});points.push(cache.get(key));
      say('  errorDeg '+errorDeg+': '+Object.entries(run.byClass).map(([cls,c])=>cls+' '+pct(c.rate)+' (n '+c.fired+')').join(', ')+'  ['+run.duels+' duels, '+since()+']');
    }
    return cache.get(key);
  };
  for(const e of grid)at(e);
  const first=pickFit(points,logged);
  for(const [cls,row] of Object.entries(first.classes)){
    if(row.errorDeg===undefined||!row.fitted&&!(row.range.min<=logged[cls].rate&&logged[cls].rate<=row.range.max))continue;// no crossing, nothing to refine
    const sorted=[...cache.values()].map(p=>p.errorDeg).sort((a,b)=>a-b),i=sorted.indexOf(row.errorDeg);
    for(const neighbour of [sorted[i-1],sorted[i+1]])if(neighbour!==undefined)at(Math.round(Math.sqrt(neighbour*row.errorDeg)*100)/100);
  }
  const fit=pickFit(points,logged);
  if(errors.length)say('skipped '+errors.length+' failed duel(s): '+errors.slice(0,3).map(e=>e.hull+' vs '+e.enemy+': '+e.error).join('; '));
  measured.failedDuels=errors.length;
  for(const cls of classes){
    const row=fit.classes[cls],all=pool.classes[cls];
    measured.classes[cls]={label:classLabels[cls],loggedAll:{rate:all.rate,n:all.fired,unit:all.unit},loggedMatched:matched[cls]?{rate:matched[cls].rate,n:matched[cls].fired}:null,
      ...(row??{fitted:false,reason:matched[cls]?'matched logged sample '+matched[cls].fired+' is under the minimum '+minSample(cls):'no scenario carries a '+cls+' weapon'})};
    if(plan.uncovered.includes(cls))measured.classes[cls].reason='no resolvable ship carries a '+cls+' weapon';
  }
  for(const cls of AIM_CLASSES)if(pool.classes[cls]&&!classes.includes(cls))measured.classes[cls]={label:classLabels[cls],loggedAll:{rate:pool.classes[cls].rate,n:pool.classes[cls].fired},fitted:false,reason:'only '+pool.classes[cls].fired+' logged samples (need '+minSample(cls)+')'};
  measured.joint=fit.joint;measured.disagreement=fit.disagreement;measured.fittedClasses=fit.fittedClasses;
  const tiers=Object.fromEntries(Object.entries(SKILLS).map(([name,row])=>[name,row.errorDeg]));
  if(fit.joint){
    measured.errorDeg=fit.joint.errorDeg;
    const notFitted=Object.keys(measured.classes).filter(cls=>!fit.fittedClasses.includes(cls));
    const place=placeAmongTiers(fit.joint.errorDeg,tiers);
    measured.placement={...place,text:place.text+'. Rests on '+fit.fittedClasses.join(', ')+' ('+fit.fittedClasses.length+' class'+(fit.fittedClasses.length>1?'es':'')+'); not fitted: '+(notFitted.join(', ')||'none')};
    say('joint errorDeg '+fit.joint.errorDeg+' deg: '+measured.placement.text);
    const delayRuns=DELAYS.map(delayMs=>({delayMs,...evaluate(plan.scenarios,{errorDeg:fit.joint.errorDeg,delayMs},{runs,window})}));
    const spread={};let identifiable=false;
    for(const cls of fit.fittedClasses){
      const rows=delayRuns.map(row=>row.byClass[cls]).filter(c=>c&&c.rate!==null);
      if(rows.length<2)continue;
      const rates=rows.map(c=>c.rate),se=Math.max(...rows.map(c=>c.se??0));
      spread[cls]={min:Math.min(...rates),max:Math.max(...rates),standardError:se};
      if(Math.max(...rates)-Math.min(...rates)>Math.max(.03,3*se))identifiable=true;
    }
    measured.delay={tested:DELAYS,identifiable,spread,verdict:identifiable?'hit rate moves with delayMs beyond noise in at least one class but is confounded with errorDeg, so delayMs is left at the tier value':
      'hit rate does not move with delayMs beyond sampling noise (3 x standard error, at least 3 points), so delayMs is not identifiable from hit rates; left at the tier value'};
    say('delayMs: '+measured.delay.verdict);
  }else{
    measured.placement={from:null,to:null,fraction:null,text:'not placed: no class could be fitted with errorDeg alone'};
    say(measured.placement.text);
  }
  for(const cls of classes){
    const r=measured.classes[cls];
    say('  '+cls.padEnd(9)+' logged matched '+pct(r.loggedMatched?.rate)+' (n '+(r.loggedMatched?.n??0)+'; all '+pct(r.loggedAll.rate)+', n '+r.loggedAll.n+') model '+pct(r.modelRate)+' +-'+pct(r.se)+' (n '+(r.modelFired??0)+') at '+(r.errorDeg??'n/a')+' deg, residual '+(r.residual===undefined?'n/a':(r.residual*100).toFixed(1)+' pts')+(r.fitted?' FITTED':' NOT FITTED: '+r.reason));
  }
  if(fit.disagreement)say('classes disagree: fitted errorDeg ranges '+fit.disagreement.min+' to '+fit.disagreement.max+' deg (ratio '+fit.disagreement.ratio.toFixed(1)+'); the joint value is a compromise, not an average that explains each class');
  // identifiability: how far the fitted classes' model rates move across the grid, against their noise
  measured.identifiable=Object.fromEntries(classes.filter(cls=>fit.classes[cls]?.range).map(cls=>[cls,{span:fit.classes[cls].range.max-fit.classes[cls].range.min,fitted:fit.classes[cls].fitted}]));
  if(locks&&lockLog.attempts>=MIN_LOCKS){
    say('lock study (logged '+pct(lockLog.rate)+', '+lockLog.completions+'/'+lockLog.attempts+')');
    measured.locks={logged:lockLog,...lockStudy(lockLog,{runs,limit,errorDeg:fit.joint?.errorDeg,log:say})};
    say('locks: '+(measured.locks.verdict??measured.locks.reason));
  }else measured.locks={logged:lockLog,studied:false,reason:'fewer than '+MIN_LOCKS+' logged lock attempts'};
  measured.fitted=!!fit.joint;
  measured.seconds=Math.round((Date.now()-started)/1000);
  say('runtime '+measured.seconds+' s');
  return {measured,detail,fitted:!!fit.joint,plan,usedHulls:hulls};
}

function main(){
  let args;
  try{args=parseArgs(process.argv.slice(2));}catch(error){console.error('calibrate: '+error.message);process.exit(2);}
  const logs=args.log.length?args.log.map(p=>resolve(p)):join(root,'logs','playtest'),flags=args.flags;
  const base={log:logs,runs:args.runs,window:args.window,limit:args.limit,max:args.maxScenarios,includeTemporary:!!flags['include-temporary'],...(args.enemies?{enemies:args.enemies}:{}),locks:!flags['no-locks'],
    path:args.path,base:args.base,budget:args.budget,...(args.classes?{only:args.classes}:{})};
  if(flags['check-tiers']){
    // The shipped tiers only (no fit): hit rate per class and tier on the log's scenarios, fight path. Prints; writes only to --out.
    const sources=readSources(logs,{includeTemporary:base.includeTemporary});
    const plan=buildScenarios(sources.fights,poolWeapons(sources.fights),{max:base.max,enemies:base.enemies??REFERENCE_ENEMIES});
    console.log('logged matched: '+Object.entries(plan.matched).map(([cls,c])=>cls+' '+pct(c.rate)+' (n '+c.fired+')').join(', '));
    const rows=checkTiers(plan,{runs:args.runs,window:args.window});
    if(args.out)writeFileSync(resolve(args.out),JSON.stringify({tiers:rows,logged:plan.matched},null,2)+'\n');
    return;
  }
  if(flags['explore-firing']){
    const sources=readSources(logs,{includeTemporary:base.includeTemporary});
    const plan=buildScenarios(sources.fights,poolWeapons(sources.fights),{max:base.max,enemies:base.enemies??REFERENCE_ENEMIES});
    const rows=exploreFiring(plan,{runs:args.runs,window:args.window});
    if(args.out)writeFileSync(resolve(args.out),JSON.stringify({firing:rows},null,2)+'\n');
    return;
  }
  const result=calibrate(base);
  const wantsAssign=!!args.assign;
  if(wantsAssign&&(result.measured.fittedClasses?.length??0)<2&&!flags['force-single']){
    console.log('--assign '+args.assign+' refused: '+(result.measured.fittedClasses?.length??0)+' fitted class(es); needs 2 (or --force-single)');
  }
  const assign=wantsAssign&&((result.measured.fittedClasses?.length??0)>=2||flags['force-single'])?args.assign:null;
  const targets=[];
  if(args.out)targets.push({file:resolve(args.out),scratch:true});
  if(flags['write-shipped'])targets.push({file:calibrationFile,scratch:false});
  if(!targets.length){console.log('nothing written (no --out, no --write-shipped)');return;}
  for(const {file,scratch} of targets){
    // The shipped file always gets the `measured` block (a fit that fails is a result too); tier parameters only from a fit and --assign.
    if(!result.fitted&&!scratch&&!result.measured.vector){console.log('nothing measured; shipped pilot-calibration.json left as it was');continue;}
    const existing=existsSync(file)?loadCalibration(file):loadCalibration(calibrationFile);
    const doc=writeCalibrationFile(file,{measured:{...result.measured,delayMs:null},assign:result.fitted?assign:null,source:result.measured.source,notes:[result.measured.placement?.text??''],...(scratch?{detail:result.detail}:{})},existing);
    console.log('written '+(scratch?'scratch file '+basename(file):'shipped pilot-calibration.json')+(assign&&result.fitted?' (parameters.'+assign+' set)':' (measured only; tiers untouched)')+'; calibrated='+doc.calibrated);
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main();
