// How close a mission is: weak, average and strong hands, one pilot who does nothing, and in an escort one who never fires.
//   node scripts/mission-hard.mjs <missionId>[,<id>] [--seeds 3] [--jobs 2] [--ship chapter|past|best]
//     --seeds N   flights for each of the three hands        --jobs N   flights at once, 4 at most
//     --ship      chapter: the ship of the mission's chapter; past: the same out of the save of a pilot who has done what comes before;
//                 best: the newest White Star in the play log, the strongest ship a person flew
// Results: .tmp/mission-hard/<missionId>/hard-<ship>.txt and .json, the flights beside them under the revision and the harness that made them.
// The same command goes on where it stopped. The verdict's limits are in tools/review/limits.json under "hard".
// It works in a frozen copy of the source, as scripts/mission-review.mjs does, and never tunes anything.
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {freeze,removeCopy} from '../tools/review/frozen.mjs';
import {linuxNode,wslPath} from '../tools/validation/lib/host.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),args=process.argv.slice(2),windows=process.platform==='win32';
const option=(name,fallback)=>{const at=args.indexOf('--'+name);return at<0?fallback:args[at+1];};
const missions=args[0],seeds=+option('seeds',3),jobs=+option('jobs',2),ship=option('ship','chapter');
if(!missions||!/^[a-z0-9,-]+$/i.test(missions)||missions.startsWith('--')||!(seeds>=1&&seeds<=20)||!(jobs>=1)||!['chapter','past','best'].includes(ship)){console.error('node scripts/mission-hard.mjs <missionId>[,<id>] [--seeds 3] [--jobs 2] [--ship chapter|past|best]');process.exit(2);}

let copy=null,child=null,stopped=false;
const stop=()=>{stopped=true;child?.kill();};for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,stop);
for(const stream of [process.stdout,process.stderr])stream.on('error',()=>{}); // whoever reads the output may go away
const run=(program,words)=>stopped?130:new Promise(done=>{child=spawn(program,words,{cwd:copy.folder,stdio:['ignore','pipe','pipe']});child.stdout.on('data',data=>process.stdout.write(data));child.stderr.on('data',data=>process.stderr.write(data));child.on('error',error=>{console.error(error.message);done(1);});child.on('close',code=>{child=null;done(stopped?130:code??1);});});
const folder=join(root,'.tmp/mission-hard');mkdirSync(folder,{recursive:true});
let code=1;
try{
  copy=await freeze(root);
  const job=['tools/review/hard.mjs',JSON.stringify({missions:missions.split(','),seeds,jobs,ship,folder:wslPath(folder),label:copy.label})];
  code=await(windows?run('wsl.exe',['--cd',wslPath(copy.folder),'-e',linuxNode(),...job]):run(process.execPath,job));
}catch(error){console.error(String(error.stack??error));}
finally{if(copy)removeCopy(copy.folder);}
process.exit(stopped?130:code);
