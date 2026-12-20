// Damage-per-second decomposition of fights (2026-12-12), the same for the owner's playtest log and for the player model's duels, so the two can
// be compared term by term: how long a fight lasts, how many kills, and per weapon class how often the trigger fires (shots, or beam ticks, per
// fight second), how often it hits, how much a hit does, and the damage per second that results. Used by tools/balance/lethality.mjs.
// Input is {kind:'combat'} lines (packages/sim/combat-telemetry.mjs) or lines of the same shape built from a duel's probe summary.
// What the v7 log does not record is reported as such, never estimated: the enemy hull and tier (the `enemies` field), range and time in weapon
// range (`movement`), and whether a "hit" struck a ship or a planet or station (the telemetry counts every impact of a weapon).
import {classifyWeapon} from './weapon-class.mjs';

const median=values=>{if(!values.length)return null;const sorted=[...values].sort((a,b)=>a-b),mid=sorted.length>>1;return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;};
const ratio=(a,b)=>b>0?a/b:null;
const finite=value=>Number.isFinite(value)?value:0;

/** Fields the decomposition would use that none of the lines carry (an empty list when every line has them). */
export function missingFields(lines){
  const missing=[];
  if(!lines.some(line=>Array.isArray(line.enemies)))missing.push('enemies (enemy hull and tier): time-to-kill cannot be split by enemy');
  if(!lines.some(line=>line.movement))missing.push('movement (range, time in weapon range, speed)');
  missing.push('ship hits vs structure hits (the telemetry counts a planet or station impact as a hit)');
  return missing;
}

/**
 * decompose(lines) -> {fights, medianSeconds, meanSeconds, kills, killsPerFight, killFights, deaths, dealtPerSecond, oneKillMedianSeconds,
 *   oneKillN, classes:{cls:{fights, firedPerSecond, hitRate, damagePerHit, dps, fired, hit, damage}}, locks:{attempts,completions,rate},
 *   reactorWeapons, meanRange}. Per-class rates are over the seconds of the fights that used the class.
 */
export function decompose(lines){
  const classes={};let seconds=0,kills=0,deaths=0,dealt=0,reactor=0,reactorN=0,rangeSum=0,rangeWeight=0;
  const locks={attempts:0,completions:0};
  for(const line of lines){
    const s=finite(line.seconds);seconds+=s;kills+=finite(line.kills);if(line.died)deaths++;
    for(const [id,w] of Object.entries(line.weapons??{})){
      const cls=classifyWeapon(id).cls??'unknown',row=classes[cls]??(classes[cls]={fights:0,seconds:0,fired:0,hit:0,damage:0});
      row.fights++;row.seconds+=s;row.fired+=finite(w.fired);row.hit+=Math.min(finite(w.hit),finite(w.fired));row.damage+=finite(w.damage);dealt+=finite(w.damage);
    }
    locks.attempts+=finite(line.locks?.attempts);locks.completions+=finite(line.locks?.completions);
    if(line.reactor&&Number.isFinite(line.reactor.weapons)){reactor+=line.reactor.weapons;reactorN++;}
    const range=line.movement?.meanRange;if(Number.isFinite(range)&&s>0){rangeSum+=range*s;rangeWeight+=s;}
  }
  for(const row of Object.values(classes))Object.assign(row,{firedPerSecond:ratio(row.fired,row.seconds),hitRate:ratio(row.hit,row.fired),damagePerHit:ratio(row.damage,row.hit),dps:ratio(row.damage,row.seconds)});
  const one=lines.filter(line=>line.kills===1).map(line=>finite(line.seconds));
  return {fights:lines.length,medianSeconds:median(lines.map(line=>finite(line.seconds))),meanSeconds:ratio(seconds,lines.length),kills,killsPerFight:ratio(kills,lines.length),
    killFights:lines.filter(line=>line.kills>0).length,deaths,dealtPerSecond:ratio(dealt,seconds),oneKillMedianSeconds:median(one),oneKillN:one.length,
    classes,locks:{...locks,rate:ratio(locks.completions,locks.attempts)},reactorWeapons:ratio(reactor,reactorN),meanRange:ratio(rangeSum,rangeWeight)};
}

/** A combat-line-shaped record of one duel (runDuel's result): the telemetry's fight clock, kills, weapons, locks and reactor share. */
export function duelLine(result){
  const combat=result.combat??{};
  return {kind:'combat',seconds:combat.seconds??0,kills:combat.kills??0,died:result.cause==='pilot destroyed',weapons:combat.weapons??{},locks:combat.locks??{attempts:0,completions:0},
    reactor:result.reactor??null,movement:Number.isFinite(combat.meanRange)?{meanRange:combat.meanRange}:null,won:!!result.won,ttk:result.ttk??null};
}

const pct=value=>value===null||value===undefined?'n/a':(value*100).toFixed(1)+'%';
const num=(value,places=1)=>value===null||value===undefined?'n/a':value.toFixed(places);
/** Text rows of one decomposition, for the report. */
export function describe(label,d){
  const rows=[`${label}: ${d.fights} fights, median ${num(d.medianSeconds)} s, mean ${num(d.meanSeconds)} s, kills/fight ${num(d.killsPerFight,2)}, deaths ${d.deaths}, `+
    `dealt/s ${num(d.dealtPerSecond,2)}, one-kill fights ${d.oneKillN} (median ${num(d.oneKillMedianSeconds)} s), locks ${d.locks.completions}/${d.locks.attempts} (${pct(d.locks.rate)}), `+
    `reactor to weapons ${num(d.reactorWeapons,2)}, mean range ${d.meanRange===null?'not in the lines':num(d.meanRange,0)+' m'}`];
  for(const [cls,row] of Object.entries(d.classes).sort((a,b)=>(b[1].dps??0)-(a[1].dps??0)))
    rows.push(`    ${cls.padEnd(12)} fired/s ${num(row.firedPerSecond,2).padStart(6)}  hit ${pct(row.hitRate).padStart(6)}  dmg/hit ${num(row.damagePerHit,2).padStart(7)}  dps ${num(row.dps,2).padStart(6)}  (${row.fights} fights)`);
  return rows;
}
export {median};
