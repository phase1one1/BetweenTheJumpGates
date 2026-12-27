// An area the step keeps the pilot in, and how far inside it (or outside) the pilot is now: one row for the flight panel, for every step that has
// one. It is read from the step: a defended place (`defend` with a position), a place to be in without a timed hold (`wait` with `noHold`; one with a
// `label` sends the pilot there, so he has not left anything, and in a step with a `lure` he goes wherever the hunters follow him), or
// `stay:{systemId,position,radius,label?}`, a place a waiting step gives the pilot. Nothing depends on a `stay`: it keeps a marker on the pilot's own
// place and says when the pilot drifts off it, and the step runs on either way. A timed hold has its own readout (mission-objective-progress.mjs holdRow).
import {leafObjectives} from './mission-detection.mjs';
import {pilotSystemId} from './regional.mjs';

const coordinate=value=>Number.isFinite(value)&&Math.abs(value)<=100000;
/** Problem text for a node's `stay` field, or null. */
export function stayProblem(stay,systems){
  if(!stay||typeof stay!=='object'||Array.isArray(stay)||Object.keys(stay).some(key=>!['systemId','position','radius','label'].includes(key)))return 'stay is {systemId, position, radius, label}';
  if(!systems.has(stay.systemId))return 'stay needs a known system';
  if(!Array.isArray(stay.position)||stay.position.length!==3||!stay.position.every(coordinate)||!Number.isFinite(stay.radius)||stay.radius<30||stay.radius>5000)return 'stay needs a position and a radius of 30 to 5000';
  const {label}=stay;
  return label===undefined||typeof label==='string'&&label.length>0&&label.length<=40&&label===label.trim()&&!/\p{Cc}/u.test(label)?null:'stay label must be 1 to 40 characters';
}
const areaOf=node=>node.stay??(node.lure?undefined:leafObjectives(node.objective).find(item=>item.position&&item.radius&&item.systemId&&(item.type==='defend'||item.type==='wait'&&item.noHold&&!item.label)));

/** `{inside,label?}`: metres to the edge, below zero outside it. Null without an area, or for a pilot who is not flying in its system. */
export function areaRow(region,node,pilot){
  const area=areaOf(node);
  if(!area||!pilot||pilot.docked||pilot.jump||pilot.trainingRecoverySeconds||pilotSystemId(region,pilot)!==area.systemId)return null;
  const [x,y,z]=area.position,inside=Math.round(area.radius-Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z));
  return Number.isFinite(inside)?{inside,...(area.label&&{label:area.label})}:null;
}
