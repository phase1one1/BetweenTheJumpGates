// An opt-in cinematic view of a ship emerging through a gate. The eye sits on the inner side of the gate, looking across the mouth;
// the aim follows the live ship halfway from the throat so both the portal and its subject remain in frame.
import {gateLocal,gatePoint} from '../../packages/sim/gate-frame.mjs';
import {gateClipZ} from '../../packages/sim/jump-timing.mjs';

export function gateArrivalShot(gate,ship){
  if(!gate || !ship || ![gate.x,gate.y,gate.z,ship.x,ship.y,ship.z].every(Number.isFinite))return null;
  const local=gateLocal(gate,ship);
  return {
    eye:gatePoint(gate,650,260,-900),
    aim:gatePoint(gate,local.x*.5,local.y*.5,(gateClipZ+local.z)*.5),
  };
}
