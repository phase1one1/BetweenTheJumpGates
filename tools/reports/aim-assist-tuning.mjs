// Aim-assist tuning run (see docs/reviews/aim-assist-tuning.md):
//   node tools/reports/aim-assist-tuning.mjs <scenario|all> <aimer|all> [seeds=20] [out.json]
// An aimer runs with assist off and on; "perfect" runs once without assist (the reference). A full table is 4 scenarios x 5 aimers, a few
// minutes per cell, so run the cells as separate processes and merge them: node tools/reports/aim-assist-table.mjs <dir with the json files>.
// AIM_TUNING='{"friction":.4}' overrides values of AIM_ASSIST for the run.
import {writeFileSync} from 'node:fs';
import {evaluate,SCENARIOS,AIMERS} from '../../packages/sim/aim-assist-eval.mjs';
import {AIM_ASSIST} from '../../apps/client/aim-assist.mjs';

const [which='all',aimerArg='all',seedsArg='20',out]=process.argv.slice(2),seeds=Number(seedsArg);
const tuning={...AIM_ASSIST,...(process.env.AIM_TUNING?JSON.parse(process.env.AIM_TUNING):{})};
const names=which==='all'?Object.keys(SCENARIOS):[which];
const aimers=aimerArg==='all'?Object.keys(AIMERS):[aimerArg];
const result={tuning,seeds,scenarios:{}};
for(const name of names){
  const rows={};
  for(const aimer of aimers)for(const assist of aimer==='perfect'?[false]:[false,true]){
    const r=evaluate({scenario:name,aimer,assist,seeds,tuning});delete r.runs;rows[aimer+'/'+(assist?'on':'off')]=r;
    console.log(name.padEnd(26),(aimer+'/'+(assist?'on':'off')).padEnd(12),'hit',(r.hitRate*100).toFixed(1).padStart(5)+'%','ttk',r.ttk?.toFixed(1).padStart(5),'left',(r.left*100).toFixed(0).padStart(3)+'%','win',(r.win*100).toFixed(0).padStart(3)+'%');
  }
  result.scenarios[name]=rows;
}
if(out)writeFileSync(out,JSON.stringify(result,null,1));
