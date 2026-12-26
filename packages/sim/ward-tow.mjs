// A ship on a tow (route.tow {distance, taken?, lost?}; also on a transit's route and on a reroute): it has no drive of its own and moves only
// while a pilot of the mission flies within `distance` metres. It then flies its route at the route's speed; when the pilot lets go it slows
// and lies still. General: any friendly ship on a route may have one. The state is on the ship (missionTow {by, clock, takenAt, lostAt, words}); a ship
// without a tow, or from an older save, has none. The client draws the line from `towedBy` (apps/client/mission-scenery-view.js).
import {announceMissionHail} from './mission-hail-post.mjs';
import {flyToward} from './npc-performance.mjs';
import {worldBodies} from './planet-flight.mjs';

export const TOW_MIN=100,TOW_MAX=1500;
export const TOW_SLACK=1.15;// the line holds a little past its length, so a pilot at the very edge does not lose it again and again
const LINE_GAP=20;// seconds between two of the ship's own words about the tow
const line=value=>typeof value==='string'&&value.length>0&&value.length<=300&&value===value.trim()&&!/\p{Cc}/u.test(value);
export function towProblem(tow){
  if(!tow||typeof tow!=='object'||Array.isArray(tow)||Object.keys(tow).some(key=>!['distance','taken','lost'].includes(key)))return 'a tow is {distance, taken, lost}';
  if(!Number.isFinite(tow.distance)||tow.distance<TOW_MIN||tow.distance>TOW_MAX)return 'tow distance must be '+TOW_MIN+' to '+TOW_MAX+' metres';
  return ['taken','lost'].some(key=>tow[key]!==undefined&&!line(tow[key]))?'tow lines must be 1 to 300 characters':null;
}
// A ship already inside its gate run goes through by itself.
export const towOf=ship=>ship.missionRoute?.tow&&!ship.missionGateRun&&!ship.missionGateDone&&!ship.missionGateArrive&&!ship.missionVortex?ship.missionRoute.tow:null;
export const adrift=ship=>!!towOf(ship)&&!ship.missionTow?.by;
const gap=(ship,pilot)=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z);

/** One tick of a towed ship. `wing`: the mission's pilots flying in its system. True when the ship may fly its route this tick. */
export function stepTow(run,world,ship,wing,dt){
  const tow=towOf(ship);if(!tow){if(ship.missionTow)delete ship.missionTow;return true;}
  const state=ship.missionTow??={by:null,clock:0};
  state.clock+=dt;
  const holding=wing.find(pilot=>pilot.id===state.by&&gap(ship,pilot)<=tow.distance*TOW_SLACK),
    next=holding??[...wing].sort((a,b)=>gap(ship,a)-gap(ship,b)).find(pilot=>gap(ship,pilot)<=tow.distance),had=state.by;
  state.by=next?.id??null;
  const say=(key,text)=>{
    if(!text||!wing.length||state.clock-(state[key]??-Infinity)<LINE_GAP)return;
    state[key]=state.clock;state.words=(state.words??0)+1;
    announceMissionHail(run,'tow:'+ship.id+':'+state.words,ship.name,text,world.systemId,wing);
  };
  if(state.by&&!had&&state.takenAt===undefined)say('takenAt',tow.taken);
  if(!state.by&&had)say('lostAt',tow.lost);
  if(state.by){ship.missionJoined=true;ship.missionWardState='towed';return true;}
  Object.assign(ship,{aggressor:null,npcTarget:null,missionWardState:'adrift',status:'Drive dead, waiting for a tow'});
  flyToward(ship,ship.missionRoute.destination,0,dt,{face:false,avoidPlanet:worldBodies(world)});// slows to a stop where it is
  return false;
}
/** What the pilot must do about a ship nobody tows, for the objective line. */
export const towWord=ship=>adrift(ship)?ship.name+' needs a tow · fly within '+towOf(ship).distance+' m':null;
