// Mission lanes: roads that only the members of a run may use, while one of its nodes says so.
// Node field `lanes:[[systemId,systemId],...]`, each pair open both ways. The one reader is seatRoutes (regional.mjs), so the jump order,
// the plotted course, the gate list and the charts all see the same road. The next node without the field closes it again. A pilot left on
// the far side always has the public gates.

import {neighbors,systemNames} from './galaxy-sortie.mjs';

export const MAX_MISSION_LANES=4,MAX_PRIVATE_ROADS=8;
const linked=(a,b)=>!!neighbors[a]?.includes(b);
const publicSystems=new Set(Object.keys(neighbors));

/** Problem text for a node's `lanes`, or null. `systems` has every known system id; `linked(a,b)` is true for a public gate link. */
export function lanesProblem(lanes,systems,linked){
  if(!Array.isArray(lanes)||!lanes.length||lanes.length>MAX_MISSION_LANES)return 'lanes must list 1 to '+MAX_MISSION_LANES+' roads';
  const seen=new Set();
  for(const lane of lanes){
    if(!Array.isArray(lane)||lane.length!==2||lane[0]===lane[1]||!lane.every(id=>systems.has(id)))return 'a lane needs two different known systems';
    const key=[...lane].sort().join(':');
    if(seen.has(key))return 'the same lane is listed twice';
    if(linked(lane[0],lane[1]))return 'a gate link already joins '+key;
    seen.add(key);
  }
  return null;
}

// Private roads: `account.roads=[[a,b],...]`, roads that one pilot keeps on the star chart (mission effect {type:'road',from,to}). Both ways, for
// good. seatRoutes reads them beside the lanes above, and fleet-transport.mjs when it counts jumps. In a wing jump the wingmates follow a
// lead who has the road (regional.mjs readyWingmates).
/** Problem text for a `road` effect, or null. */
export const roadEffectProblem=effect=>lanesProblem([[effect?.from,effect?.to]],publicSystems,linked);
/** The roads this account keeps: known systems only, each once, the newest of them if there are too many. */
export function privateRoads(account){
  const out=[];
  if(!Array.isArray(account?.roads))return out;
  for(const road of account.roads)if(!lanesProblem([road],publicSystems,linked)&&!onRoad(out,road[0],road[1]))out.push([road[0],road[1]]);
  return out.slice(-MAX_PRIVATE_ROADS);
}
const onRoad=(roads,a,b)=>roads.some(road=>road.includes(a)&&road.includes(b));
export const roadExits=(roads,systemId)=>roads.flatMap(([a,b])=>a===systemId?[b]:b===systemId?[a]:[]);
/** Which of a pilot's private roads this path takes. */
export const roadsOnPath=(account,path)=>privateRoads(account).filter(road=>path.some((id,index)=>index>0&&onRoad([road],path[index-1],id)));
export const roadText=({from,to})=>'A private road on your star chart: '+systemNames[from]+' to '+systemNames[to];
/** Puts the roads that a finished mission staged (consequence rows {kind:'road',from,to}) on the pilot's chart. */
export function applyRoads(account,changes){
  const won=(changes??[]).filter(change=>change?.kind==='road'&&!roadEffectProblem(change)).map(({from,to})=>[from,to]);
  if(won.length){account.roads=[...(Array.isArray(account.roads)?account.roads:[]),...won];account.roads=privateRoads(account);}
}

/** The systems a pilot can reach from `systemId` on the lanes of the runs they have joined. */
export function missionLaneExits(region,pilot,systemId){
  const key=pilot.legalId||pilot.id,out=[];// as scriptedStrikeView: importing the key helper would close an import cycle through regional.mjs
  for(const run of region?.missionGraph?.runs??[]){
    if(run.stage!=='active'||!run.members?.some(member=>member.id===key))continue;
    for(const [a,b] of run.definitionSnapshot?.nodes?.[run.node]?.lanes??[]){
      const to=a===systemId?b:b===systemId?a:null;
      if(to&&!out.includes(to))out.push(to);
    }
  }
  return out;
}
