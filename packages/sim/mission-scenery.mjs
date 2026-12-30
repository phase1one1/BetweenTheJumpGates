// What a mission adds to the picture of a system for its own crew: switched port lights, falling fire, a front of debris and a battle far away. One view, spread
// into the member's snapshot (regional.mjs); nothing at all for everybody else.
import {lightRows} from './station-lights.mjs';
import {debrisFrontRow,FALL_BOTTOM,FALL_HIT,FALL_TOP} from './scenery-rules.mjs';

/** What a member sees: the column and the shots as [id, x, z, seconds until it falls (below 0 once it has)]. */
export function fallingFireRow(run,node,systemId){
  const fire=node?.fallingFire,state=run.fallingFire;
  if(!fire||fire.systemId!==systemId||state?.node!==run.node||!state.shots.length)return null;
  return {top:Math.round(fire.position[1]+FALL_TOP),bottom:Math.round(fire.position[1]-FALL_BOTTOM),reach:FALL_HIT,warn:fire.warnSeconds,
    shots:state.shots.map(shot=>[shot.id,shot.x,shot.z,Math.round((shot.at-state.clock)*100)/100])};
}
const keyOf=pilot=>pilot.legalId||pilot.id;
export function missionSceneryView(region,world,pilot){
  const graph=region.missionGraph,out={};
  if(!graph||pilot.jump?.phase==='hyperspace')return out;
  for(const run of graph.runs??[]){
    if(run.stage!=='active'||!run.members?.some(member=>member.id===keyOf(pilot)))continue;
    const node=run.definitionSnapshot?.nodes?.[run.node];
    const lights=lightRows(run,world.systemId,graph.clock??0);if(lights.length)out.stationLights=[...(out.stationLights??[]),...lights];
    const fire=fallingFireRow(run,node,world.systemId);if(fire)out.fallingFire??=fire;
    const front=debrisFrontRow(run,node,world.systemId);if(front)out.debrisFront??=front;
    const battle=node?.distantBattle;
    if(battle?.systemId===world.systemId)out.distantBattle??={id:run.id+':'+run.node,position:battle.position,spread:battle.spread??40,busy:battle.busy??1,sides:battle.sides??['minbari','shadow']};
  }
  return out;
}
