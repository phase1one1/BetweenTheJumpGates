// A ship on a tow (route.tow {distance, taken?, lost?}; also on a transit's route and on a reroute): it has no drive of its own and moves only
// while a pilot of the mission flies within `distance` metres. It then flies its route at the route's speed; when the pilot lets go it slows
// and lies still. General: any friendly ship on a route may have one. The state is on the ship (missionTow {by, clock, takenAt, lostAt, readAt, words, away, unsaid, lost {at, away?}}); a ship
// without a tow, or from an older save, has none. The client draws the line from `towedBy` (apps/client/mission-scenery-view.js).
import {announceMissionHail,radioBusyFor} from './mission-hail-post.mjs';
import {readSeconds} from './hail-turns.mjs';
import {flyToward} from './npc-performance.mjs';
import {worldBodies} from './planet-flight.mjs';
import {simNow} from './sim-random.mjs';

export const TOW_MIN=100,TOW_MAX=1500;
export const TOW_SLACK=1.15;// the line holds a little past its length, so a pilot at the very edge does not lose it again and again
export const TOW_WARN=.7;// from this share of the line's length on, the panel warns that it is running out
const LOST_SHOWN=15;// seconds the panel says why a tow was lost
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
export function stepTow(run,world,ship,wing,dt,now=simNow(world)){
  const tow=towOf(ship);if(!tow){if(ship.missionTow)delete ship.missionTow;return true;}
  const state=ship.missionTow??={by:null,clock:0};
  state.clock+=dt;
  const holding=wing.find(pilot=>pilot.id===state.by&&gap(ship,pilot)<=tow.distance*TOW_SLACK),
    next=holding??[...wing].sort((a,b)=>gap(ship,a)-gap(ship,b)).find(pilot=>gap(ship,pilot)<=tow.distance),had=state.by;
  state.by=next?.id??null;
  if(next)state.away=Math.round(gap(ship,next));else delete state.away;
  // Each of the two lines is said once, however often the line parts; the panel says every time why it did.
  const say=(key,text)=>{
    if(!text||!wing.length||state[key]!==undefined)return;
    state[key]=state.clock;state.words=(state.words??0)+1;
    announceMissionHail(run,'tow:'+ship.id+':'+state.words,ship.name,text,world.systemId,wing,undefined,undefined,{ships:[ship]});
  };
  if(state.by&&!had&&state.takenAt===undefined&&tow.taken){
    state.readAt=state.clock+radioBusyFor(run,now)+readSeconds(tow.taken);// her words may have to wait for the call before them
    say('takenAt',tow.taken);
  }
  if(!state.by&&had){
    const away=wing.find(pilot=>pilot.id===had);// gone from the wing: docked, jumped or lost
    state.lost={at:state.clock,...(away&&{away:Math.round(gap(ship,away))})};
    state.unsaid=true;
  }
  if(state.by)delete state.unsaid;
  // Her first words are read to the end before she says that the line is gone. Picked up again by then, she has nothing to say.
  else if(state.unsaid&&!(state.clock<state.readAt)){delete state.unsaid;say('lostAt',tow.lost);}
  if(state.by){ship.missionJoined=true;ship.missionWardState='towed';return true;}
  Object.assign(ship,{aggressor:null,npcTarget:null,missionWardState:'adrift',status:'Drive dead, waiting for a tow'});
  flyToward(ship,ship.missionRoute.destination,0,dt,{face:false,avoidPlanet:worldBodies(world)});// slows to a stop where it is
  return false;
}
/** What the pilot must do about a ship nobody tows, for the objective line, and for a while after a tow why it was lost. */
export const towWord=ship=>{
  if(!adrift(ship))return null;
  const need=' needs a tow · fly within '+towOf(ship).distance+' m',{lost,clock}=ship.missionTow??{};
  return lost&&clock-lost.at<=LOST_SHOWN?(lost.away?'Tow lost: you were '+lost.away+' m away. ':'Tow lost: the ship towing her left. ')+ship.name+need:ship.name+need;
};
/** The order while a ship is on the line: her speed and how far the line reaches, and a warning before it parts. */
export function towingWord(ship){
  const tow=towOf(ship);
  if(!tow||!ship.missionTow?.by)return null;
  const speed=Math.round(ship.missionRoute.speed??ship.speed??0),away=ship.missionTow.away??0;
  if(away>tow.distance*TOW_WARN)return 'Losing '+ship.name+' · '+(speed?'keep to her '+speed+' m/s and ':'')+'close in, the line holds '+Math.round(tow.distance*TOW_SLACK)+' m';
  return ship.name+' in tow · fly beside her'+(speed?' at '+speed+' m/s':'')+', within '+tow.distance+' m';
}
