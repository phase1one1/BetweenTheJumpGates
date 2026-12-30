import {neighbors,systemNames} from '../../packages/sim/galaxy-sortie.mjs';
import {planLanes} from '../../packages/sim/lane-plan.mjs';
import {privateRoads} from '../../packages/sim/mission-lanes.mjs';

// Only the pilot's own snapshot includes the roads they are authorized to use. A homeworld road stays in it, marked closed, once the
// ancients have left; the server refuses that road, so the chart must not draw it or route over it.
const openRoads=state=>[state.missionSystem?.compact?.compact,state.missionSystem?.compact?.haven].filter(facts=>facts&&!facts.road.closed);

export function compactLinks(state) {
  return openRoads(state).flatMap(facts=>{
    const points=[facts.road.from,...facts.road.steps];
    return points.slice(1).map((point,i)=>({from:points[i].systemId,to:point.systemId,fromName:points[i].name,toName:point.name}));
  });
}

// The private roads this pilot keeps (mission-lanes.mjs). Only their own snapshot has an account.
export function roadLinks(state) {
  return privateRoads(state.pilots?.find(pilot=>pilot.account)?.account).map(([from,to])=>({from,to,fromName:systemNames[from],toName:systemNames[to]}));
}

export function compactMarks(state) {
  return new Map(openRoads(state).map(facts=>{
    const points=[facts.road.from,...facts.road.steps];
    return [facts.road.destination.systemId,{permit:facts.name,system:facts.road.destination.name,from:points.at(-2).name}];
  }));
}

function chartExits(origin,routes,chartLinks){
  return last=>last===origin ? routes.map(route=>route.destination) : [
    ...(neighbors[last] || []),
    ...chartLinks.flatMap(link=>link.from===last ? [link.to] : link.to===last ? [link.from] : []),
  ];
}

// Comparing recorded bids needs one traversal, even when every port is known.
export function reachableSystems(origin,routes,chartLinks=[]){
  return new Set([origin,...planLanes(origin,chartExits(origin,routes,chartLinks)).map(route=>route.destination)]);
}

export function itinerary(origin,dest,routes,chartLinks=[],avoid) {
  if(!dest||!origin)return [];
  if(dest===origin)return [origin];
  const exits=chartExits(origin,routes,chartLinks);
  const plan=planLanes(origin,exits,avoid?id=>avoid[id]?.stance==='hostile':undefined,dest).at(-1);
  return plan?.destination===dest?[origin,...plan.path]:[];
}

export function routeExposure(path,stances){
  const hostile=id=>stances[id]?.stance==='hostile';
  const via=path.slice(1,-1).filter(hostile);
  const arrival=path.length>1&&hostile(path.at(-1))?path.at(-1):null;
  return {via,arrival};
}
