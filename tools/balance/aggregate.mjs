// Aggregates the raw JSONL runs in .tmp/balance/ into docs/reviews/balance-pass-20261128.json (+ Markdown tables in .tmp/balance/tables.md).
//   node tools/balance/aggregate.mjs [--quick]
import {readFileSync,existsSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {summarize,roundDeep,mean,bump} from './lib/stats.mjs';
import {playerShips,enemyShipRow,enemyHulls,allPlayerWeapons} from './lib/catalog.mjs';

const root=join(dirname(fileURLToPath(import.meta.url)),'..','..'),tmp=join(root,'.tmp','balance');
const quick=process.argv.includes('--quick');
const load=name=>{const file=join(tmp,name+(quick?'-quick':'')+'.jsonl');return existsSync(file)?readFileSync(file,'utf8').split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];};
const rate=(runs,pick)=>runs.length?runs.filter(pick).length/runs.length:null;
const sumMaps=(runs,field)=>{const total={};for(const run of runs)for(const [k,v] of Object.entries(run[field]??{}))bump(total,k,v);return Object.fromEntries(Object.entries(total).map(([k,v])=>[k,v/runs.length]));};

export function aggregateRow(runs){
  const wins=runs.filter(run=>run.won),losses=runs.filter(run=>!run.won),causes={};
  for(const run of losses)bump(causes,run.cause??'unknown');
  const kills=runs.flatMap(run=>(run.kills??[]).map(kill=>kill.sinceContact).filter(v=>typeof v==='number'));
  const ammoSpent={},ammoCarried={};
  for(const run of runs){for(const [k,v] of Object.entries(run.ammoSpent??{}))bump(ammoSpent,k,v/runs.length);for(const [k,v] of Object.entries(run.ammoCarried??{}))bump(ammoCarried,k,v/runs.length);}
  return {
    n:runs.length,wins:wins.length,winRate:rate(runs,run=>run.won),causes,harnessErrors:runs.filter(run=>run.cause==='harness error').length,
    hullLeftWins:summarize(wins.map(run=>run.hullLeft)),totalLeftWins:summarize(wins.map(run=>run.totalLeft)),shieldLeftWins:summarize(wins.map(run=>run.shieldLeft)),
    minHull:summarize(runs.map(run=>run.minHull)),minTotal:summarize(runs.map(run=>run.minTotal)),
    nearDeathRate:rate(runs,run=>run.minHull<.2),nearDeathTotalRate:rate(runs,run=>run.minTotal<.2),
    seconds:summarize(runs.map(run=>run.seconds)),firstContact:summarize(runs.map(run=>run.firstContact)),fightSeconds:summarize(runs.map(run=>run.fightSeconds)),
    ttkEnemy:summarize(kills),ttkRun:summarize(wins.map(run=>run.ttk)),
    dealt:mean(runs.map(run=>run.dealtTotal)),taken:mean(runs.map(run=>run.takenTotal)),
    dealtByWeapon:sumMaps(runs,'dealtByWeapon'),dealtByEnemy:sumMaps(runs,'dealtByEnemy'),takenByWeapon:sumMaps(runs,'takenByWeapon'),takenByEnemy:sumMaps(runs,'takenByEnemy'),
    hitRate:summarize(runs.map(run=>run.hitRate)),shotsFired:mean(runs.map(run=>run.shotsFired)),
    ammoSpent,ammoCarried,ammoDryRate:rate(runs,run=>(run.ammoDry??[]).length>0),
    wardHullLost:summarize(runs.map(run=>run.wardHullLost)),wardLostEnemy:mean(runs.map(run=>run.wardLostEnemy)),wardLostFriendly:mean(runs.map(run=>run.wardLostFriendly)),
    wardsDestroyedRate:rate(runs,run=>run.wardsDestroyed>0),friendlyHits:mean(runs.map(run=>run.friendlyHits)),friendlyHitsSim:mean(runs.map(run=>run.friendlyHitsSim)),holdFireSeconds:mean(runs.map(run=>run.holdFireSeconds)),
    exp:{stalledSeconds:mean(runs.map(run=>run.exp?.stalledSeconds)),worstStall:summarize(runs.map(run=>run.exp?.worstStall)),deadAir:summarize(runs.map(run=>run.exp?.deadAir)),
      firstContact:summarize(runs.map(run=>run.exp?.firstContactNode)),unmarkedRuns:runs.filter(run=>run.exp?.unmarked).length,stallRuns:runs.filter(run=>(run.exp?.worstStall??0)>20).length},
    wallMs:mean(runs.map(run=>run.wallMs))
  };
}
const group=runs=>{const rows=new Map();for(const run of runs){if(!rows.has(run.rowKey))rows.set(run.rowKey,{row:run.row,runs:[]});rows.get(run.rowKey).runs.push(run);}return rows;};

export function buildReport(){
  const out={generated:'2026-11-28',pilot:'human model (aimer two) for flown fights; bot for flyPath escort nodes',notes:[]};
  const duels=load('duels'),contracts=load('contracts'),missions=load('missions');
  out.duels=[...group(duels)].map(([key,{row,runs}])=>({key,ship:row.ship,enemy:row.enemy,...aggregateRow(runs)}));
  out.contracts=[...group(contracts)].map(([key,{row,runs}])=>({key,variant:row.variant,war:row.war,rank:row.rank,role:row.role,loadout:row.loadout,mission:row.missionKey,viaSim:runs.some(r=>r.viaSim),...aggregateRow(runs)}));
  out.missions=[...group(missions)].map(([key,{row,runs}])=>({key,mission:row.missionKey,chapter:row.chapter,role:row.role,loadout:row.loadout,viaSim:runs.some(r=>r.viaSim),...aggregateRow(runs)}));
  // Measured weapon performance over every run: shots, hits, damage dealt, ammo.
  const measured={};
  for(const run of [...duels,...contracts,...missions]){
    for(const [id,fired] of Object.entries(run.fired??{})){const m=measured[id]??={fired:0,hit:0,dealt:0,runs:0};m.fired+=fired;m.hit+=run.hitByWeapon?.[id]??0;m.runs++;}
    for(const [id,damage] of Object.entries(run.dealtByWeapon??{})){const m=measured[id]??={fired:0,hit:0,dealt:0,runs:0};m.dealt+=damage;}
  }
  const analytic=allPlayerWeapons();
  out.weapons={analytic,measured:Object.fromEntries(Object.entries(measured).map(([id,m])=>[id,{...m,hitRate:m.fired?m.hit/m.fired:null,damagePerShot:m.fired?m.dealt/m.fired:null}]))};
  out.enemyShips=enemyHulls.map(enemyShipRow);out.playerShips=playerShips;
  return out;
}

const pct=v=>v===null||v===undefined?'-':Math.round(v*100)+'%',fix=(v,d=0)=>v===null||v===undefined?'-':v.toFixed(d);
export function tables(report){
  const lines=[];
  const ships=[...new Set(report.duels.map(d=>d.ship))],enemies=[...new Set(report.duels.map(d=>d.enemy))];
  lines.push('### A1. Duel win rate / time to kill (s, wins) / total health left (wins)','','| ship \\ enemy | '+enemies.join(' | ')+' |','|---|'+enemies.map(()=>'---').join('|')+'|');
  for(const ship of ships)lines.push('| '+ship+' | '+enemies.map(e=>{const d=report.duels.find(x=>x.ship===ship&&x.enemy===e);return d?`${pct(d.winRate)} / ${fix(d.ttkRun.median)} / ${pct(d.totalLeftWins.median)}`:'-';}).join(' | ')+' |');
  const block=(title,rows,cols)=>{lines.push('','### '+title,'','| row | n | win | left (median, wins) | p10-p90 left | min hull med | near-death | secs med | 1st contact | hit rate | taken/dealt | ward lost | causes |','|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for(const r of rows)lines.push(`| ${r.key} | ${r.n} | ${pct(r.winRate)} | ${pct(r.totalLeftWins.median)} | ${pct(r.totalLeftWins.p10)}-${pct(r.totalLeftWins.p90)} | ${pct(r.minHull.median)} | ${pct(r.nearDeathRate)}/${pct(r.nearDeathTotalRate)} | ${fix(r.seconds.median)} | ${fix(r.firstContact.median)} | ${pct(r.hitRate.median)} | ${fix(r.taken)}/${fix(r.dealt)} | ${r.wardHullLost.n?pct(r.wardHullLost.mean)+' ('+pct(r.wardLostFriendly)+' fr)':'-'} | ${Object.entries(r.causes).map(([k,v])=>k+' '+v).join(', ')||'-'} |`);};
  block('C. Contracts',report.contracts);
  block('D. Story missions',report.missions);
  return lines.join('\n');
}

if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].replace(/\\/g,'/').split('/').pop())){
  const report=buildReport();
  mkdirSync(join(root,'docs','reviews'),{recursive:true});
  const target=quick?join(tmp,'balance-pass-quick.json'):join(root,'docs','reviews','balance-pass-20261128.json');
  writeFileSync(target,JSON.stringify(roundDeep(report,3)));
  writeFileSync(join(tmp,'tables.md'),tables(report));
  console.log('wrote '+target+': '+report.duels.length+' duel rows, '+report.contracts.length+' contract rows, '+report.missions.length+' mission rows, '+Object.keys(report.weapons.measured).length+' weapons measured');
}
