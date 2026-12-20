import {gateApproachDistance} from '../../packages/sim/jump-timing.mjs';

// Pure scheduling maths for the gate priming hum and the vortex collapse thump
// (synthesis lives in flight-audio.js). The numbers mirror the visuals:
//  - priming level is the same ramp scene.js gateLook uses for the arm pulses
//    (0.05 far away .. 1 at the staging slot, 1 once staged);
//  - collapse length is jumpgate-view.js collapseSeconds (.85 s, .3 s reduced).
export const collapseSeconds=.85, reducedCollapseSeconds=.3;
const hearingRange=3000;

// How far a pilot's armed jump has primed the gate, 0..1 (0 when not priming).
export function primeLevel(pilot,gate){
  if(!pilot || !gate || pilot.docked || pilot.jump || !pilot.gateStage?.armed)return 0;
  if(pilot.gateStage.staged)return 1;
  const distance=Math.hypot(pilot.x-gate.x,pilot.y-gate.y,pilot.z-gate.z);
  return Math.max(.05,Math.min(1,1-(distance-gateApproachDistance)/900));
}

// Level the hum should follow: your own priming in full, other pilots' priming
// only as a quiet bed, and nothing once a gate activity (charge/open) is running.
export function primeMix(pilots,localId,gate,othersGain=.28){
  let own=0,others=0;
  for(const pilot of pilots ?? []){
    const level=primeLevel(pilot,gate);
    if(pilot.id===localId)own=level;else others=Math.max(others,level);
  }
  return Math.max(own,others*othersGain);
}

// Listener distance falloff shared by both cues (same 3000 m reach as the charge cue).
export function gateDistanceGain(pilot,gate){
  if(!pilot || !gate || pilot.docked)return 0;
  return Math.max(0,1-Math.hypot(pilot.x-gate.x,pilot.y-gate.y,pilot.z-gate.z)/hearingRange);
}

// Pulse rate in Hz: the visual terminal bloom runs at (0.35+0.95*level)*3 cycles a second.
export const primePulseHz=level=>(.35+.95*Math.max(0,Math.min(1,level)))*3;
// Hum pitch rises with the level (low electrical fundamental) and its loudness follows it.
export const primeHumHz=level=>46+34*Math.max(0,Math.min(1,level));
// Staged (1) is the reference; far (0.05) sits about 12 dB under it (-28 and -40 LUFS-M in the mix targets).
export const primeHumGain=level=>.165*(.21+.79*Math.pow(Math.max(0,Math.min(1,level)),1.3));

// Wind-up, snap and tail for one collapse. Entry (orange) is darker, exit (blue) brighter.
export function collapsePlan(kind,reduced=false){
  const exit=kind==='blue';
  const duration=reduced?reducedCollapseSeconds:collapseSeconds;
  const tail=reduced?.7:1.3;
  return {
    kind:exit?'blue':'orange',reduced:!!reduced,
    duration,impactAt:duration,tail,total:duration+tail,
    windFrom:exit?260:150,windTo:exit?520:300,
    thumpFrom:exit?118:84,thumpTo:exit?46:30,
    fallFrom:exit?420:260,fallTo:exit?110:60,
    filterHz:exit?3400:1800,
    gain:reduced?.8:1,
  };
}
