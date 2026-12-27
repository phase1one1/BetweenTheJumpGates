// The tuning loop (docs/plans/harness-loop-20261226.md, part 5): changes one number of a mission at a time, flies it, and keeps a change only when
// what was wrong gets better and nothing else gets worse, also on flights it had not seen.
//   node scripts/mission-tune.mjs <mission> [--target <number>@<step>[=goal]] [--jobs 1-4] [--hours H] [--rounds N] [--apply] [--difficulty-allowed]
//     --target   what to mend: waits, still, travel, seconds, done, clock, idle, least, ward or lost, in one step (`waits@hour`). Without it, the
//                loop flies the mission and takes the worst thing it finds.
//     --hours    starts no flight after that. The same command goes on where it stopped (exit 3): no flight is flown twice.
//     --apply    writes a change of pace into the mission's file, when it is certain which number it is, and raises the mission's version. A change
//                of difficulty is only ever proposed, unless --difficulty-allowed is given too. A number the player is told is always only proposed.
//     --planted <file>   a test of the loop: [{path, value}] are changed before it looks, and nothing is applied
// Results: .tmp/mission-tune/<mission>/result.md, log.jsonl (every trial), settings.json (what may move, and how far) and flights/.
// It flies a throwaway copy of the game in the Linux temp folder. content/ is not touched during a search.
import {spawn} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {linuxNode,wslPath} from '../tools/validation/lib/host.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),args=process.argv.slice(2),windows=process.platform==='win32',VALUES=['target','jobs','hours','rounds','planted'],FLAGS=['apply','difficulty-allowed'];
const refuse=text=>{console.error(text);process.exit(2);};
const given={};let mission=null;
for(let i=0;i<args.length;i++){const name=args[i].startsWith('--')?args[i].slice(2):null;
  if(name===null){if(mission)refuse('One mission at a time.');mission=args[i];}else if(FLAGS.includes(name))given[name]=true;else if(VALUES.includes(name)&&args[i+1]!==undefined&&!args[i+1].startsWith('--'))given[name]=args[++i];else refuse(`--${name} is not known, or its value is missing. See the top of scripts/mission-tune.mjs.`);}
if(!mission||!/^[a-z0-9-]+$/.test(mission))refuse('Name a mission. See the top of scripts/mission-tune.mjs.');
const number=(name,fallback,least,most)=>{const value=given[name]===undefined?fallback:+given[name];if(!(value>=least&&value<=most))refuse(`--${name} takes ${least} to ${most}.`);return value;};
const job={mission,target:given.target??null,jobs:number('jobs',2,1,4),hours:number('hours',8,.001,48),rounds:number('rounds',4,1,12),apply:!!given.apply,allowed:!!given['difficulty-allowed'],planted:given.planted?wslPath(given.planted):null,command:'node scripts/mission-tune.mjs '+args.join(' ')};
const words=['tools/tune/run.mjs',JSON.stringify(job)],child=windows?spawn('wsl.exe',['--cd',wslPath(root),'-e',linuxNode(),...words],{stdio:['ignore','inherit','inherit']}):spawn(process.execPath,words,{cwd:root,stdio:['ignore','inherit','inherit']});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>process.exit(code??1));
