// Where a generated contract happens: a weighted draw among the sites its system really has (encounter-locations.mjs), and how far away that is
// for the pilot who has to fly there.
import {missionEncounter,gatePoint,gateArrival,gateStop,flightDistance} from './mission-routes.mjs';
export {flightDistance};
import {shipSpeedScale} from './ship-speed.mjs';
import {seedHash,seedOrder} from './seed-roll.mjs';

// How often each kind of job picks each site. Raiders rob ships where ships pass and hide where they don't.
export const siteWeights={
  shakedown:{'lane-shoulder':3,'gate-approach':3,'off-lane':3,'asteroid-field':1,moon:1,'planet-far-side':.5,'deep-space':.5},
  lair:{'asteroid-field':3,'deep-space':3,moon:3,'planet-far-side':3,'off-lane':1,'lane-shoulder':.5,'gate-approach':.5},
  strike:{'lane-shoulder':3,'gate-approach':3,'off-lane':2,moon:1,'deep-space':1,'asteroid-field':1},
  observation:{'planet-far-side':3,'off-lane':2,'deep-space':2,moon:2,'asteroid-field':2,'lane-shoulder':.5},
};
// The site follows from the arguments alone, and finding it scans the asteroid belts. The board is built again whenever a story flag changes, with
// the same jobs in it, so the sites of the last few boards are kept. Every caller gets its own copy.
const foundSites=new Map(),KEPT_SITES=600;
export function contractSite(systemId,kind,seed,offsets={}){
  const key=JSON.stringify([systemId,kind,seed,offsets]);
  let site=foundSites.get(key);
  if(site===undefined){
    site=findSite(systemId,kind,seed,offsets);
    if(foundSites.size>=KEPT_SITES)foundSites.delete(foundSites.keys().next().value);
    foundSites.set(key,site);
  }
  return structuredClone(site);
}
function findSite(systemId,kind,seed,offsets){
  for(const id of seedOrder(siteWeights[kind],seed+':site')){
    try{const site=missionEncounter(systemId,[id],{seed:seedHash(seed+':'+id),spread:true,offsets});if(site)return site;}
    catch{/* nothing clear at this site in this system: take the next */}
  }
  return null;
}

/** Metres flown from a port to a point, through the gates of `path` (the first system is the port's). Hyperspace is not counted.
 * `stops` ({system id: point}): a point visited in a system on the way, between its arrival and its departure gate (escortAcrossGates). */
export function contractDistance(path,from,to,stops={}){
  if(path.length===1)return flightDistance(path[0],from,to);
  const last=path.at(-1);
  const onTheWay=path.slice(1,-1).filter(id=>stops[id]).reduce((sum,id)=>sum+flightDistance(id,gateArrival(id),stops[id])+flightDistance(id,stops[id],gateStop(id)),0);
  return flightDistance(path[0],from,gatePoint(path[0]))+onTheWay+flightDistance(last,gateArrival(last),to);
}

// The time allowed. The slowest starter ship flies about 300 m/s; half of that leaves room for a wrong turn and for speeding up and slowing down.
export const FAIR_PACE=120*shipSpeedScale,FAIR_JUMP=90,FAIR_START=45;
/** Whole minutes of time limit in seconds: never less than `least`, and always enough to fly there and still have `task` seconds for the job. */
export const fairTimeout=({metres,jumps=0,task,least})=>Math.max(least,Math.ceil((FAIR_START+metres/FAIR_PACE+jumps*FAIR_JUMP+task)/60)*60);
const words=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve'];
export const minuteWords=seconds=>{const n=Math.round(seconds/60);return (words[n]??n)+(n===1?' minute':' minutes');};
