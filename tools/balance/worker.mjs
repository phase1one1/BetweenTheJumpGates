// Child process of run.mjs: runs one job at a time sent over IPC ({id, job}) and replies {id, record} or {id, error}.
// A job may carry `override` ({'weapons.seeker.damage':45,...}): applied in memory before the sim content is first described, so the
// sensitivity sweeps (tools/balance/sweep.mjs) never edit a content file. Roots: weapons (the weapon table), fleetFits, fleetWeapons (NPC fleet).
import {applyOverrides} from './lib/override.mjs';
if(process.env.B5_BALANCE_OVERRIDE)await applyOverrides(JSON.parse(process.env.B5_BALANCE_OVERRIDE));
const {definitions}=await import('../../packages/sim/mission-autoplay-support.mjs');
const {runDuel}=await import('./lib/duel.mjs');
const {runBench}=await import('./lib/bench.mjs');
const {playMission}=await import('./lib/play.mjs');
const {contractPool,storyMissions}=await import('./lib/catalog.mjs');
const {loadCalibration}=await import('./lib/calibration.mjs');

const calibration=loadCalibration();
let contracts=null,stories=null;
function definitionFor(job){
  if(job.source==='contract'){
    contracts??=new Map(contractPool().map(entry=>[entry.key,entry.definition]));
    let definition=contracts.get(job.key);
    if(!definition)throw new Error('no contract '+job.key);
    // A level run draws its opposition mix from the contract id, so each seed gets its own id: the rows average over mixes, not one lucky draw.
    if(job.level!==undefined)definition={...definition,id:definition.id+'~'+job.seed,concurrencyKey:'work:'+definition.id+'~'+job.seed};
    const at=definitions.findIndex(d=>d.id===definition.id);if(at>=0)definitions.splice(at,1);
    definitions.push(definition);
    return definition;
  }
  stories??=new Map(storyMissions().map(entry=>[entry.id,entry.definition]));
  const definition=stories.get(job.key);
  if(!definition)throw new Error('no mission '+job.key);
  return definition;
}
export function runJob(job){
  if(job.type==='duel')return runDuel({...job.spec,calibration},job.seed);
  if(job.type==='bench')return runBench({...job.spec,calibration},job.seed);
  if(job.type==='mission')return playMission(definitionFor(job),{loadout:job.loadout,rank:job.rank??0,level:job.level,kind:job.kind??'average',seed:job.seed,calibration});
  throw new Error('unknown job '+job.type);
}
if(process.send){
  process.on('message',({id,job})=>{
    const started=Date.now();
    try{
      const record=runJob(job);
      delete record.flightsRaw;
      process.send({id,record:{...record,wallMs:Date.now()-started}});
    }catch(error){process.send({id,error:String(error?.stack??error).slice(0,600),wallMs:Date.now()-started});}
  });
  process.send({ready:true});
}
