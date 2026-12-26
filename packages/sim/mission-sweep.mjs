import {hullExtents} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';

// Search passes along a ship that hides the pilot: `cover.sweeps {at:[seconds…],seconds}` (mission-cover.mjs).
// While the pilot is hidden, the scanners of that step keep pace with the sheltering ship instead of waiting far off, and at each time in `at`
// (seconds the pilot has flown in the step) they fly the length of it with their search lights lit. The lights rake the space beside and below
// the hull, so a pilot who keeps close is in its shadow. One who is out of cover in a pass is found twice as fast.
// The passes run bow-ward and stern-ward in turn; between them the scanners wait well ahead or well astern. After the last they search on, far off,
// so a pilot who leaves cover then has a head start.
export const SWEEP_SCAN_RATE=2;
const BESIDE=45,UNDER=15,PAST=130,CLOSING=100,FAR=900,LEAVING=340,GONE=3600;// metres beyond the wing tips, below the hull and past its ends; how fast they come and go along the hull (m/s); the farthest they wait; the same two once the last pass is over

/** The pass under way for a run, or null: {index, share 0..1, left (s)}. Read from the step's flight clock, so nothing is saved for it. */
export function sweepOf(run,cover){
  if(!cover?.sweeps)return null;
  const {at,seconds}=cover.sweeps,clock=run.flightElapsed??0,index=at.findIndex(start=>clock>=start&&clock<start+seconds);
  return index<0?null:{index,share:(clock-at[index])/seconds,left:at[index]+seconds-clock};
}
// How far along the ship (metres ahead of its middle) the scanners are: a pass from one end to the other, and away from that end until the next.
function alongShip(clock,{at,seconds},reach){
  const next=at.findIndex(start=>clock<start+seconds),end=index=>index%2?-1:1;// where pass `index` ends: the bow, the stern, the bow …
  if(next>=0&&clock>=at[next])return end(next)*reach*(2*(clock-at[next])/seconds-1);
  const since=next===0?Infinity:clock-at[next<0?at.length-1:next-1]-seconds,until=next<0?Infinity:at[next]-clock,side=next<0?end(at.length-1):-end(next);
  if(next<0)return side*Math.min(GONE,reach+LEAVING*since);
  return side*Math.min(FAR,reach+CLOSING*Math.min(since,until));
}
/** Where scanner number `ordinal` flies beside `ship`: a point that moves with it. `lead`: how many seconds ahead of now along the pass, for a ship that trails its point. */
export function sweepStation(run,ship,cover,ordinal,lead=0){
  const {x:halfX,y:halfY,z:halfZ}=hullExtents(shipBoxes(ship)),along=alongShip((run.flightElapsed??0)+lead,cover.sweeps,halfZ+PAST),across=(ordinal%2?-1:1)*(halfX+BESIDE);
  const flat=Math.cos(ship.pitch??0),sin=Math.sin(ship.yaw??0),cos=Math.cos(ship.yaw??0);
  return {x:ship.x+sin*flat*along+cos*across,y:ship.y+Math.sin(ship.pitch??0)*along-halfY-UNDER,z:ship.z+cos*flat*along-sin*across};
}
export function sweepsProblem(sweeps){
  const bounded=(value,low,high)=>Number.isFinite(value)&&value>=low&&value<=high;
  if(!sweeps||typeof sweeps!=='object'||Array.isArray(sweeps)||Object.keys(sweeps).some(key=>!['at','seconds'].includes(key)))return 'unsupported sweep fields';
  if(!Array.isArray(sweeps.at)||!sweeps.at.length||sweeps.at.length>6||!bounded(sweeps.seconds,3,20))return 'sweeps need 1 to 6 times and 3 to 20 seconds';
  return sweeps.at.every((start,index)=>bounded(start,0,600)&&(!index||start>=sweeps.at[index-1]+sweeps.seconds+2))?null:'sweeps must be in order, 2 seconds apart';
}
