// The flights of a search: from the copy with the changes of a trial, as many at once as allowed, each flown once and kept.
//   const fly=flyer({copy, mission, definitionOf, folder, live, jobs, until})     fly(changes, {step, seeds, player}) → flights of judge.mjs
// A flight that says nothing about the mission is flown again with another seed, twice at most. When the time is up it throws OUT_OF_TIME.
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {harnessHash} from '../playtest/version.mjs';
import {add,put} from './guard.mjs';
import {HANDS,flightOf} from './measure.mjs';

export const OUT_OF_TIME=Symbol('out of time');
const AGAIN=2,MINUTES=15,IDLE=12, // minutes: the longest a flight may take, and how long one who does nothing is watched
  children=new Set();
for(const signal of ['SIGINT','SIGTERM','SIGHUP'])process.on(signal,()=>{for(const child of children)child.kill('SIGKILL');process.exit(130);});
process.on('exit',()=>{for(const child of children)child.kill('SIGKILL');});

export function flyer({copy,mission,definitionOf,definitions,folder,live,jobs=2,until=Infinity,say=()=>{}}){
  const harness=harnessHash(),label='tune-'+harness,version=copy.key+'-'+harness,asked=new Map(),waiting=[];let running=0,flown=0,wall=0;
  const slot=async()=>{if(running>=jobs)await new Promise(go=>waiting.push(go));running++;},free=()=>{running--;waiting.shift()?.();};
  /** One flight, from the shelf if it was flown before. */
  async function one(changes,job){
    const name=createHash('sha1').update(JSON.stringify([version,changes.map(({path,value})=>[path.join('.'),value]).sort(),job])).digest('hex').slice(0,16),file=join(folder,'flights',name+'.json');
    if(existsSync(file))return JSON.parse(readFileSync(file,'utf8'));
    await slot();
    try{
      if(Date.now()>until)throw OUT_OF_TIME;
      const out=join(copy.scratch,name+'.json'),began=Date.now();let errors='';
      const code=await new Promise(done=>{
        const child=spawn(process.execPath,['tools/playtest/mission-run.mjs',JSON.stringify({...job,mission,label,out})],{cwd:copy.folder,env:{...process.env,B5_TUNE_PATCH:copy.patch(mission,changes)},stdio:['ignore','ignore','pipe']});children.add(child);
        const late=setTimeout(()=>child.kill('SIGKILL'),MINUTES*6e4);child.stderr.on('data',data=>{errors=(errors+data).slice(-2000);});
        child.on('close',status=>{clearTimeout(late);children.delete(child);done(status??1);});});
      const seconds=Math.round((Date.now()-began)/1000);flown++;wall+=seconds;
      let run=existsSync(out)?JSON.parse(readFileSync(out,'utf8')):null;
      // The system stopped it, or it hung: that says nothing, and it isn't kept, so the next run of the search tries it again.
      if(!run)return {seed:job.seed,player:job.player,stopped:`the flight ended without a result (${code}): ${errors.split('\n').find(line=>/Error|refused|harness/.test(line))?.trim().slice(0,300)??''}`};
      const {tape,battles,said,worth,offer,lastScreen,...rest}=run;put(live,file,JSON.stringify(rest));
      add(live,join(folder,'flights.jsonl'),JSON.stringify({name,job,changes,status:run.status,seconds:run.seconds,wall:seconds})+'\n');say(`    flew ${job.scene?.step??'the whole mission'}, ${job.player}, seed ${job.seed}: ${run.status} at ${run.seconds} s (${seconds} s)`);
      return rest;
    }finally{free();}
  }
  async function slotOf(changes,{step,player},seed,i){
    const hand=HANDS[i%HANDS.length],definition=definitionOf(changes);let flight;
    for(let again=0;again<=AGAIN;again++){
      const at=seed+again*1000,job={player,seed:at,...(hand&&player==='fighter'&&{skill:hand}),...(player==='idle'&&{minutes:IDLE}),...(step&&{scene:{step,count:1}})};
      flight={...flightOf(await one(changes,job),definition,{definitions}),seed,...(hand&&{hand})};if(flight.usable||player==='idle')break;
    }
    return flight;
  }
  async function fly(changes,{step,seeds,player='fighter'}){
    const results=await Promise.allSettled(seeds.map((seed,i)=>{const key=JSON.stringify([changes,step,player,seed]);if(!asked.has(key))asked.set(key,slotOf(changes,{step,player},seed,i));return asked.get(key);}));
    const failed=results.find(row=>row.status==='rejected');if(failed)throw failed.reason;return results.map(row=>row.value);
  }
  return Object.assign(fly,{spent:()=>({flown,wall}),version});
}
