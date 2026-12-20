// Merges the cell files of tools/reports/aim-assist-tuning.mjs in a folder into a Markdown results table and checks the limits.
//   node tools/reports/aim-assist-table.mjs <dir>
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {SCENARIOS,AIMERS} from '../../packages/sim/aim-assist-eval.mjs';

const dir=process.argv[2];
const merged={};let tuning,seeds;
for(const file of readdirSync(dir).filter(f=>f.endsWith('.json'))){
  const data=JSON.parse(readFileSync(join(dir,file),'utf8'));tuning=data.tuning;seeds=data.seeds;
  for(const [name,rows] of Object.entries(data.scenarios))Object.assign(merged[name]??={},rows);
}
const pct=x=>(x*100).toFixed(0)+'%',num=x=>Number.isFinite(x)?x.toFixed(1):'-';
const lines=[],verdicts=[];
for(const [name,scenario] of Object.entries(SCENARIOS)){
  const rows=merged[name];if(!rows)continue;
  lines.push(`### ${scenario.label}`,'','| Aimer | Assist | Hit rate | x off | Time to kill (s) | change | Hull left | Win rate |','|---|---|---|---|---|---|---|---|');
  const perfect=rows['perfect/off'];
  if(perfect)lines.push(`| perfect | off | ${pct(perfect.hitRate)} | | ${num(perfect.ttk)} | | ${pct(perfect.left)} | ${pct(perfect.win)} |`);
  for(const key of Object.keys(AIMERS).filter(k=>k!=='perfect')){
    const off=rows[key+'/off'],on=rows[key+'/on'];if(!off||!on)continue;
    const ratio=on.hitRate/off.hitRate,ttk=on.ttk/off.ttk-1;
    lines.push(`| ${AIMERS[key].label} | off | ${pct(off.hitRate)} | | ${num(off.ttk)} | | ${pct(off.left)} | ${pct(off.win)} |`,
      `| ${AIMERS[key].label} | **on** | ${pct(on.hitRate)} | x${ratio.toFixed(2)} | ${num(on.ttk)} | ${Number.isFinite(ttk)?(ttk*100).toFixed(0)+'%':'-'} | ${pct(on.left)} | ${pct(on.win)} |`);
    verdicts.push({name:scenario.label,key,ratio,ttk,onWin:on.win,offWin:off.win,onHit:on.hitRate,perfectHit:perfect?.hitRate,onLeft:on.left});
  }
  lines.push('');
}
console.log(`Tuning: ${JSON.stringify(tuning)}; ${seeds} seeds per cell.\n`);
console.log(lines.join('\n'));
console.log('Limits:');
for(const v of verdicts){
  const flags=[];
  if(v.key==='near'&&v.ratio>=1.10)flags.push('near-perfect gain >= 10%');
  // Owner direction 2026-11-27: the assist should feel subtle, so the old 1.2x floor is gone; a gain above 1.3x is too much.
  if(v.ratio>1.3)flags.push('hit-rate gain above 1.3x (not subtle)');
  if(Number.isFinite(v.ttk)&&v.ttk<-.3)flags.push('time to kill down more than 30%');
  if(v.key==='six'&&v.perfectHit!==undefined&&v.onHit>=v.perfectHit)flags.push('6 deg with assist reaches the perfect aimer');
  if(v.offWin<=.9&&v.onWin>=1)flags.push('a hard fight (lost 10% or more of the time) is now a guaranteed win');
  console.log(`${flags.length?'FAIL':'ok  '} ${v.name} ${AIMERS[v.key].label}: x${v.ratio.toFixed(2)} ttk ${Number.isFinite(v.ttk)?(v.ttk*100).toFixed(0)+'%':'-'} win ${pct(v.offWin)}->${pct(v.onWin)} ${flags.join('; ')}`);
}
