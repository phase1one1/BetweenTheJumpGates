// Local playtest log: one JSON line per finished mission run, built on the sim's experience tracker.
// The host calls log.tick(region,dt) every simulation tick; sampling is throttled to about 1 Hz. Writes never throw into the tick.
// A pilot's time is summed up in {kind:'session'} lines (session-lines.mjs).
// Lines carry no host keys, invites, player names or account ids (the run id is 'mission-<serial>-<definition id>', not a secret); a pilot is a seat number.
// {kind:'combat'} lines hold one finished fight and {kind:'hail'} lines one pilot's reaction to a mission hail; mission lines have no kind.
// {kind:'felt'} lines hold what a pilot tapped on a result screen; the last line for a run and seat counts.
// Turn off with B5_PLAYTEST_LOG=0. B5_PLAYTEST_DIR overrides the folder (default <repo>/logs/playtest).
import {appendFileSync,mkdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createExperienceTracker} from '../../packages/sim/mission-experience.mjs';
import {createCombatTelemetry} from '../../packages/sim/combat-telemetry.mjs';
import {createSessionLines} from './session-lines.mjs';
import {createSeatBook,createHailWatch} from '../../packages/sim/playtest-signals.mjs';
import {missionPilotKey} from '../../packages/sim/mission-entities.mjs';

const repoRoot=fileURLToPath(new URL('../..',import.meta.url));
export const SAMPLE_SECONDS=1;
export const HANDS_FILE_LIMIT=60*1024*1024;// over this, fight lines leave their hands rows out
export const FELT_DIFFICULTIES=['easy','right','hard'];
export const FELT_LINES_PER_RUN=10,MAX_FELT_RUNS=256;

export function playtestLogPath(env=process.env){
  const name=String(env.B5_DEV_SAVE||'temporary').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,64)||'temporary';
  return join(env.B5_PLAYTEST_DIR||join(repoRoot,'logs','playtest'),name+'.jsonl');
}

export function createPlaytestLog({env=process.env,definitions=[],now=()=>new Date(),warn=message=>console.warn(message),tracker=createExperienceTracker({definitions})}={}){
  if(env.B5_PLAYTEST_LOG==='0')return {tick(){},enabled:false};
  const file=playtestLogPath(env),save=env.B5_DEV_SAVE?String(env.B5_DEV_SAVE):'temporary';
  let accumulated=0,warned=false;
  const sessions=createSessionLines();
  const seats=createSeatBook(),runSeats=new Map();// run id -> seats that flew it
  const telemetry=createCombatTelemetry({onError:error=>telemetryFail(error),detail:true,seats});
  const hails=createHailWatch({seats,inFight:telemetry.inFight});
  const fail=error=>{if(!warned){warned=true;try{warn('Playtest log disabled for this session: '+(error?.message??error));}catch{}}};
  // Telemetry errors do not disable the log: each distinct message is warned once, at most MAX_TELEMETRY_WARNINGS of them.
  const seenErrors=new Set();
  const telemetryFail=error=>{const text=String(error?.message??error).slice(0,200);if(seenErrors.has(text)||seenErrors.size>=5)return;seenErrors.add(text);try{warn('Playtest combat telemetry error: '+text);}catch{}};
  function write(entry){
    const total=entry.nodes.reduce((sum,node)=>sum+(node.seconds??0),0);
    const line={time:now().toISOString(),save,missionId:entry.missionId,version:entry.version,runId:entry.runId,outcome:entry.outcome,totalSeconds:Math.round(total*10)/10,
      nodes:entry.nodes.map(({nodeId,seconds,outcome,stalledSeconds,worstStall,joinSeconds,deadAirSeconds,firstContactSeconds,unmarked,distanceToObjective})=>
        ({nodeId,seconds,outcome,stalledSeconds,worstStall,joinSeconds,deadAirSeconds,firstContactSeconds,unmarked,distanceToObjective})),
      warnings:entry.warnings,seats:[...runSeats.get(entry.runId)??[]].sort(),seatBy:'session'};
    runSeats.delete(entry.runId);
    append(line);
  }
  function append(line){
    mkdirSync(join(file,'..'),{recursive:true});
    appendFileSync(file,JSON.stringify(line)+'\n');
  }
  const sizeOf=()=>{try{return statSync(file).size;}catch{return 0;}};
  // Combat telemetry (balance kit 2026-11-28): one {kind:'combat'} line per finished fight, in the same file. It samples every tick (shots are
  // short-lived) and never throws into the tick; a region without worlds (a test stub) is skipped.
  function combat(region,dt){
    if(typeof region?.values!=='function')return;
    try{
      telemetry.sample(region,dt);
      for(const fight of telemetry.take()){
        if(fight.hands&&sizeOf()>HANDS_FILE_LIMIT){delete fight.hands;fight.handsDropped=true;}
        append({time:now().toISOString(),save,...fight});
      }
    }catch(error){fail(error);}
  }
  function session(region,step){
    if(typeof region?.values!=='function')return;
    try{
      const lines=sessions.sample(region,step);if(!lines.length)return;
      for(const line of lines)append({time:now().toISOString(),save,...line});
    }catch(error){telemetryFail(error);}
  }
  function reactions(region,dt){
    if(typeof region?.values!=='function')return;
    try{
      hails.sample(region,dt);
      for(const row of hails.take())append({time:now().toISOString(),save,kind:'hail',...row,seatBy:'session'});
    }catch(error){fail(error);}
  }
  function noteSeats(region){
    for(const run of region.missionGraph?.runs??[]){
      if(run.stage!=='active')continue;
      for(const member of run.members??[]){
        const seat=seats.get(member.id);
        if(seat===null)continue;
        if(!runSeats.has(run.id)){if(runSeats.size>=64)runSeats.delete(runSeats.keys().next().value);runSeats.set(run.id,new Set());}
        runSeats.get(run.id).add(seat);
      }
    }
  }
  // What a pilot tapped on the result screen. The client's message is checked here: the run must be one in this pilot's own results,
  // and one pilot writes at most FELT_LINES_PER_RUN lines about it.
  const felt=new Map();// pilot key and run id -> {lines,last}
  function noteFelt(region,pilot,message){
    const {runId,difficulty=null,dull=false,confusing=false}=message??{};
    if(typeof runId!=='string'||difficulty!==null&&!FELT_DIFFICULTIES.includes(difficulty)||typeof dull!=='boolean'||typeof confusing!=='boolean')return false;
    const result=pilot?.account?.missionResults?.find(row=>row.runId===runId);
    if(!result)return false;
    const key=missionPilotKey(pilot)+'\n'+runId,last=[difficulty,dull,confusing].join();
    const row=felt.get(key)??{lines:0};
    if(row.last===last||row.lines>=FELT_LINES_PER_RUN)return false;
    try{
      const version=region.missionGraph?.runs?.find(run=>run.id===runId)?.definitionVersion??null;
      append({kind:'felt',time:now().toISOString(),save,missionId:result.missionId,version,runId,difficulty,dull,confusing,seat:seats.of(pilot)});
    }catch(error){fail(error);return false;}
    if(!felt.has(key)&&felt.size>=MAX_FELT_RUNS)felt.delete(felt.keys().next().value);
    felt.set(key,{lines:row.lines+1,last});
    return true;
  }
  function tick(region,dt){
    combat(region,dt);
    reactions(region,dt);
    try{
      accumulated+=dt;
      if(accumulated<SAMPLE_SECONDS-1e-6)return;
      const step=accumulated;accumulated=0;
      session(region,step);
      tracker.sample(region,step);
      noteSeats(region);
      const live=new Map((region.missionGraph?.runs??[]).map(run=>[run.id,run]));
      for(const entry of tracker.report()){
        const run=live.get(entry.runId);
        if(run?.stage==='active')continue;
        if(!tracker.close(entry.runId,run))continue;
        const closed=tracker.report().find(row=>row.runId===entry.runId);
        tracker.forget(entry.runId);
        if(closed)write(closed);
      }
    }catch(error){fail(error);}
  }
  return {tick,felt:noteFelt,enabled:true,file};
}
