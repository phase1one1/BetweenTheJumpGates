// Reads the {kind:'combat'} lines of the owner's playtest log (logs/playtest/<save>.jsonl, written by apps/server/playtest-log.mjs from
// packages/sim/combat-telemetry.mjs) and pools them. Used by tools/reports/playtest-summary.mjs and tools/balance/calibrate.mjs.
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';

export function logFiles(dir){
  return existsSync(dir)?readdirSync(dir).filter(name=>name.endsWith('.jsonl')).map(name=>join(dir,name)):[];
}
/** Every combat line of the files; unreadable lines are counted, not thrown. Returns {fights, bad}. */
export function readCombatLines(files){
  const fights=[];let bad=0;
  for(const file of files)for(const text of readFileSync(file,'utf8').split('\n')){
    if(!text.trim())continue;
    let line;try{line=JSON.parse(text);}catch{bad++;continue;}
    if(line.kind==='combat')fights.push(line);
  }
  return {fights,bad};
}
const ratio=(a,b)=>b>0?a/b:null;
/** Pools fights: per-weapon shots/hits/damage, lock success, missile outcomes, deaths and what killed, mean length and reactor share. */
export function aggregateCombat(fights){
  const weapons={},taken={},causes={},reactor={engines:0,defenses:0,weapons:0},ships={};
  const locks={attempts:0,completions:0,seconds:0},missiles={fired:0,hit:0,expired:0,lost:0};
  let seconds=0,deaths=0,kills=0,reactorFights=0;
  // Additive (2026-12-12): fields of newer lines only; a line without them contributes nothing, and none of the keys above change.
  const byMission={},move={fights:0,speed:0,minRange:0,rangeFights:0,overdrive:0,drift:0,strafe:0,powerChanges:0},path={fights:0,healthMin:0,shieldDown:0};
  const num=value=>Number.isFinite(value)?value:0;
  for(const fight of fights){
    seconds+=fight.seconds??0;kills+=fight.kills??0;
    if(fight.died){deaths++;causes[fight.cause??'unknown']=(causes[fight.cause??'unknown']??0)+1;}
    for(const [id,row] of Object.entries(fight.weapons??{})){
      const w=weapons[id]??(weapons[id]={fired:0,hit:0,damage:0,unit:row.unit,fights:0});
      w.fired+=row.fired;w.hit+=Math.min(row.hit,row.fired);w.damage+=row.damage;w.fights++;
    }
    locks.attempts+=fight.locks?.attempts??0;locks.completions+=fight.locks?.completions??0;locks.seconds+=fight.locks?.seconds??0;
    for(const key of Object.keys(missiles))missiles[key]+=fight.missiles?.[key]??0;
    for(const [id,amount] of Object.entries(fight.taken?.byWeapon??{}))taken[id]=(taken[id]??0)+amount;
    if(fight.reactor){for(const key of Object.keys(reactor))reactor[key]+=fight.reactor[key]??0;reactorFights++;}
    if(fight.mission?.id){const key=fight.mission.id+'/'+(fight.mission.node??'?'),row=byMission[key]??(byMission[key]={fights:0,deaths:0,visits:0,revisits:0,retries:0});row.fights++;if(fight.died)row.deaths++;row.visits+=num(fight.nodeVisits)||1;if(fight.nodeVisits>1)row.revisits++;if(fight.attempt>1)row.retries++;}
    if(fight.movement){const m=fight.movement;move.fights++;move.speed+=num(m.meanSpeed);move.overdrive+=num(m.overdriveSeconds);move.drift+=num(m.driftSeconds);move.strafe+=num(m.strafeSeconds);move.powerChanges+=num(m.powerChanges);if(Number.isFinite(m.minRange)){move.minRange+=m.minRange;move.rangeFights++;}}
    if(Number.isFinite(fight.healthMin)){path.fights++;path.healthMin+=fight.healthMin;path.shieldDown+=num(fight.shieldDownSeconds);}
    const ship=ships[fight.ship??'?']??(ships[fight.ship??'?']={fights:0,deaths:0});ship.fights++;if(fight.died)ship.deaths++;
  }
  for(const w of Object.values(weapons))w.hitRate=ratio(w.hit,w.fired);
  return {fights:fights.length,seconds,meanSeconds:ratio(seconds,fights.length),kills,deaths,causes,weapons,taken,ships,
    locks:{...locks,rate:ratio(locks.completions,locks.attempts)},
    missiles:{...missiles,hitRate:ratio(missiles.hit,missiles.fired)},
    byMission,
    movement:move.fights?{fights:move.fights,meanSpeed:move.speed/move.fights,meanMinRange:ratio(move.minRange,move.rangeFights),overdriveSeconds:move.overdrive,driftSeconds:move.drift,strafeSeconds:move.strafe,powerChanges:move.powerChanges}:null,
    healthPath:path.fights?{fights:path.fights,meanHealthMin:path.healthMin/path.fights,shieldDownSeconds:path.shieldDown}:null,
    reactor:reactorFights?Object.fromEntries(Object.entries(reactor).map(([key,value])=>[key,value/reactorFights])):null};
}
