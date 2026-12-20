#!/usr/bin/env node
// Short, seeded mission tuning runs. JSON contains simulated measurements only; desktop visibility needs a browser check.
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {ENGAGEMENT_SCENARIOS,runEngagementScenario} from '../../packages/sim/mission-engagement-scenarios.mjs';

const short=['gorash-follow-no-fire','chrysalis-direct','chrysalis-wide'];
const full=Object.keys(ENGAGEMENT_SCENARIOS);
const args=process.argv.slice(2),matrix=args.includes('--matrix'),compare=args.includes('--compare');
const jsonArg=args.findIndex(v=>v==='--json'),jsonPath=jsonArg>=0?args[jsonArg+1]:null;
const knownFlags=new Set(['--matrix','--compare','--json']);
const unknown=args.find(v=>v.startsWith('--')&&!knownFlags.has(v));
if(unknown){console.error(`Unknown option: ${unknown}`);process.exit(2);}
if(jsonArg>=0&&(!jsonPath||jsonPath.startsWith('--'))){console.error('--json requires a file path');process.exit(2);}
const names=args.filter((v,i)=>!v.startsWith('--')&&(jsonArg<0||i!==jsonArg+1));
const selected=names.length?names:matrix?full:short;
const invalid=selected.find(name=>!Object.hasOwn(ENGAGEMENT_SCENARIOS,name));
if(invalid){console.error(`Unknown scenario: ${invalid}`);console.error(`Usage: node tools/reports/mission-engagement.mjs [--matrix] [--compare] [--json path] [${Object.keys(ENGAGEMENT_SCENARIOS).join('|')}]`);process.exit(2);}
const runs=[],failures=[];
for(const name of selected){
  try{
    const baseline=runEngagementScenario(name);runs.push({...baseline,variant:'baseline'});
    if(compare&&name.startsWith('chrysalis-')){
      const tuned=runEngagementScenario(name,{override:{path:'nodes.home.objective.detectionRadius',unit:'metres',value:540}});
      runs.push({...tuned,variant:'validated-opt-in-540m'});
    }
  }catch(error){
    failures.push({scenario:name,message:error.message,lastMilestone:error.report?.events?.at(-1)??null,partial:error.report??null});
  }
}
const output={format:'mission-engagement-v1',clock:'fixed-step simulation; hails are delivery-API projections and screenshots are not measured',runs,failures};
if(jsonPath){const path=resolve(jsonPath);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(output,null,2)+'\n');}
for(const run of runs)console.log(`${run.scenario} [${run.variant}]: ${run.terminal?.outcome??'no terminal'} in ${run.terminal?.elapsed??'?'} s; node=${run.terminal?.node??'?'}; first hit=${run.firstDamagingHit?.t??'none'}; ${run.override?`range ${run.override.authored}→${run.override.effective} ${run.override.unit}`:'baseline'}`);
for(const failure of failures)console.error(`${failure.scenario} FAILED: ${failure.message}; last=${JSON.stringify(failure.lastMilestone)}`);
if(jsonPath)console.log(`JSON ${resolve(jsonPath)}`);
if(failures.length)process.exitCode=1;
