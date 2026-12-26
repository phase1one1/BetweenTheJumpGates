// A station that goes dark and comes apart level by level, and ships that answer with their running lights.
// Two general effects, for any mission and any port:
//   {type:'stationBreakup', systemId, portId, levels, darkSeconds, breakSeconds}
//     the windows go out over `darkSeconds`, then `levels` slices part one after another over `breakSeconds`, from one end of the station to the other.
//     Optional `charges:{perSeam, still}` (station-charges.mjs): after `still` seconds, rings of demolition charges cut each slice free;
//     `breakSeconds` then runs from the first charge to the last.
//   {type:'runningLights', systemId, groups, spacing}
//     the run's pilots light up at once, then the listed groups' ships, `spacing` seconds apart, nearest pilot first.
// Both are cosmetic: no damage, no collision change, no world state. The rows live on the run (additive, bounded) and reach only the run's
// members in that system, through their own snapshot. The client draws them (apps/client/station-breakup-view.js).
import {chargesProblem} from './station-charges.mjs';

export const MAX_BREAKUPS=2;
export const MAX_LIT_SHIPS=24;
export const MAX_LEVELS=8;
const finite=value=>Number.isFinite(value)?value:0;
const keyOf=pilot=>pilot.legalId||pilot.id;
const bounded=(value,min,max)=>Number.isFinite(value)&&value>=min&&value<=max;

// Schema check used by mission-graph.mjs: '' when the effect is well formed. `sites` maps a system id to its Map of sites.
export function stationEffectProblem(effect,sites){
  if(!sites.has(effect.systemId))return 'unknown system '+effect.systemId;
  if(effect.type==='stationBreakup'){
    const site=sites.get(effect.systemId).get(effect.portId);
    if(site?.kind!=='port'||site.surface)return 'stationBreakup needs an orbital port';
    if(!Number.isInteger(effect.levels)||!bounded(effect.levels,2,MAX_LEVELS))return 'stationBreakup levels must be 2-'+MAX_LEVELS;
    if(!bounded(effect.darkSeconds,0,60)||!bounded(effect.breakSeconds,1,120))return 'invalid stationBreakup timing';
    return effect.charges===undefined?'':chargesProblem(effect.charges,effect);
  }
  if(!Array.isArray(effect.groups)||!effect.groups.length||effect.groups.length>12||effect.groups.some(group=>typeof group!=='string'||!group))return 'runningLights needs 1-12 groups';
  return bounded(effect.spacing,.1,10)?'':'invalid runningLights spacing';
}

export function startStationEffect(state,run,effect,receipt){
  const field=effect.type==='stationBreakup'?'stationBreakups':'runningLights',list=run[field]??=[];
  if(list.some(row=>row.id===receipt))return;
  const row={id:receipt,systemId:effect.systemId,at:finite(state.clock),node:run.node};
  list.push(effect.type==='stationBreakup'
    ?{...row,portId:effect.portId,levels:effect.levels,dark:effect.darkSeconds,seconds:effect.breakSeconds,...(effect.charges&&{charges:{...effect.charges}})}
    :{...row,groups:[...effect.groups],spacing:effect.spacing});
  while(list.length>MAX_BREAKUPS)list.shift();
}

const place=ship=>[Math.round(finite(ship.x)),Math.round(finite(ship.y)),Math.round(finite(ship.z))];
// The ships that have answered so far, in order: the run's own pilots, then the groups' ships by distance from the first pilot.
function litShips(run,world,row,age){
  const members=new Set((run.members??[]).map(member=>member.id));
  const pilots=[...world.pilots.values()].filter(pilot=>!pilot.docked&&members.has(keyOf(pilot)));
  if(!pilots.length)return [];
  const ids=new Set(row.groups.flatMap(group=>run.groups?.[group]?.systemId===world.systemId?run.groups[group].ids??[]:[]));
  const from=pilots[0],away=ship=>Math.hypot(ship.x-from.x,ship.y-from.y,ship.z-from.z);
  const ships=world.traffic.filter(ship=>ids.has(ship.id)&&!ship.destroyed&&!ship.missionDeparted&&ship.hull>0)
    .sort((a,b)=>away(a)-away(b)||(a.id<b.id?-1:1));
  return [...pilots,...ships.slice(0,Math.max(0,Math.floor(age/row.spacing)))].slice(0,MAX_LIT_SHIPS).map(ship=>({id:ship.id,at:place(ship)}));
}

// The viewer's rows (spread into their snapshot): null unless one is on in their system.
export function stationEffectView(region,world,pilot){
  const graph=region.missionGraph;
  if(!graph)return null;
  const key=keyOf(pilot),clock=finite(graph.clock),breakups=[],lights=[];
  for(const run of graph.runs??[]){
    if(run.stage!=='active'||!run.stationBreakups?.length&&!run.runningLights?.length||!run.members?.some(member=>member.id===key))continue;
    for(const row of run.stationBreakups??[])if(row.systemId===world.systemId)
      breakups.push({id:row.id,portId:row.portId,levels:row.levels,dark:row.dark,seconds:row.seconds,...(row.charges&&{charges:row.charges}),age:Math.round(Math.max(0,clock-row.at)*100)/100});
    for(const row of run.runningLights??[])if(row.systemId===world.systemId)lights.push(...litShips(run,world,row,Math.max(0,clock-row.at)));
  }
  if(!breakups.length&&!lights.length)return null;
  return {...(breakups.length&&{stationBreakups:breakups}),...(lights.length&&{runningLights:lights})};
}
