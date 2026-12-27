// Flies the flights of split.json again with the test pilot, each in the game of its day, in the same ship, with the same answers.
//   node tools/calibrate/run.mjs fly [--part work|held] [--minutes 9] [--jobs 3] [--seeds 1,2,3]
// Resumable: a finished flight is one folder in .tmp/calibrate/<harness>/. The game writes its own play log there (B5_ROOM_LOG).
import {spawn} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {copyOf,root} from '../playtest/revisions.mjs';
import {fitHarness} from './older.mjs';
import {pool} from '../playtest/shared.mjs';
import {harnessHash} from '../playtest/version.mjs';

export const harness=harnessHash(),scratch='/tmp/b5-calibrate/games-'+harness,results=join(root,'.tmp/calibrate',harness);
export const PLAYER='fighter',SIM_MINUTES=40;
const made=new Map(),children=new Set();
export function stop(){for(const child of children)child.kill('SIGKILL');}
/** The old game with today's harness, made once in this process. */
export function game(hash){if(!made.has(hash)){mkdirSync(scratch,{recursive:true});const at=copyOf(hash,scratch),brought=fitHarness(at,root);writeFileSync(join(at,'brought.json'),JSON.stringify(brought));made.set(hash,at);}return made.get(hash);}
export const folderOf=(flight,seed)=>join(results,flight.key,'s'+seed);
/** One flight into `folder`. Resolves to {status} or {crashed}; the folder appears only when it is over. */
export function flyOne(flight,seed,{folder=folderOf(flight,seed),minutes=SIM_MINUTES,wallSeconds=1500}={}){
  const cwd=game(flight.revision),part=folder+'.part';rmSync(part,{recursive:true,force:true});mkdirSync(join(part,'log'),{recursive:true});
  const job={mission:flight.mission,player:PLAYER,seed,route:flight.route,ship:flight.ship,minutes,out:join(part,'run.json')};
  return new Promise(done=>{
    let words='',timed=false;
    const child=spawn(process.execPath,['tools/playtest/mission-run.mjs',JSON.stringify(job)],{cwd,stdio:['ignore','ignore','pipe'],env:{...process.env,B5_ROOM_LOG:join(part,'log')}});
    children.add(child);child.stderr.on('data',data=>{words=(words+data).slice(-4000);});
    const timer=setTimeout(()=>{timed=true;child.kill('SIGKILL');},wallSeconds*1000);
    child.on('close',(code,signal)=>{
      children.delete(child);clearTimeout(timer);
      if(signal&&!timed)return done({stopped:true}); // killed from outside: not a result
      if(!existsSync(join(part,'run.json')))writeFileSync(join(part,'run.json'),JSON.stringify({crashed:timed?`not over after ${wallSeconds} s of work`:words.split('\n').filter(line=>/Error|does not provide|Cannot find/.test(line)&&!/throw new/.test(line)).slice(0,2).join(' ').slice(0,400)||'exit '+code}));
      rmSync(folder,{recursive:true,force:true});renameSync(part,folder);
      const run=JSON.parse(readFileSync(join(folder,'run.json'),'utf8'));done(run.crashed?{crashed:run.crashed}:{status:run.status,done:run.done,stopped:undefined,error:run.stopped,seconds:run.seconds,wall:run.wall,deaths:run.deaths});
    });
  });
}
export const MOST=6,ALWAYS=3,SPARE=3; // processes at once; so many whatever the memory; the GB that must be free before a further one starts
const spare=()=>Number(/MemAvailable:\s+(\d+)/.exec(readFileSync('/proc/meminfo','utf8'))?.[1]??Infinity)/1048576,wait=seconds=>new Promise(done=>setTimeout(done,seconds*1000));
/** Runs `work(row)` over the rows, `jobs` at a time while there is memory for it, and takes no new one after `until`. Returns how many are left. */
export function flyAll(rows,jobs,until,work){
  const most=Math.min(MOST,Math.max(1,jobs));let busy=0,asked=0;
  return pool(rows,most,async row=>{busy++;try{await work(row);}finally{busy--;}},async()=>{
    // The first ones one after the other, so that each sees the memory the one before it took.
    const i=asked++;if(i<most)await wait(i*10);while(Date.now()<until&&busy>=ALWAYS&&spare()<SPARE)await wait(10);return Date.now()<until;});
}
