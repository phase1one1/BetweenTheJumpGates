// The place each ship of an escorted group keeps while the group flies at its hulls' own speed (route-pace.mjs). At 160 to 200 m/s, ships that all
// turn toward one point run into each other, and a contact stops them. So each keeps its own lane: the paths from start to goal never cross.
// The lane is an offset from the route's destination, on the ship as `missionLane`. A ship without one (an authored speed, an older save) keeps the old offset.
import {gateDir} from './gate-frame.mjs';
import {hullExtents} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';

const ROOM=20,SQUEEZE=.45;// metres between hulls, and how far a group closes up on its way (the old offset's figure)
const size=ship=>hullExtents(shipBoxes(ship));
const ownSpeed=(ships,route)=>ships.length>1&&!!route&&!Number.isFinite(route.speed);

/** After a spawn: the group closes up round its lead, every ship on its own side, but never closer than its hulls allow. */
export function spawnLanes(ships,route){
  if(!ownSpeed(ships,route))return;
  const [lead]=ships,offset=ship=>[ship.x-lead.x,0,ship.z-lead.z];
  let keep=SQUEEZE;
  ships.forEach((a,i)=>ships.slice(0,i).forEach(b=>{const gap=Math.hypot(a.x-b.x,a.z-b.z);if(gap>0)keep=Math.max(keep,(size(a).radius+size(b).radius+ROOM)/gap);}));
  for(const ship of ships)ship.missionLane=offset(ship).map(v=>v*Math.min(1,keep));
}
/** Side by side toward one place, `gap` metres apart: ships that did not set out as one group close up without crossing or touching. */
export function abreastLanes(ships,destination,gap){
  if(!ships.length)return;
  const [lead]=ships,dx=destination[0]-lead.x,dz=destination[2]-lead.z,length=Math.hypot(dx,dz)||1,side={x:dz/length,z:-dx/length};
  const across=ship=>ship.x*side.x+ship.z*side.z;
  [...ships].sort((a,b)=>across(a)-across(b)).forEach((ship,i)=>{const at=(i-(ships.length-1)/2)*gap;ship.missionLane=[side.x*at,0,side.z*at];});
}
/** Behind a pilot through a gate: the group comes out line astern and stays so. Returns each ship's metres behind the lead
 *  and its lane, or null to keep the old places. */
export function columnPlaces(ships,route,gate){
  if(!ownSpeed(ships,route))return null;
  let trail=0;
  return ships.map((ship,i)=>{
    if(i)trail-=size(ships[i-1]).z+size(ship).z+3*ROOM;
    const d=gateDir(gate,0,0,trail);
    return {missionTrail:trail,missionLane:[d.x,d.y,d.z]};
  });
}
