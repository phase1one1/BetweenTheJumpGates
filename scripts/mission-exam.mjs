// The exam of the mission review: faults that a rule has to find, and sound steps in which it has to be silent (tools/review/exam/cases.mjs).
//   node scripts/mission-exam.mjs [case,case] [--jobs N] [--minutes N]
//     --jobs 1 to 4 (default 4)     --minutes N   starts no new flight after that; the same command goes on where it stopped (exit 3)
// Flights are kept in .tmp/mission-exam/ under the version of the game and of the harness. After a change to a rule or to the ledger only the
// judging is done again. Ends with exit 1 when a fault was missed or only noted by a rule that may block,
// a sound step raised an alarm, or a case could not be flown. A rule that the ledger lets leave only notes is counted apart.
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {versionOf} from '../tools/review/frozen.mjs';
import {linuxNode,wslPath} from '../tools/validation/lib/host.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),args=process.argv.slice(2),windows=process.platform==='win32',option=(name,fallback)=>{const at=args.indexOf('--'+name);return at<0?fallback:+args[at+1];};
const only=args[0]&&!args[0].startsWith('--')?args[0].split(','):null;
const jobs=option('jobs',4),minutes=option('minutes',0);if(!(jobs>=1&&jobs<=4)||!(minutes>=0)){console.error('--jobs takes 1 to 4, --minutes a number.');process.exit(2);}
const folder=join(root,'.tmp/mission-exam');mkdirSync(folder,{recursive:true});
const words=['tools/review/exam/run.mjs',JSON.stringify({only,jobs,minutes,folder:wslPath(folder),version:versionOf(root)})];
const child=windows?spawn('wsl.exe',['--cd',wslPath(root),'-e',linuxNode(),...words],{stdio:'inherit'}):spawn(process.execPath,words,{cwd:root,stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>process.exit(code??1));
