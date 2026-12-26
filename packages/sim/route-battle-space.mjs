import {encounterRouteClear} from './encounter-locations.mjs';
import {charterRandom} from './fleet-roster.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {localRouteLanes,routePlacements} from './route-clashes.mjs';
import {simRandom} from './sim-random.mjs';
import {stationOrigin} from './station-bodies.mjs';

export const routeContactRange=4000;
// The ships of a report exist from here in. A drive is seen as a point of light
// to 14 km (apps/client/scene.js DRIVE_SEEN), so they come up out of the dark.
export const routeSightRange=14000;
// Closer than this, or longer than about 1/90 of the distance, a ship would be
// seen to appear in front of a pilot looking its way.
const unseenRange=13500,unseenSize=.0055,viewHalfAngle=Math.PI/3;

export function routeArrivalSeen(pilots,center,radius){
  return pilots.some(pilot=>{
    const distance=range(pilot,center);
    if(distance>=unseenRange && radius/distance<unseenSize)return false;
    const flat=Math.cos(pilot.pitch??0);
    const ahead=(center.x-pilot.x)*Math.sin(pilot.yaw)*flat+(center.y-pilot.y)*Math.sin(pilot.pitch??0)+(center.z-pilot.z)*Math.cos(pilot.yaw)*flat;
    return ahead>=distance*Math.cos(viewHalfAngle);
  });
}
export const routeBattleRadius=point=>Math.hypot(point.x,point.y,point.z);
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const TAU=Math.PI*2;
const approachCruiseSpeed=140;
const bands=[
  {weightEnd:.5,low:4300,high:9300},
  {weightEnd:.85,low:10400,high:19600},
  {weightEnd:1,low:20400,high:SYSTEM_RADIUS-1700},
];
const fallbackOrder=[[0,1,2],[1,0,2],[2,1,0]];

export function routeBattleSpaceClear(world,point,margin=0){
  if(world.systemId!=='epsilon')return true;
  const station=world.sites.find(site=>site.id==='station');
  return routeBattleRadius(point)>=4000+margin && (!station ||
    Math.min(range(point,station),range(point,stationOrigin(station,true)))>=4000+margin);
}

// When Traffic Control gives a distant bearing, pick a position with a clear
// line of approach from where the pilot is already flying. Exclude the first
// kilometre so a pilot clearing a gate or berth can still hear the report.
function approachClear(world,pilot,center,distance){
  const fraction=1000/distance;
  const from={x:pilot.x+(center.x-pilot.x)*fraction,y:pilot.y+(center.y-pilot.y)*fraction,
    z:pilot.z+(center.z-pilot.z)*fraction};
  return encounterRouteClear(world,from,center,60);
}

export function routeBattleApproach(world,pilots,center,canReport){
  const distances=pilots.map(pilot=>range(pilot,center)),nearest=Math.min(...distances);
  if(nearest<=routeContactRange)return {pending:false};
  if(!canReport)return;
  const reachable=Math.min(...distances.filter((distance,i)=>approachClear(world,pilots[i],center,distance)));
  if(Number.isFinite(reachable))return {pending:true,seconds:45+(reachable-routeContactRange)/approachCruiseSpeed};
}

export function distantBattlePlacement(center,rotation=0){
  // Tangent to the system radius, so two formations start inside the chart.
  // The heading is recoverable from the saved position when a pilot arrives.
  const axis=Math.atan2(center.z,center.x)+Math.PI/2+rotation;
  return {arrival:true,spatial:true,axis,position:[center.x,center.y,center.z]};
}

export function routeBattlePlacements(world,pilot,clearance,lane){
  const roll=simRandom(world)();
  const random=charterRandom('route-radius|'+world.systemId+'|'+roll);
  const preferred=bands.findIndex(band=>roll<band.weightEnd);
  const lanes=lane?[lane]:localRouteLanes(world);
  const local=lanes.flatMap(route=>routePlacements(route,clearance,pilot)).filter(placement=>
    Math.hypot(...placement.position)<10000);
  const bearing=(lanes[0]?.yaw??0)+random()*TAU;
  const candidates=[];
  for(const index of fallbackOrder[preferred]){
    const {low,high}=bands[index];
    if(index===0)candidates.push(...local);
    for(let point=0;point<14;point++){
      // Vary radius and height as well as bearing so a blocked shoulder or
      // planet does not make the entire band unavailable.
      const angle=bearing+point*TAU/14;
      const radius=low+random()*(high-low),y=(random()-.5)*Math.min(1800,radius*.2);
      const flat=Math.sqrt(radius**2-y**2);
      candidates.push(distantBattlePlacement({x:flat*Math.cos(angle),y,z:flat*Math.sin(angle)}));
    }
  }
  return candidates;
}
