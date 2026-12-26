// Parts of the selected capital ship (sim capital-parts.mjs): the key that steps through them, their labels and card states, and the aim point.
import {PART_KINDS,partSpot,spotPoint} from '../../packages/sim/capital-parts.mjs';

export const PART_KEY='Quote';
export const partLabels=Object.freeze({engines:'Engines',turrets:'Turrets',launchers:'Launchers'});
/** The next working part after `current`; '' (the whole ship) follows the last. `parts` is the snapshot's {kind: percent}. */
export function nextPart(parts,current=''){
  const order=['',...PART_KINDS.filter(kind=>parts?.[kind]>0)];
  return order[(order.indexOf(current)+1)%order.length];
}
export const partState=percent=>percent>0?{state:percent<100?'worn':'ready',text:percent+'%'}:{state:'out',text:'OUT'};
/** The pose to aim at: the chosen part's place on the drawn hull that is closest to the pilot, or the hull's own pose when none is chosen. */
export function partPose(pose,entity,part,viewer){
  if(!pose||!part||!(entity?.parts?.[part]>0)||![pose.yaw,pose.pitch].every(Number.isFinite))return pose;
  const ship={...pose,hullId:entity.hullId,roll:pose.roll??0},spot=partSpot(ship,part,viewer);
  return spot?{...pose,...spotPoint(ship,spot)}:pose;
}
