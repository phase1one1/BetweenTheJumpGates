// Save migration only. Moving a system's gate (system-bodies.json `gate`) leaves coordinates that a saved run pinned, and stored ships saved
// beside the old gate (on the station's axis, facing +z), in empty space. These helpers carry such a point rigidly from the old gate's frame
// into the new one: the offset from the old gate is turned by the new gate's yaw and added to the new gate. Mission content no longer needs
// this: its points are written against landmarks (mission-routes.mjs landmarkPoint) and follow the gate by themselves.
import {createWorld} from './flight.mjs';
import {gateDir} from './gate-frame.mjs';

export const REPIN_RANGE=1000;
// Gate neighborhoods can overlap. Only call the transforms with coordinates known to use the legacy layout.
const cache=new Map();
export function gatePair(systemId) {
  if(!cache.has(systemId)) {
    let pair=null;
    try {
      const now=createWorld(systemId).gate,legacy=createWorld(systemId,{legacyGate:true}).gate;
      if(now.yaw||now.x!==legacy.x||now.z!==legacy.z)pair={now,legacy};
    }catch{}
    cache.set(systemId,pair);
  }
  return cache.get(systemId);
}
/** The point in the new gate's frame, or null when it was not beside the old gate. */
export function repinPoint(systemId,point,resolveGatePair=gatePair) {
  const pair=resolveGatePair(systemId);
  if(!pair || !Array.isArray(point) || point.length!==3 || !point.every(Number.isFinite))return null;
  const {now,legacy}=pair,dx=point[0]-legacy.x,dy=point[1]-legacy.y,dz=point[2]-legacy.z;
  if(Math.hypot(dx,dy,dz)>=REPIN_RANGE)return null;
  const d=gateDir({yaw:now.yaw??0},dx,dy,dz);
  return [Math.round(now.x+d.x),Math.round(now.y+d.y),Math.round(now.z+d.z)];
}
/** A copy of a stored mission definition with every coordinate triple beside an old gate moved to the new one; the same object when none moved. */
export function repinDefinition(definition,resolveGatePair=gatePair) {
  let moved=0;
  const walk=(node,systemId)=>{
    if(Array.isArray(node)) {
      if(systemId && node.length===3 && node.every(Number.isFinite)) {const next=repinPoint(systemId,node,resolveGatePair);if(next){moved++;return next;}return node;}
      return node.map(item=>walk(item,systemId));
    }
    if(node && typeof node==='object') {
      const here=typeof node.systemId==='string'?node.systemId:systemId,out={};
      for(const [key,value] of Object.entries(node))out[key]=walk(value,here);
      return out;
    }
    return node;
  };
  const next=walk(definition,null);
  return moved?next:definition;
}
