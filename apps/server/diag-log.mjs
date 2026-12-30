// Diagnostic log: one JSON line per client stall/error report (clientDiag), server tick gap, slow server tick and slow save checkpoint.
// File: <repo>/logs/diag/<save>.jsonl (B5_DIAG_DIR overrides the folder; B5_DIAG_LOG=0 turns it off). Lines carry the pilot callsign and the
// save name, never host keys or invite codes. Retains a current file and one rotated file. Writes never throw into the tick.
import {appendFile,mkdir,rename,stat} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {PerformanceObserver} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';

const repoRoot=fileURLToPath(new URL('../..',import.meta.url));
export const MAX_BYTES=4*1024*1024,MAX_RECORDS=20,SLOW_TICK_MS=100,SLOW_CHECKPOINT_MS=50,SLOW_COMMIT_MS=100,CLIENT_DIAG_INTERVAL_MS=2000,FLUSH_MS=250;
const KINDS=new Set(['frame-gap','state-gap','error','link-drop','slow-action','client-hang','growth','churn']);
// All worlds in this process writing the same path share a single ordered queue.
const writers=new Map();
function writerFor(file,warn){
  file=resolve(file);
  if(writers.has(file))return writers.get(file);
  let pending=[],pendingBytes=0,size,timer,running;
  async function drain(){
    try{
      if(size===undefined){try{size=(await stat(file)).size;}catch(error){if(error.code!=='ENOENT')throw error;await mkdir(dirname(file),{recursive:true});size=0;}}
      while(pending.length){
        if(size+pending[0].bytes>MAX_BYTES){await rename(file,file+'.1');size=0;}
        let count=0,bytes=0;
        while(count<pending.length&&size+bytes+pending[count].bytes<=MAX_BYTES){bytes+=pending[count++].bytes;}
        const batch=pending.splice(0,count).map(entry=>entry.data).join('');
        // Include in-flight bytes in the cap until the write finishes.
        await appendFile(file,batch);pendingBytes-=bytes;size+=bytes;
      }
    }catch(error){warn(error);pending=[];pendingBytes=0;size=undefined;}
  }
  function start(){
    clearTimeout(timer);timer=undefined;
    if(!running&&!pending.length)return Promise.resolve();
    if(!running){
      running=drain().finally(()=>{
        running=undefined;
        if(pending.length)start();
        else if(writers.get(file)===writer)writers.delete(file);
      });
    }
    return running;
  }
  const writer={
    append(data){
      const bytes=Buffer.byteLength(data);
      if(bytes>MAX_BYTES||pendingBytes+bytes>MAX_BYTES){warn('buffer full; diagnostic record dropped');return;}
      pending.push({data,bytes});pendingBytes+=bytes;
      if(!timer&&!running){timer=setTimeout(start,FLUSH_MS);timer.unref?.();}
    },
    async flush(){
      // Include any records queued during an in-flight write before resolving.
      do{await start();}while(running||pending.length);
    }
  };
  writers.set(file,writer);
  return writer;
}

export function diagLogPath(env=process.env){
  const name=String(env.B5_DEV_SAVE||'temporary').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,64)||'temporary';
  return join(env.B5_DIAG_DIR||join(repoRoot,'logs','diag'),name+'.jsonl');
}

const text=(value,max)=>typeof value==='string'?value.slice(0,max):undefined;
const num=value=>typeof value==='number'&&Number.isFinite(value)?Math.round(value*10)/10:undefined;
const flag=value=>typeof value==='boolean'?value:undefined;

/** Keep only known, size-limited fields of one client record, or null when it is not a record. */
export function cleanClientRecord(raw){
  if(!raw||typeof raw!=='object'||!KINDS.has(raw.kind))return null;
  const out={kind:raw.kind,clientTime:text(raw.time,40),durationMs:num(raw.durationMs),ongoing:flag(raw.ongoing),ended:flag(raw.ended),source:text(raw.source,40),
    message:text(raw.message,300),stack:text(raw.stack,600),tick:num(raw.tick),systemId:text(raw.systemId,64),primaryHeld:flag(raw.primaryHeld),secondaryHeld:flag(raw.secondaryHeld),
    weapon:text(raw.weapon,64),targetId:text(raw.targetId,64),targetKind:text(raw.targetKind,32),activeMeshes:num(raw.activeMeshes),totalMeshes:num(raw.totalMeshes),
    particleSystems:num(raw.particleSystems),activeParticleSystems:num(raw.activeParticleSystems),asteroidMeshes:num(raw.asteroidMeshes),
    usedJSHeapSize:num(raw.usedJSHeapSize),materials:num(raw.materials),textures:num(raw.textures),
    counter:text(raw.counter,40),start:num(raw.start),end:num(raw.end),count:num(raw.count),panel:text(raw.panel,64),
    busyMs:num(raw.busyMs),gpu:text(raw.gpu,90)};
  for(const key of Object.keys(out))if(out[key]===undefined)delete out[key];
  return out;
}

/** The phases of a slow checkpoint (sortie-save observeCheckpoints): where its time went and how large the payload was. */
export function checkpointPhases(phases){
  if(!phases||typeof phases!=='object')return {};
  const out={path:phases.path==='behind'||phases.path==='commit'?phases.path:undefined,payloadKB:num(phases.payloadKB),
    buildMs:num(phases.buildMs),serializeMs:num(phases.serializeMs),writeMs:num(phases.writeMs)};
  for(const key of Object.keys(out))if(out[key]===undefined)delete out[key];
  return out;
}

/** An async-commit event (sortie-save observeCommits). Only known events and finite numbers are kept. */
export function commitRecord(record){
  if(!record||!['retry','confirmed','fatal'].includes(record.event))return null;
  const out={kind:'commit-'+record.event,path:record.path==='behind'||record.path==='commit'?record.path:undefined,generation:num(record.generation),
    commits:num(record.commits),attempts:num(record.attempts),ms:num(record.ms)};
  for(const key of Object.keys(out))if(out[key]===undefined)delete out[key];
  return out;
}

// One process steps every room, back to back whenever its timers fire, so a slow step in one room holds up all the others. What is logged is
// therefore the whole fire: how long all rooms took together and which of them took it. Kept per log file, like the writers.
const fires=new Map(); // log file -> {steps, start, end, rooms: Map(room -> ms), phases: Map(phase -> ms), systems and parts: Map(name -> ms), longest, mark, partMark, cpu, cpuEnd, open, close}
// Processor time this thread has had, in ms. Much less of it than of the clock means the process was waiting for the PC (or WSL was paused), not working.
const cpuTime=()=>{const used=process.threadCpuUsage?.();return used?(used.user+used.system)/1000:undefined;};
// The pauses in which Node cleared up memory (garbage collection), newest last. One watcher for the process, started with the first log.
const PAUSES_KEPT=200,pauses=[];let pauseWatch;
function keepPauses(entries){pauses.push(...entries);if(pauses.length>PAUSES_KEPT)pauses.splice(0,pauses.length-PAUSES_KEPT);}
function watchPauses(){if(pauseWatch!==undefined)return;try{pauseWatch=new PerformanceObserver(list=>keepPauses(list.getEntries()));pauseWatch.observe({entryTypes:['gc']});}catch{pauseWatch=null;}}
function pausedBetween(from,to){
  if(!pauseWatch)return undefined;
  keepPauses(pauseWatch.takeRecords());
  return pauses.reduce((sum,{startTime,duration})=>sum+Math.max(0,Math.min(to,startTime+duration)-Math.max(from,startTime)),0);
}
const addTime=(map,name,ms)=>map.set(name,(map.get(name)??0)+ms);
const mostTime=map=>Object.fromEntries([...map].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([name,ms])=>[name,num(ms)]));
function fireFor(file){
  const key=resolve(file);
  if(!fires.has(key))fires.set(key,{steps:0,end:undefined,rooms:new Map(),phases:new Map(),systems:new Map(),parts:new Map(),longest:0,open:false,close(){}});
  return fires.get(key);
}

/** room: the name every line of this log carries, so rooms that share one file can be told apart. */
export function createDiagLog({env=process.env,room,now=()=>new Date(),warn=message=>console.warn(message)}={}){
  if(env.B5_DIAG_LOG==='0')return {enabled:false,flush(){},clientDiag(){},serverError(){},seat(){},serverTick(){},checkpoint(){},commit(){},phase(){},part(){},timeTick:fn=>fn,timeCheckpoint:fn=>fn};
  const file=diagLogPath(env),save=env.B5_DEV_SAVE?String(env.B5_DEV_SAVE):'temporary';
  watchPauses();
  let warned=false;
  function warning(error){if(!warned){warned=true;try{warn('Diagnostic log: '+(error?.message??error));}catch{}}}
  const lastClientAt=new Map();
  // Normal writes and rotation are asynchronous and serialized per path.
  function flush(){fires.get(resolve(file))?.close();return writers.get(resolve(file))?.flush()??Promise.resolve();}
  function append(line){
    try{
      const data=JSON.stringify({time:now().toISOString(),save,room,...line})+'\n';
      writerFor(file,warning).append(data);
    }catch(error){warning(error);}
  }
  const timed=(kind,threshold,fn)=>(...args)=>{
    const start=performance.now();
    try{return fn(...args);}
    finally{const ms=performance.now()-start;if(ms>threshold)append({kind,durationMs:num(ms)});}
  };
  function closeFire(fire){
    if(!fire.open)return;
    fire.open=false;fire.cpuEnd=cpuTime();
    const ms=fire.end-fire.start,rooms=[...fire.rooms].sort((a,b)=>b[1]-a[1]);
    if(ms>SLOW_TICK_MS)append({kind:'server-tick',durationMs:num(ms),cpuMs:num(fire.cpuEnd-fire.cpu),gcMs:num(pausedBetween(fire.start,fire.end)),steps:fire.steps,longestStepMs:num(fire.longest),room:rooms[0]?.[0],
      ...(fire.phases.size&&{phases:mostTime(fire.phases)}),...(fire.systems.size&&{systems:mostTime(fire.systems),parts:mostTime(fire.parts)}),
      ...(rooms.length>1&&{rooms:Object.fromEntries(rooms.slice(0,6).map(([name,spent])=>[name,num(spent)]))})});
  }
  // The timers of one fire all run before the next setImmediate. A gap counts only for a room that has stepped before: the time
  // before a room opened is no stall.
  const timedStep=fn=>{
    let stepped=false;
    return (...args)=>{
      const fire=fireFor(file),start=performance.now(),name=room??'room';
      if(!fire.open){
        if(stepped&&start-fire.end>SLOW_TICK_MS)append({kind:'server-tick-gap',durationMs:num(start-fire.end),cpuMs:num(cpuTime()-fire.cpuEnd),room:'host'});
        Object.assign(fire,{open:true,start,cpu:cpuTime(),steps:0,longest:0,rooms:new Map(),phases:new Map(),systems:new Map(),parts:new Map(),close:()=>closeFire(fire)});
        setImmediate(fire.close);
      }
      stepped=true;fire.mark=fire.partMark=start;
      try{return fn(...args);}
      finally{
        fire.end=performance.now();fire.mark=undefined;fire.steps++;fire.longest=Math.max(fire.longest,fire.end-start);
        fire.rooms.set(name,(fire.rooms.get(name)??0)+fire.end-start);
      }
    };
  };
  return {
    enabled:true,file,
    /** Drain buffered lines (await in tests and shutdown). */
    flush,
    /** records: the array a client sent; callsign: the pilot's name (already length-limited here). */
    clientDiag(records,callsign,clientKey=callsign){
      if(!Array.isArray(records))return 0;
      // One message per client per CLIENT_DIAG_INTERVAL_MS (review SRV-7); excess messages are dropped.
      const at=now().getTime(),last=lastClientAt.get(clientKey);
      if(last!==undefined&&at-last<CLIENT_DIAG_INTERVAL_MS)return 0;
      if(lastClientAt.size>256)lastClientAt.clear();
      lastClientAt.set(clientKey,at);
      let written=0;
      for(const raw of records.slice(0,MAX_RECORDS)){
        const record=cleanClientRecord(raw);
        if(!record)continue;
        append({pilot:text(callsign,40)??'unknown',...record});written++;
      }
      return written;
    },
    /** An exception building or sending one seat's snapshot: logged with its stack (owner beam freeze 2026-11-28). */
    serverError(error,where,callsign){append({kind:'server-error',where,pilot:text(callsign,40),message:String(error?.message??error).slice(0,300),stack:String(error?.stack??'').split('\n').slice(0,8).join('\n').slice(0,1200)});},
    /** A seat's connection dropped or came back (event: 'seat-drop' | 'seat-rejoin'); code is the close code of a drop. */
    seat(event,callsign,code){append({kind:event,pilot:text(callsign,40),...(typeof code==='number'?{code}:{})});},
    serverTick:(ms)=>{if(ms>SLOW_TICK_MS)append({kind:'server-tick',durationMs:Math.round(ms*10)/10});},
    /** phases (optional, from sortie-save observeCheckpoints): path, payloadKB, buildMs, serializeMs, writeMs. Only finite numbers are kept. */
    checkpoint:(ms,phases)=>{if(ms>SLOW_CHECKPOINT_MS)append({kind:'checkpoint',durationMs:Math.round(ms*10)/10,...checkpointPhases(phases)});},
    /**
     * Async commits (sortie-save observeCommits): every retry and fatal, and each confirmation that took SLOW_COMMIT_MS or more or needed
     * a retry (normal confirmations take 25-60 ms and are not logged, so the log does not fill up).
     */
    commit:(record)=>{const line=commitRecord(record);if(!line)return;if(line.kind==='commit-confirmed'&&!(line.ms>=SLOW_COMMIT_MS||line.attempts>1))return;append(line);},
    /** Time a room's simulation step. One line per timer fire of all rooms, and one for a long wait between two fires. */
    timeTick:timedStep,
    /** Inside a step: the time since the step began, or since the last call, went to this part of it. */
    phase(name){const fire=fireFor(file),now=performance.now();if(fire.mark===undefined)return;addTime(fire.phases,name,now-fire.mark);fire.mark=fire.partMark=now;},
    /** Inside a phase that steps star systems (tickRegion's note): the time since the last call went to this part of this system. */
    part(system,part){const fire=fireFor(file),now=performance.now();if(fire.mark===undefined)return;addTime(fire.systems,system,now-fire.partMark);addTime(fire.parts,part,now-fire.partMark);fire.partMark=now;},
    timeCheckpoint:fn=>timed('checkpoint',SLOW_CHECKPOINT_MS,fn)
  };
}
