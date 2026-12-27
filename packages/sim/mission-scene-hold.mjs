// Derives the story scene hold (scene-hold.mjs) once per mission tick: for each active authored run (never a generated contract) whose
// current or previous node is staged in a system, protect its ships there. Pilots are held only during a live in-flight decision.
import {missionPilots} from './mission-scenarios.mjs';
import {flightScene} from './mission-offers.mjs';
import {pilotSystemId} from './regional.mjs';
import {setSceneHold} from './scene-hold.mjs';

export function stagedSystems(node){
  const systems=new Set();
  const add=value=>{if(typeof value==='string'&&value)systems.add(value);};
  add(node?.objective?.systemId);add(node?.objective?.at?.systemId);add(node?.at?.systemId);
  const effects=[...(node?.enter??[]),...(node?.events??[]).flatMap(event=>event.effects??[])];
  for(const effect of effects)if(effect?.type==='spawn')add(effect.systemId);
  return systems;
}
// The system of a story shot (`beat.shelter`) that is on now, by the step's own clock.
function shelterSystem(run,node){
  const event=node?.events?.find(({id,beat})=>beat?.shelter&&run.elapsed-run.eventTimes?.[run.node+':'+id]<beat.seconds);
  return event&&(event.beat.systemId??run.groups?.[event.beat.focus]?.systemId);
}
export function refreshSceneHold(region,runs,catalog){
  const next=new Map();
  for(const run of runs){
    try{
      if(run.stage!=='active'||run.compacted)continue;
      const definition=run.definitionSnapshot??catalog?.get(run.definitionId);
      if(!definition||definition.kind==='contract')continue;
      // The previous scene can still have ships here while the pilot flies to the gate.
      const nodes=definition.nodes,staged=stagedSystems(nodes?.[run.node]);
      const previous=(run.history??[]).filter(row=>row.node&&row.node!==run.node).at(-1)?.node;
      if(previous)for(const systemId of stagedSystems(nodes?.[previous]))staged.add(systemId);
      if(!staged.size)continue;
      const deciding=flightScene(run,definition)==='choice',shelter=shelterSystem(run,nodes?.[run.node]);
      for(const pilot of missionPilots(region,run)){
        const systemId=pilotSystemId(region,pilot);
        if(!staged.has(systemId))continue;
        const world=region.get(systemId);if(!world)continue;
        const hold=next.get(world)??{pilots:new Set(),ships:new Set(),sheltered:new Set()};next.set(world,hold);
        const flying=!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds;
        if((deciding||shelter===systemId)&&flying)hold.pilots.add(pilot.id);
        if(shelter===systemId&&flying)hold.sheltered.add(pilot.id);
        for(const record of Object.values(run.groups??{}))if(record.systemId===systemId)for(const id of record.ids)hold.ships.add(id);
      }
    }catch(error){try{region.onError?.(error,{sceneHold:run?.id});}catch{}}
  }
  for(const world of region.values())setSceneHold(world,next.get(world));
}
