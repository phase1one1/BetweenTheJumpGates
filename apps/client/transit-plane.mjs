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

// How much of the dark end of the funnel an eye sees, 0 to 1: it is the depth one looks into through the mouth, so nothing of it shows from the side
// or from behind. at: the middle of the mouth; way: unit vector from there into the funnel, as vortexPlane gives it; length: how deep the end lies; rim: the funnel's width there.
export function throatSeen(eye,at,way,length,rim){
  const d=[eye.x-at.x-way[0]*length,eye.y-at.y-way[1]*length,eye.z-at.z-way[2]*length],along=-(d[0]*way[0]+d[1]*way[1]+d[2]*way[2]);
  if(!(along>0))return 0;
  const clamp=value=>Math.max(0,Math.min(1,value));
  const off=Math.sqrt(Math.max(0,d[0]**2+d[1]**2+d[2]**2-along**2))/along*length/rim,t=clamp((1.1-off)/.35);
  return t*t*(3-2*t);
}
