import {gateClipZ} from '../../packages/sim/jump-timing.mjs';
import {gateFrame,gatePoint} from '../../packages/sim/gate-frame.mjs';

// World-space plane [nx, ny, nz, d]. The shader discards the positive half-space.
function plane({x,y,z},[a,b,c]){
  return [a,b,c,-(x*a+y*b+z*c)];
}

export function clipTransitHull(root,phase,gate){
  // A gate is entered and exited on the same side of its mouth.
  root.gateCut=gate && ['crossing','departing','arriving','passing'].includes(phase)
    ? plane(gatePoint(gate,0,0,gateClipZ),gateFrame(gate).forward) : null;
}

export function vortexPlane(mouth,yaw,pitch){
  // Local +z is the bow. An arrival keeps the bow side, a departure the stern.
  const sign=mouth.kind==='arrive'?-1:1,flat=sign*Math.cos(pitch);
  return plane(mouth,[Math.sin(yaw)*flat,sign*Math.sin(pitch),Math.cos(yaw)*flat]);
}

const noCut=[0,0,0,0];
export function transitPlane(root){
  return root?.vortexCut ?? root?.gateCut ?? noCut;
}
