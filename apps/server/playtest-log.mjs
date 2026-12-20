// Local playtest log: one JSON line per finished mission run, built on the sim's experience tracker.
// The host calls log.tick(region,dt) every simulation tick; sampling is throttled to about 1 Hz. Writes never throw into the tick.
// Lines carry no host keys, invites, player names or account ids (the run id is 'mission-<serial>-<definition id>', not a secret).
// Turn off with B5_PLAYTEST_LOG=0. B5_PLAYTEST_DIR overrides the folder (default <repo>/logs/playtest).
import {appendFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createExperienceTracker} from '../../packages/sim/mission-experience.mjs';
import {createCombatTelemetry} from '../../packages/sim/combat-telemetry.mjs';

const repoRoot=fileURLToPath(new URL('../..',import.meta.url));
export const SAMPLE_SECONDS=1;

export function playtestLogPath(env=process.env){
  const name=String(env.B5_DEV_SAVE||'temporary').replace(/[^A-Za-z0-9_-]/g,'_').slice(0,64)||'temporary';
  return join(env.B5_PLAYTEST_DIR||join(repoRoot,'logs','playtest'),name+'.jsonl');
}

export function createPlaytestLog({env=process.env,definitions=[],now=()=>new Date(),warn=message=>console.warn(message),tracker=createExperienceTracker({definitions})}={}){
  if(env.B5_PLAYTEST_LOG==='0')return {tick(){},enabled:false};
  const file=playtestLogPath(env),save=env.B5_DEV_SAVE?String(env.B5_DEV_SAVE):'temporary';
  let accumulated=0,warned=false;
  const telemetry=createCombatTelemetry({onError:error=>telemetryFail(error)});
  const fail=error=>{if(!warned){warned=true;try{warn('Playtest log disabled for this session: '+(error?.message??error));}catch{}}};
  // Telemetry errors do not disable the log: each distinct message is warned once, at most MAX_TELEMETRY_WARNINGS of them.
  const seenErrors=new Set();
  const telemetryFail=error=>{const text=String(error?.message??error).slice(0,200);if(seenErrors.has(text)||seenErrors.size>=5)return;seenErrors.add(text);try{warn('Playtest combat telemetry error: '+text);}catch{}};
  function write(entry){
    const total=entry.nodes.reduce((sum,node)=>sum+(node.seconds??0),0);
    const line={time:now().toISOString(),save,missionId:entry.missionId,version:entry.version,runId:entry.runId,outcome:entry.outcome,totalSeconds:Math.round(total*10)/10,
      nodes:entry.nodes.map(({nodeId,seconds,outcome,stalledSeconds,worstStall,joinSeconds,deadAirSeconds,firstContactSeconds,unmarked,distanceToObjective})=>
        ({nodeId,seconds,outcome,stalledSeconds,worstStall,joinSeconds,deadAirSeconds,firstContactSeconds,unmarked,distanceToObjective})),
      warnings:entry.warnings};
    mkdirSync(join(file,'..'),{recursive:true});
    appendFileSync(file,JSON.stringify(line)+'\n');
  }
  // Combat telemetry (balance kit 2026-11-28): one {kind:'combat'} line per finished fight, in the same file. It samples every tick (shots are
  // short-lived) and never throws into the tick; a region without worlds (a test stub) is skipped.
  function combat(region,dt){
    if(typeof region?.values!=='function')return;
    try{
      telemetry.sample(region,dt);
      const fights=telemetry.take();
      if(!fights.length)return;
      mkdirSync(join(file,'..'),{recursive:true});
      for(const fight of fights)appendFileSync(file,JSON.stringify({time:now().toISOString(),save,...fight})+'\n');
    }catch(error){fail(error);}
  }
  function tick(region,dt){
    combat(region,dt);
    try{
      accumulated+=dt;
      if(accumulated<SAMPLE_SECONDS-1e-6)return;
      const step=accumulated;accumulated=0;
      tracker.sample(region,step);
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
  return {tick,enabled:true,file};
}
