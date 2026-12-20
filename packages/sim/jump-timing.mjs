import {gatePoint} from './gate-frame.mjs';
export const contactSpeedLimit=50;
// Gate control can capture a moving ship; docking still uses contactSpeedLimit.
export const gateSpeedLimit=400;
export const gateChargeSeconds = 5.1;
export const vortexSeconds = 2.2;
export const gateAlignSeconds = 2;
// Keep the gate origin and ordinary pilot slots stable for authored routes
// and existing saves. Both the mesh and the collision rails use this scale.
export const gateThroatRadius=350;
export const gateScale=gateThroatRadius/260;
export const gateMouthScale = 2.85*1.3375*gateScale;
export const gateLayoutHalfLength=59*5.3;
export const gateRailEnvelope=289*gateScale;
export const capitalStageDistance=600;
export const gateApproachDistance = 445;
export const gateExitDistance = 445;

// Gate staging (jump-travel UX). A ship requesting a jump flies itself to a slot
// on a ring across the gate mouth, gateApproachDistance short of the gate, then the
// vortex opens for every staged ship at once. There is no queue: slots are
// the only shared resource. Inner ring first (radius 55 m, six slots), then an outer
// ring (radius 110 m, six slots), so twelve ships can stage at the same time.
export const gateSlots=Object.freeze([
  ...[0,1,2,3,4,5].map(i=>Object.freeze([Math.round(55*Math.cos(i*Math.PI/3)*100)/100,Math.round(55*Math.sin(i*Math.PI/3)*100)/100])),
  ...[0,1,2,3,4,5].map(i=>Object.freeze([Math.round(110*Math.cos(Math.PI/6+i*Math.PI/3)*100)/100,Math.round(110*Math.sin(Math.PI/6+i*Math.PI/3)*100)/100])),
]);
// A ship counts as staged inside this radius, below this speed, and within this angle of the gate axis.
export const gateStageRadius=14;
export const gateStageSpeed=8;
export const gateStageAngle=.07;
// Manual input in the first seconds after the request is ignored: it is the key the pilot just released.
export const gateStageGrace=.25;
// A wing jump leaves when the lead is staged and every wingmate is staged, or after this long.
export const wingStageWindow=12;
// Slowest the exit vortex releases a ship, along the gate axis, away from the gate.
export const gateExitSpeed=40;
// A course that continues past a system passes straight through its gate: this long inside the vortex
// at the intermediate gate (a brief flash, "Passing <system>"), then on to the next. No emergence.
export const gatePassSeconds=.8;
export const gateRailStretch=gateLayoutHalfLength/59*gateScale;
// Local distance along the gate axis (before the rail stretch) of the funnel's dark throat: the point a jump run aims at (gate-run.mjs).
export const gateFunnelDepth=56;
export const gateChargeSweep=gateChargeSeconds-gateAlignSeconds-vortexSeconds;
export const gateDiameterRatio=2.34375;
const flare=(gateDiameterRatio-1)/(gateDiameterRatio+1);
export const gateTilt=46*gateMouthScale*flare/(59*gateRailStretch);
// Each equal length of rail takes proportionally longer as the field widens.
export function gatePulseTime(progress){
  return (progress+(gateDiameterRatio-1)*progress*progress/2)/((1+gateDiameterRatio)/2);
}
export function gateSweepPosition(time){
  return 2*time*((1+gateDiameterRatio)/2)/(1+Math.sqrt(1+(gateDiameterRatio**2-1)*time));
}
export const gateActivationRange=1200;
export function gateEntrance(gate){
  return {...gate,...gatePoint(gate,0,0,-59*gateRailStretch)};
}
export const gateClipZ=-52*gateRailStretch;

// direction: 'departing' (ships leave through the gate, orange vortex) or 'arriving' (ships emerge, blue). The client reads it so the
// vortex colour travels with the same frame as the phase, instead of being guessed from pilot state that may be a frame newer.
export function gateActivity(phase,elapsed,side,direction) {
  return direction ? {phase,elapsed,side,direction} : {phase,elapsed,side};
}

export function transitEase(value) {
  const t=Math.max(0,Math.min(1,value));
  return t*t*(3-2*t);
}
