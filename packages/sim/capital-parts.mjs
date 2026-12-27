// Parts of cruisers and capital ships: engines, turrets and launchers (spec 7.1 "Capital ship parts").
// Positions come from the data the ship already flies and fires with: the drive sockets (drive-plume.mjs), the weapon group mounts
// (npc-loadouts.json) and the missile rack (fleetFits). A hull has only the parts that data gives it.
// State on a craft, all optional: partWear {kind: 0..1, 1 is out}, partsRecover (spawn field, seconds) and partRest {kind: seconds left}.
import {hasPartsHull} from './capital-hulls.mjs';
import {driveSockets} from './drive-plume.mjs';
import {fleetFits} from './fleet-roster.mjs';
import {groupPart,npcGroupsFor} from './npc-weapon-groups.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullDistance,hullExtents,localContactPoint} from './compound-sweep.mjs';
import {launchFrame} from './combat-vectors.mjs';

export const PART_KINDS=Object.freeze(['engines','turrets','launchers']);
/** Damage that puts a part out, as a share of the ship's full armour plus hull. */
export const PART_SHARE=Object.freeze({engines:.22,turrets:.16,launchers:.12});
/** What is left of speed, acceleration and turning with the engines out. */
export const ENGINES_OUT_FACTOR=.3;
const REACH_SHARE=.14,REACH_MINIMUM=18;

const cache=new Map();
const STEP=.5,SKIN=4; // a mount within a round's width of the hull counts as on it
/** A mount can sit inside the hull shape (or off it): move it to the skin a shot can touch, straight outward from the ship's long axis. */
function toSkin(boxes,[x,y,z]){
  const at=point=>hullDistance({x:0,y:0,z:0},point,boxes),size=Math.hypot(x,y);
  const [ux,uy]=size>1?[x/size,y/size]:[0,1],limit=hullExtents(boxes).transverse+1;
  let r=size;
  if(at({x:ux*r,y:uy*r,z})>SKIN)while(r>0&&at({x:ux*r,y:uy*r,z})>SKIN)r-=STEP;
  else while(r<limit&&at({x:ux*(r+STEP),y:uy*(r+STEP),z})<=0)r+=STEP;
  return Object.freeze([ux*r,uy*r,z]);
}
/** {reach, spots:{engines?,turrets?,launchers?}} of a hull, or null. Each kind lists its places on the hull in local metres. */
export function hullParts(hullId){
  if(!hasPartsHull(hullId))return null;
  if(cache.has(hullId))return cache.get(hullId);
  const boxes=shipBoxes({hullId,kind:'raider'}),found={engines:driveSockets(hullId)[0].map(([x,y,z])=>Object.freeze([x,y,z])),turrets:[],launchers:[]};
  for(const group of npcGroupsFor(hullId)){
    const kind=groupPart(group);
    if(kind)found[kind].push(...group.mounts.map(mount=>toSkin(boxes,mount.offset)));
  }
  found.launchers.push(...(fleetFits[hullId]?.secondaryRack?.mounts??[]).map(mount=>toSkin(boxes,mount.offset)));
  const spots=Object.freeze(Object.fromEntries(PART_KINDS.filter(kind=>found[kind].length).map(kind=>[kind,Object.freeze(found[kind])])));
  const parts=Object.keys(spots).length?Object.freeze({spots,reach:Math.max(REACH_MINIMUM,REACH_SHARE*hullExtents(boxes).radius)}):null;
  cache.set(hullId,parts);
  return parts;
}

/** The parts of a working NPC ship, or null. Players' own ships and hired escorts have none, and a disabled ship's no longer matter. */
export const craftParts=craft=>!craft||craft.account||craft.hireOwnerId!=null||craft.disabled||craft.destroyed?null:hullParts(craft.hullId);
export const partOut=(craft,kind)=>craft?.partWear?.[kind]>=1&&!!craftParts(craft)?.spots[kind];
/** A friendly mission ship keeps its engines while it flies a route, so an escort or convoy can always arrive. */
const keepsEngines=craft=>!!craft.missionEntity&&!craft.missionHostile&&!!craft.missionRoute;
// A wreck (mission-cripple.mjs) falls at the pace her orders give: no engine drives her.
export const engineFactor=craft=>partOut(craft,'engines')&&!keepsEngines(craft)&&!craft.wreck?ENGINES_OUT_FACTOR:1;

function nearestSpot(spots,[x,y,z]){
  let best=null,range=Infinity;
  for(const spot of spots){
    const d=Math.hypot(spot[0]-x,spot[1]-y,spot[2]-z);
    if(d<range){range=d;best=spot;}
  }
  return {spot:best,range};
}
/** Wears the closest working part within reach of a hit. `contact` is a world point, `damage` what the hit took from armour and hull. Returns {kind,out,spot} or null. */
export function wearPart(craft,contact,damage){
  if(!(damage>0)||!contact||!Number.isFinite(contact.x)||!Number.isFinite(craft.x))return null;
  const parts=craftParts(craft);
  if(!parts)return null;
  const local=localContactPoint(craft,contact);
  let hit=null;
  for(const kind of Object.keys(parts.spots)){
    if(craft.partWear?.[kind]>=1||kind==='engines'&&keepsEngines(craft))continue;
    const near=nearestSpot(parts.spots[kind],local);
    if(near.range<=parts.reach&&near.range<(hit?.range??Infinity))hit={...near,kind};
  }
  const structure=(craft.maxHull??0)+(craft.maxArmor??0);
  if(!hit||!(structure>0))return null;
  const {kind,spot}=hit,wear=Math.min(1,(craft.partWear?.[kind]??0)+damage/(PART_SHARE[kind]*structure));
  (craft.partWear??={})[kind]=wear;
  if(wear>=1&&craft.partsRecover>0)(craft.partRest??={})[kind]=craft.partsRecover;
  return {kind,spot,out:wear>=1};
}
/** Once per tick: brings back the silenced parts of ships whose spawn sets `partsRecover`. */
export function recoverParts(ships,dt){
  for(const craft of ships){
    if(!craft.partRest)continue;
    for(const kind of Object.keys(craft.partRest)){
      craft.partRest[kind]-=dt;
      if(craft.partRest[kind]>0)continue;
      delete craft.partRest[kind];
      if(craft.partWear)delete craft.partWear[kind];
    }
    if(!Object.keys(craft.partRest).length)delete craft.partRest;
  }
}
export function clearParts(craft){delete craft.partWear;delete craft.partRest;}

/** Snapshot field: working percent of each part a pilot can hurt, or nothing. */
export function partsView(craft){
  const parts=craftParts(craft);
  if(!parts||(craft.invulnerable||craft.killableBy)&&!(craft.partsRecover>0)||craft.friendGuard)return undefined;
  return {parts:Object.fromEntries(Object.keys(parts.spots).filter(kind=>kind!=='engines'||!keepsEngines(craft))
    .map(kind=>[kind,Math.ceil(100*(1-(craft.partWear?.[kind]??0)))]))};
}
/** The place of a part closest to a viewer, as a local offset, or undefined. */
export function partSpot(craft,kind,from){
  const spots=hullParts(craft?.hullId)?.spots[kind];
  return spots&&nearestSpot(spots,localContactPoint(craft,from)).spot;
}
/** World position of a local offset on a posed ship. */
export function spotPoint(craft,spot){const {x,y,z}=launchFrame(craft,spot);return {x,y,z};}
