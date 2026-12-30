import {gatePassSeconds,vortexSeconds} from '../../packages/sim/jump-timing.mjs';

// Client-only look of a ship entering and leaving a gate vortex. The server moves the ship (accelerating
// down its lane on entry, easing down to the exit speed on arrival); this only decides how much the hull
// stretches along its axis and how bright the flash at the vortex mouth is. Pure so it can be tested.
const clamp01=value=>Math.max(0,Math.min(1,value));

// Fraction of the lane (445 m) at which the hull reaches the mouth of the vortex (170 m in): sqrt(170/445).
export const mouthFraction=Math.sqrt(170/445);

export function transitProgress(jump) {
  if(!jump)return undefined;
  if(jump.phase==='passing')return clamp01(1-jump.remaining/gatePassSeconds);
  if(jump.phase==='crossing')return clamp01(1-jump.remaining/vortexSeconds);
  if(jump.phase==='arriving')return clamp01(1-jump.remaining/vortexSeconds);
  return undefined;
}

// The blind-exit animation (main.js holds the last lane view for 2.4 s while the ship is drawn into a blue vortex) plays only for a blind exit
// (Shift+X, or drifting past the edge). A ship that came out through a gate has a jump record: its emergence is drawn live, never held.
// `was` is the last lane view (state.hyper), `state` the first snapshot without one, `own` the pilot in it.
export function leftLaneBlind(was,state,own) {
  return was?.state==='lane' && !was.dropping && !was.combat?.active && !state.hyper && !!own && !own.jump && !own.docked && !own.trainingRecoverySeconds;
}

// How far the view widens at the vortex (radians): it opens as the ship is drawn in, and settles as it comes out. The hyperspace lane opens
// and closes with the same amount, so nothing jumps between the two.
export const transitFov=.06;

// Babylon has another shader for a mesh that is stretched, and would compile it for every part of the ship as the jump begins. A pilot's hull
// is therefore always longer by a fiftieth of a millimetre in a metre, and wears that shader from the start.
export function keepStretchShader(scaling) {
  if(scaling.x===scaling.z)scaling.z*=1.00002;
}

// reduced motion: no stretch, no widening and a short, dim flash.
export function transitVisual(jump,reduced=false) {
  const rest={stretch:1,squeeze:1,flash:0,fov:0,phase:null};
  const t=transitProgress(jump);
  if(t===undefined)return rest;
  const bump=(centre,width)=>clamp01(1-Math.abs(t-centre)/width);
  if(jump.phase==='passing') {
    // Through an intermediate gate: one short flash, hull fully stretched (and clipped) inside the vortex.
    const flash=reduced?.35*bump(.5,.3):bump(.5,.5);
    return reduced?{...rest,flash,phase:'pass'}:{stretch:3.2,squeeze:.55,flash,fov:0,phase:'pass'};
  }
  if(jump.phase==='crossing') {
    const flash=reduced?.35*bump(mouthFraction,.06):Math.max(bump(mouthFraction,.14),.6*bump(1,.12));
    if(reduced)return {...rest,flash,phase:'entry'};
    const lean=t**3;
    return {stretch:1+2.2*lean,squeeze:1-.45*lean,flash,fov:transitFov*lean,phase:'entry'};
  }
  // Emerging: the ship is released at the gate stretched and relaxes to its true shape.
  const flash=reduced?.35*bump(.1,.06):bump(.12,.16);
  if(reduced)return {...rest,flash,phase:'exit'};
  const relax=(1-t)**2;
  return {stretch:1+2*relax,squeeze:1-.4*relax,flash,fov:transitFov*relax,phase:'exit'};
}
