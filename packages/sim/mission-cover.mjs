import {findMissionEntities,missionPilotKey,missionPilots} from './mission-entities.mjs';
import {hullDistance,hullExtents,localContactPoint} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {sweepOf,sweepsProblem} from './mission-sweep.mjs';

// Cover: a big ship a small one can hide against. One rule for any objective that names a `cover` (today a smuggle run):
//   cover {group, within, below?, maxDrift?, sweeps?}   (`sweeps`: the scanners' search passes along that ship, mission-sweep.mjs)
// A pilot is covered by a live ship of `group` while the pilot is
//   - no farther than `within` metres from its hull (measured to the hull itself, not to its centre),
//   - under its keel, in the ship's own frame, when `below` is set, and
//   - moving no more than `maxDrift` m/s faster or slower than it, when `maxDrift` is set.
// What "covered" does belongs to the objective that uses it: a smuggle run's scanners take the pilot for part of the big ship.
const live=ship=>!ship.destroyed&&!ship.missionDeparted&&!ship.inTransit&&ship.hull>0;
const keels=new WeakMap();
// The lowest point of a hull in its own frame (negative metres).
export function keelOf(boxes){
  if(!keels.has(boxes))keels.set(boxes,Math.min(0,...boxes.map(box=>{
    const up=localContactPoint({...box,x:0,y:0,z:0},{x:0,y:1,z:0});// how much of each box axis points up
    return box.y-Math.abs(up[0])*box.hx-Math.abs(up[1])*box.hy-Math.abs(up[2])*box.hz;
  })));
  return keels.get(boxes);
}
const driftOf=(pilot,ship)=>Math.hypot((pilot.vx??0)-(ship.vx??0),(pilot.vy??0)-(ship.vy??0),(pilot.vz??0)-(ship.vz??0));

/**
 * How well a pilot is covered: null without a live ship of the group in this world, otherwise the best one and what is missing.
 * {ship, distance (m to its hull), drift (m/s against it), covered, reason: null|'far'|'above'|'drift', edge (m to the nearest way out of cover)}
 */
export function coverOf(region,run,cover,pilot,world){
  if(!cover||run.groups?.[cover.group]?.systemId!==world?.systemId)return null;
  let best=null;
  for(const ship of findMissionEntities(region,run,cover.group)){
    if(!live(ship))continue;
    const boxes=shipBoxes(ship),distance=hullDistance(ship,pilot,boxes),drift=driftOf(pilot,ship);
    const under=cover.below?keelOf(boxes)-localContactPoint(ship,pilot)[1]:Infinity;// metres below the keel
    const reason=distance>cover.within?'far':under<0?'above':drift>(cover.maxDrift??Infinity)?'drift':null;
    if(!best||best.reason&&(!reason||distance<best.distance))best={ship,distance,drift,covered:!reason,reason,edge:Math.min(cover.within-distance,under)};
  }
  return best;
}
// Whether the pilot who carries a smuggle run's cargo is hidden now (event trigger `covered`): a wingman under the ship hides nobody.
export function carrierCovered(region,run,item){
  const key=run.cargo?.[item.cargo]?.carrier,carrier=key&&missionPilots(region,run).find(pilot=>missionPilotKey(pilot)===key),world=region.get(run.groups?.[item.cover.group]?.systemId);
  return !!carrier&&!carrier.docked&&!carrier.jump&&world?.pilots.get(carrier.id)===carrier&&!!coverOf(region,run,item.cover,carrier,world)?.covered;
}
// Where a pilot flies to be covered: `below` puts it straight under the ship's middle, a little under half the allowed distance below the keel.
export const coverPoint=(ship,cover)=>({x:ship.x,y:ship.y+(cover.below?keelOf(shipBoxes(ship))-cover.within*.45:0),z:ship.z});

const halfOf=boxes=>{const {x,z}=hullExtents(boxes);return [Math.round(x),Math.round(z)];};
// What the flight HUD needs to say why the pilot is hidden or seen (mission-roles.mjs scanReadout), to draw the sheltered space and to light the
// scanners' search lamps in a pass (`sweep`: which ships search, and the seconds left).
const sweepRow=(run,cover,group)=>{const sweep=sweepOf(run,cover);return sweep?{sweep:{by:[...run.groups[group]?.ids??[]],left:Math.ceil(sweep.left)}}:null;};
export const coverRow=({item:{cover,detectorGroup},cover:{ship,distance,drift,covered,reason,edge},carrier},run)=>({...sweepRow(run,cover,detectorGroup),entityId:ship.id,name:ship.name,covered,...(reason?{reason}:Number.isFinite(edge)&&{edge:Math.max(0,Math.floor(edge))}),
  distance:Math.round(distance),within:cover.within,below:!!cover.below,keel:Math.round(keelOf(shipBoxes(ship))),half:halfOf(shipBoxes(ship)),speed:Math.round(ship.speed??0),mine:Math.round(carrier.speed??0),
  ...(cover.maxDrift!==undefined&&{drift:Math.round(drift),maxDrift:cover.maxDrift})});

export function coverProblem(cover,groups){
  if(!cover||typeof cover!=='object'||Array.isArray(cover)||Object.keys(cover).some(key=>!['group','within','below','maxDrift','sweeps'].includes(key)))return 'unsupported cover fields';
  const bounded=(value,low,high)=>Number.isFinite(value)&&value>=low&&value<=high;
  if(!groups.has(cover.group))return 'unknown cover group '+cover.group;
  if(!bounded(cover.within,30,1500)||cover.below!==undefined&&cover.below!==true||cover.maxDrift!==undefined&&!bounded(cover.maxDrift,5,200))return 'invalid cover';
  return cover.sweeps===undefined?null:sweepsProblem(cover.sweeps);
}
