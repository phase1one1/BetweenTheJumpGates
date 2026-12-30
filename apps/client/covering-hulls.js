// The very large hulls on the scene that can hide the star from the ships and the camera (stellar-eclipse.mjs hullOcclusion).
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';
import {COVERING_HULL,hullAxes} from './stellar-eclipse.mjs';
import {transitPlane} from './transit-plane.mjs';
const known=new Map(); // hull id -> its boxes, or null for a hull too small to matter

function boxesOf(hullId){
  if(!known.has(hullId)){const boxes=shipBoxes({hullId});known.set(hullId,hullBound(boxes)>=COVERING_HULL?boxes:null);}
  return known.get(hullId);
}
/** Rows for hullOcclusion, with each hull's `root`. The part of a hull still behind its jump mouth (`cut`) hides nothing. */
export function coveringHulls(roots){
  const found=[];
  for(const root of roots){
    const boxes=root.metadata?.hullId&&boxesOf(root.metadata.hullId);
    if(!boxes||!root.isEnabled())continue;
    const {x,y,z}=root.position,turn=root.rotation;
    found.push({root,x,y,z,axes:hullAxes(turn.y,-turn.x,-turn.z),boxes,cut:root.vortexCut||root.gateCut?transitPlane(root):null});
  }
  return found;
}
