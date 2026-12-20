// The calibrated player-model parameters (tools/balance/pilot-calibration.json, written by tools/balance/calibrate.mjs from the owner's playtest log).
// With no log the file ships as uncalibrated defaults ({calibrated:false}); the model then uses the SKILLS table of packages/sim/pilot-model.mjs.
// The file has two parts: `parameters` (novice/average/skilled overrides, read by the model; only written by calibrate.mjs --assign <tier>) and
// `measured` (what one log measured: fitted parameters, per-class fit quality, tier placement; the model ignores it).
//
// This module also holds the pure half of the calibrator (no duels): log sources, pooling by weapon class, tier placement and file merging.
import {readFileSync,existsSync,statSync,readdirSync,writeFileSync} from 'node:fs';
import {join,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readCombatLines} from './combat-log.mjs';
import {classifyWeapon,AIM_CLASSES} from './weapon-class.mjs';

export const calibrationFile=join(dirname(fileURLToPath(import.meta.url)),'..','pilot-calibration.json');
export function loadCalibration(file=calibrationFile){
  if(!existsSync(file))return {calibrated:false,parameters:{}};
  try{return JSON.parse(readFileSync(file,'utf8'));}catch{return {calibrated:false,parameters:{}};}
}

/** Minimum logged samples before a class is fitted: shots for projectile classes, ticks (one per sim tick held) for beams. */
export const MIN_SHOTS=60,MIN_TICKS=400,MIN_LOCKS=8;// matched logged samples (the weapons actually flown) must reach these, not just the class total
export const minSample=cls=>cls==='beam'||cls==='heavyBeam'?MIN_TICKS:MIN_SHOTS;
const TEMPORARY_LOG='temporary.jsonl';

/**
 * Log sources. `target` is a file or a folder (or a list of them). Disposable test hosts write temporary.jsonl, so by default that file and any
 * line with save:'temporary' are skipped (`includeTemporary` keeps them). Returns {files:[{file,fights,skippedLines}], fights, skippedFiles, bad}.
 */
export function readSources(target,{includeTemporary=false}={}){
  const targets=Array.isArray(target)?target:[target],files=[],skippedFiles=[];
  for(const entry of targets){
    if(!existsSync(entry))continue;
    const list=statSync(entry).isDirectory()?readdirSync(entry).filter(name=>name.endsWith('.jsonl')).sort().map(name=>join(entry,name)):[entry];
    for(const file of list){
      if(!includeTemporary&&basename(file)===TEMPORARY_LOG){skippedFiles.push(file);continue;}
      files.push(file);
    }
  }
  const fights=[],used=[];let bad=0;
  for(const file of files){
    const read=readCombatLines([file]),keep=includeTemporary?read.fights:read.fights.filter(fight=>fight.save!=='temporary');
    bad+=read.bad;fights.push(...keep);used.push({file,fights:keep.length,skippedLines:read.fights.length-keep.length});
  }
  return {files:used,fights,skippedFiles,bad};
}
export function describeSources(sources){
  const parts=sources.files.map(row=>basename(row.file)+' ('+row.fights+')');
  return 'used '+sources.fights.length+' fights from '+(parts.length?parts.join(', '):'no log files')+
    (sources.skippedFiles.length?'; skipped '+sources.skippedFiles.map(file=>basename(file)).join(', ')+' (disposable test hosts)':'')+
    (sources.files.some(row=>row.skippedLines)?'; skipped '+sources.files.reduce((a,row)=>a+row.skippedLines,0)+' lines with save:temporary':'');
}

/**
 * Pools fights per weapon id, per base weapon and per class. Returns {weapons:{id:{fired,hit,unit,fights,info}}, bases:{base:{fired,hit,cls,ids}},
 * classes:{cls:{fired,hit,rate,unit,weapons,bases}}, unknown:[{id,reason,fired}], excluded:{pointDefence:{fired,hit},guided:{fired,hit}}}.
 */
export function poolWeapons(fights){
  const weapons={},bases={},classes={},unknownById={};
  for(const fight of fights)for(const [id,row] of Object.entries(fight.weapons??{})){
    const w=weapons[id]??(weapons[id]={fired:0,hit:0,unit:row.unit,fights:0});
    w.fired+=row.fired??0;w.hit+=Math.min(row.hit??0,row.fired??0);w.fights++;
  }
  for(const [id,w] of Object.entries(weapons)){
    const info=classifyWeapon(id);w.info=info;
    if(!info.known){unknownById[id]={id,reason:info.reason,fired:w.fired};continue;}
    const b=bases[info.base]??(bases[info.base]={fired:0,hit:0,cls:info.cls,unit:w.unit,ids:0});b.fired+=w.fired;b.hit+=w.hit;b.ids++;
    const c=classes[info.cls]??(classes[info.cls]={fired:0,hit:0,unit:w.unit,weapons:0,bases:new Set()});c.fired+=w.fired;c.hit+=w.hit;c.weapons++;c.bases.add(info.base);
  }
  for(const row of [...Object.values(bases),...Object.values(classes)])row.rate=row.fired?row.hit/row.fired:null;
  for(const c of Object.values(classes))c.bases=[...c.bases];
  return {weapons,bases,classes,unknown:Object.values(unknownById),
    excluded:{pointDefence:classes.pointDefence??{fired:0,hit:0},guided:classes.guided??{fired:0,hit:0}}};
}
export const fittableClasses=pool=>AIM_CLASSES.filter(cls=>pool.classes[cls]&&pool.classes[cls].fired>=minSample(cls));

/** Lock success pooled over the fights: {attempts, completions, rate}. */
export function poolLocks(fights){
  let attempts=0,completions=0;
  for(const fight of fights){attempts+=fight.locks?.attempts??0;completions+=fight.locks?.completions??0;}
  return {attempts,completions,rate:attempts?completions/attempts:null};
}

/**
 * Where an aim error sits relative to the shipped tiers (a lower error is a better pilot). `tiers` is {name:errorDeg}. Returns
 * {text, from, to, fraction}: fraction is how far from the weaker tier (`from`) toward the stronger tier (`to`).
 */
export function placeAmongTiers(errorDeg,tiers){
  const order=Object.entries(tiers).sort((a,b)=>b[1]-a[1]);// weakest (largest error) first
  if(errorDeg>=order[0][1])return {from:null,to:order[0][0],fraction:null,text:'at or worse than '+order[0][0]+' ('+errorDeg.toFixed(2)+' deg vs '+order[0][1]+')'};
  const last=order.at(-1);
  if(errorDeg<=last[1])return {from:null,to:last[0],fraction:null,text:'at or better than '+last[0]+' ('+errorDeg.toFixed(2)+' deg vs '+last[1]+')'};
  for(let i=0;i<order.length-1;i++){
    const [weak,weakDeg]=order[i],[strong,strongDeg]=order[i+1];
    if(errorDeg<weakDeg&&errorDeg>=strongDeg){
      const fraction=(weakDeg-errorDeg)/(weakDeg-strongDeg);
      return {from:weak,to:strong,fraction,text:'between '+weak+' and '+strong+', '+Math.round(fraction*100)+'% of the way from '+weak+' toward '+strong+
        ' ('+errorDeg.toFixed(2)+' deg; '+weak+' '+weakDeg+', '+strong+' '+strongDeg+')'};
    }
  }
  return {from:null,to:null,fraction:null,text:errorDeg.toFixed(2)+' deg'};
}

/**
 * Writes the result to `file` (default: the shipped pilot-calibration.json). The existing file is kept: `measured` is replaced and `parameters`
 * only gain the `assign` tier's values (errorDeg, and delayMs when it was identified). Returns the written object.
 */
export function writeCalibrationFile(file,{measured,assign=null,source=null,notes=[],detail=null},existing=loadCalibration(file)){
  const next={...existing,source:source??existing.source??null,notes,measured};
  if(detail)next.detail=detail;else delete next.detail;
  next.parameters={...(existing.parameters??{})};
  if(assign){
    next.parameters[assign]={...(next.parameters[assign]??{}),...(measured.vector??{errorDeg:measured.errorDeg}),...(measured.delayMs!=null?{delayMs:measured.delayMs}:{})};
    next.calibrated=true;
  }else next.calibrated=existing.calibrated??false;
  writeFileSync(file,JSON.stringify(next,null,2)+'\n');
  return next;
}

// ---- The joint fit (2026-12-12): one parameter vector for every aim class at once, flown on the model's fight() path. Pure: the caller passes
// evalAt(vector) -> {byClass:{cls:{fired,hit,rate,se}}}, which flies the duels with common random numbers (the same seeds at every vector).

/** The fitted parameters (in search order: the aim first), their bounds and search steps. errorDeg and fireDeg move by a factor, holdDeg and holdSeconds by a step. */
export const JOINT_PARAMETERS=Object.freeze({
  errorDeg:{min:.3,max:12,factor:1.5,perturb:1.25},
  fireDeg:{min:1,max:16,factor:1.6,perturb:1.5},
  holdDeg:{min:0,max:40,step:8,perturb:5},
  holdSeconds:{min:0,max:2,step:.4,perturb:.3}
});
/** Minimum model samples per evaluation before a class enters the score (beam ticks come 30 a second, so beams need more). */
export const jointNeed=cls=>cls==='beam'||cls==='heavyBeam'?150:40;
const roundTo=(value,digits)=>Math.round(value*10**digits)/10**digits;
/** One vector, rounded and clamped to the bounds (the cache key of an evaluation). */
export function clampVector(vector){
  const out={};
  for(const [name,spec] of Object.entries(JOINT_PARAMETERS))if(vector[name]!==undefined)out[name]=roundTo(Math.min(spec.max,Math.max(spec.min,vector[name])),2);
  return out;
}
const keyOf=vector=>JSON.stringify(clampVector(vector));

/**
 * Joint score of one evaluated point (lower is better): the sum of squared per-class residuals plus the largest one squared, in points, over
 * `classes` (each class weighs the same: the acceptance asks every class to be within 5 points). A class the model fired too little for costs 1.
 * Returns {score, residuals:{cls:residual|null}, max}.
 */
export function jointScore(byClass,logged,classes,need=jointNeed){
  const residuals={};let sum=0,max=0;
  for(const cls of classes){
    const m=byClass[cls];
    if(!m||(m.fired??0)<need(cls)||m.rate===null){residuals[cls]=null;sum+=1;max=Math.max(max,1);continue;}
    const r=m.rate-logged[cls].rate;residuals[cls]=r;sum+=r*r;max=Math.max(max,Math.abs(r));
  }
  return {score:sum+max*max,residuals,max};
}

/**
 * Deterministic coarse-to-fine search. Coarse: every errorDeg of `coarse.errorDeg` crossed with every trigger set of `coarse.triggers`
 * (holdDeg/holdSeconds), the other parameters at `start`. Fine: a pattern search from the best coarse point, one parameter at a time (down,
 * then up; a move is kept only when it lowers the score), steps halved after a pass without a move, until `budget` evaluations or `rounds` halvings.
 * Returns {best:{vector,byClass,score,residuals,max}, points:[...] in evaluation order, evaluations, steps}: `steps` are those of the last full
 * pass that found no better neighbour (its probes are in the cache, so a sensitivity check at those steps costs nothing more).
 */
export function searchJoint(evalAt,logged,{classes=Object.keys(logged),start,coarse,budget=30,rounds=2,need=jointNeed,parameters=Object.keys(JOINT_PARAMETERS),log=()=>{}}={}){
  const cache=new Map(),points=[];
  const at=vector=>{
    const v=clampVector(vector),key=keyOf(v);
    if(!cache.has(key)){
      if(points.length>=budget)return null;
      const run=evalAt(v),scored=jointScore(run.byClass,logged,classes,need),point={vector:v,...run,...scored};
      cache.set(key,point);points.push(point);log(point,points.length);
    }
    return cache.get(key);
  };
  const better=(a,b)=>!b||a&&a.score<b.score-1e-9;
  let best=null;
  for(const errorDeg of coarse.errorDeg)for(const trigger of coarse.triggers){const p=at({...start,...trigger,errorDeg});if(better(p,best))best=p;}
  const steps=Object.fromEntries(parameters.map(name=>[name,JOINT_PARAMETERS[name].factor??JOINT_PARAMETERS[name].step]));
  let lastSteps={...steps};
  // A parameter whose two probes leave every class exactly where the centre is (the trigger hold saturates once the capacitor, not the
  // trigger, limits fire) is flat here: it is not probed again, so the budget goes to the parameters that move the rates.
  const flat=new Set(),same=(p,q)=>classes.every(cls=>(p.byClass[cls]?.rate??null)===(q.byClass[cls]?.rate??null));
  for(let round=0;round<=rounds&&points.length<budget;){
    let moved=false,complete=true;
    for(const name of parameters){
      if(flat.has(name))continue;
      let unchanged=0;
      const spec=JOINT_PARAMETERS[name],value=best.vector[name],s=steps[name];
      const candidates=spec.factor?[value/s,value*s]:[value-s,value+s];
      for(const next of candidates){
        const p=at({...best.vector,[name]:next});
        if(!p){complete=false;continue;}
        if(same(p,best))unchanged++;
        if(better(p,best)){best=p;moved=true;break;}
      }
      if(unchanged===2)flat.add(name);
    }
    if(!moved&&complete)lastSteps={...steps};
    if(!moved){round++;for(const name of parameters)steps[name]=JOINT_PARAMETERS[name].factor?Math.sqrt(steps[name]):steps[name]/2;}
  }
  return {best,points,evaluations:points.length,steps:lastSteps};
}

/**
 * Sensitivity at the fitted vector: each parameter is moved down and up by `perturb[name]` (default its JOINT_PARAMETERS perturb; a factor or a
 * step) with the others fixed. A parameter is
 * "pinned" when some class moves by more than max(2 points, 2 x the combined standard error of the two points); otherwise "weak" (the data do not
 * tell its value apart from its neighbours). Returns {name:{down,up,perClass:{cls:{delta,noise}},pinned}}.
 */
export function sensitivityOf(evalAt,vector,classes,{parameters=Object.keys(JOINT_PARAMETERS),perturb={}}={}){
  const out={};
  for(const name of parameters){
    const spec=JOINT_PARAMETERS[name],value=vector[name],by=perturb[name]??spec.perturb;
    const lowV=clampVector({...vector,[name]:spec.factor?value/by:value-by}),highV=clampVector({...vector,[name]:spec.factor?value*by:value+by});
    const low=evalAt(lowV),high=evalAt(highV),perClass={};let pinned=false;
    for(const cls of classes){
      const a=low.byClass[cls],b=high.byClass[cls];
      if(!a||!b||a.rate===null||b.rate===null){perClass[cls]=null;continue;}
      // Noise of a difference flown on the same duels (common random numbers): the paired per-duel standard error when both points carry
      // their duel rows, else the two standard errors combined (conservative).
      const paired=a.rows&&b.rows?pairedSE(a.rows,b.rows):null;
      const delta=b.rate-a.rate,noise=Math.max(.02,2*(paired??Math.hypot(a.se??0,b.se??0)));
      perClass[cls]={delta,noise};if(Math.abs(delta)>noise)pinned=true;
    }
    out[name]={down:lowV[name],up:highV[name],perClass,pinned};
  }
  return out;
}

/** Per-duel (cluster) standard error of a pooled rate: ticks and shots inside one duel are correlated, duels are not. rows: [{fired,hit}]. */
export function clusterSE(rows){
  const fired=rows.reduce((a,r)=>a+r.fired,0);
  if(!fired||rows.length<2)return null;
  const rate=rows.reduce((a,r)=>a+r.hit,0)/fired,k=rows.length;
  const sum=rows.reduce((a,r)=>a+(r.hit-rate*r.fired)**2,0);
  return Math.sqrt(k/(k-1)*sum)/fired;
}

/** Standard error of the difference of two pooled rates flown on the same duels (rows [{i,fired,hit}], matched by duel index i). */
export function pairedSE(rowsA,rowsB){
  const byI=new Map(rowsA.map(row=>[row.i,row])),pairs=rowsB.filter(row=>byI.has(row.i)).map(row=>[byI.get(row.i),row]);
  const FA=pairs.reduce((a,[x])=>a+x.fired,0),FB=pairs.reduce((a,[,y])=>a+y.fired,0);
  if(pairs.length<2||!FA||!FB)return null;
  const rA=pairs.reduce((a,[x])=>a+x.hit,0)/FA,rB=pairs.reduce((a,[,y])=>a+y.hit,0)/FB,k=pairs.length;
  const sum=pairs.reduce((a,[x,y])=>a+((y.hit-rB*y.fired)/FB-(x.hit-rA*x.fired)/FA)**2,0);
  return Math.sqrt(k/(k-1)*sum);
}
