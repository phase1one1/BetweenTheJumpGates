// The mission review gate (docs/reviews/storyboard-rubric.md).
//   node scripts/mission-review.mjs <missionId> [--port N]   the automatic rules, then the packet for the cold readers; exit 1 when anything blocks
//     --no-packet   only the rules (minutes)        --packet   only the packet (plays the mission in the real client, in real time)
//   node scripts/mission-review.mjs <id,id,…> --no-packet    several missions, or `all`; add --brief for two flights each instead of six
//   node scripts/mission-review.mjs --chapter N              the order sheet of a chapter, for a reader to judge
//   --jobs 1|2   how many flights at once (default 2)
// One scene, for working on it (minutes instead of a quarter of an hour). It is no review and never passes the gate:
//   node scripts/mission-review.mjs <missionId> --scene <step> [--scenes N] [--no-packet|--packet] [--port N]
//     The flight begins at that step of the mission and ends when it is over, or after N steps. The steps up to the last berth before it are
//     gone through without flying, a test pilot flies the rest, and what the way there needs from before the mission (a solved gossip case, a
//     flag) is set. The output says what was set and how the scene was reached (tools/playtest/scene.mjs).
// Results: .tmp/mission-review/<missionId>/ (review.txt, packet/ for the readers, for-the-judge/ for the judge), and for a scene the same in
// <missionId>/scenes/<step>/ (scene.txt instead of review.txt). The packet needs Windows and Microsoft Edge; everything else also runs under
// the pinned Linux Node.
// Every run works in a frozen copy of the source, made at the start with its uncommitted edits (tools/review/frozen.mjs): the game can be
// edited meanwhile, and nothing of that reaches the run. The copy is removed at the end; that of a run that was killed goes at the next start.
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {freeze,removeCopy} from '../tools/review/frozen.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),args=process.argv.slice(2),windows=process.platform==='win32';
const option=(name,fallback)=>{const at=args.indexOf('--'+name);return at<0?fallback:args[at+1];},has=name=>args.includes('--'+name);
const taken=new Set(['--port','--chapter','--jobs','--scene','--scenes'].map(name=>args.indexOf(name)+1).filter(Boolean)),wanted=args.find((arg,i)=>!arg.startsWith('--')&&!taken.has(i));
const wsl=path=>windows?'/mnt/'+path[0].toLowerCase()+path.slice(2).replaceAll('\\','/'):path;
const refuse=text=>{console.error(text);process.exit(2);};
const scene=has('scene')?option('scene')??'':undefined,scenes=+option('scenes',1),packet=!has('no-packet')&&!has('chapter');
if(!has('chapter')&&(!wanted||!/^[a-z0-9,-]+$/i.test(wanted)))refuse('Name a mission, or --chapter N. See the top of scripts/mission-review.mjs.');
if(scene!==undefined&&(!/^[a-z0-9-]+$/i.test(scene)||!(scenes>=1&&scenes<=20)||has('chapter')||/,|^all$/.test(wanted)))refuse('A scene takes one mission and one step: <missionId> --scene <step> [--scenes N].');
if(has('scenes')&&scene===undefined)refuse('--scenes says how many steps to play from --scene <step> on.');

let copy=null,child=null,stopped=false;
const stop=()=>{stopped=true;child?.kill();};for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,stop);
// Whoever reads the output may go away (`| head`): the run goes on, and cleans up at its end.
for(const stream of [process.stdout,process.stderr])stream.on('error',()=>{});
/** Runs a program in the frozen copy. Not with spawnSync: it would keep Ctrl+C from being heard, and the copy would stay. Its output is passed on
 * here, because wsl.exe breaks a pipe of Git Bash that it is given (`| cut` saw nothing after the first program). */
const run=(program,words)=>stopped?130:new Promise(done=>{child=spawn(program,words,{cwd:copy.folder,stdio:['ignore','pipe','pipe']});child.stdout.on('data',data=>process.stdout.write(data));child.stderr.on('data',data=>process.stderr.write(data));child.on('error',error=>{console.error(error.message);done(1);});child.on('close',code=>{child=null;done(stopped?130:code??1);});});
/** The game's packages are installed for Linux, as in scripts/test.mjs. */
const linux=(...words)=>windows?run('wsl.exe',['--cd',wsl(copy.folder),'-e',wsl(copy.folder)+'/.toolchain/node-v24.14.0-linux-x64/bin/node',...words]):run(process.execPath,words);
const folder=join(root,'.tmp/mission-review');mkdirSync(folder,{recursive:true});

async function review(){
  if(has('chapter'))return linux('tools/review/sheet.mjs',String(+option('chapter')),wsl(folder));
  let code=0;
  if(!has('packet')){
    const more={jobs:+option('jobs',2),folder:wsl(folder),label:copy.label};
    code=await(scene!==undefined?linux('tools/review/scene-review.mjs',JSON.stringify({...more,mission:wanted,scene,count:scenes})):linux('tools/review/review.mjs',JSON.stringify({...more,missions:wanted==='all'?null:wanted.split(','),brief:has('brief')})));
    if(code>1)return code;
  }
  if(packet){
    if(!windows){console.error('The packet is made with the real client in Microsoft Edge: run this under Windows.');return 2;}
    for(const id of wanted.split(',')){const failed=await run(process.execPath,['tools/review/packet.mjs',id,option('port','3790'),...(scene!==undefined?['--scene',scene,'--scenes',String(scenes)]:[])]);if(failed)code=failed;}
  }
  return code;
}
let code=1;
try{
  copy=await freeze(root);
  console.log(`Frozen copy ${copy.label}: ${copy.files} files, ${copy.megabytes} MB, made in ${copy.seconds} s. Edits from now on do not reach this run.${copy.cleared.length?` Cleared ${copy.cleared.length} left by runs that were stopped.`:''}`);
  code=await review();
}catch(error){console.error(String(error.stack??error));code=1;}
finally{if(copy)removeCopy(copy.folder);}
if(scene!==undefined&&!stopped&&code<2)console.log(`This was a single scene, not a review. It does not count for the gate. Results: ${join(folder,wanted,'scenes',scene)}`);
process.exit(stopped?130:code);
