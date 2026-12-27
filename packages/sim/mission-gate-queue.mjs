import {gateLocal} from './gate-frame.mjs';
import {capitalStageDistance,gateApproachDistance,gateClipZ} from './jump-timing.mjs';
import {isCapitalHull} from './capital-hulls.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullBound} from './compound-sweep.mjs';

// A staged large ship has first refusal on the next opening. This is an
// admission check only: it never interrupts a committed transit or a pilot.
export const stagingTolerance=12;
export const capitalLaneOffset=130;
// Stage with the bow clear of the jump boundary even at the nearest
// permissible stop. Keep pilot and small-craft waypoints unchanged.
export function missionStageDistance(ship){
  const nominal=isCapitalHull(ship.hullId)?capitalStageDistance:gateApproachDistance;
  return Math.max(nominal,-gateClipZ+hullBound(shipBoxes(ship))+20+stagingTolerance);
}
// Ships that pass through on business of their own let a mission's arrivals go first: a battle runs on a clock, and its ships must be in it.
export const arrivalWaiting=world=>!!world.traffic?.some(ship=>ship.missionGateIncoming?.phase==='waiting'&&!ship.destroyed&&!ship.disabled&&!ship.crippled&&ship.hull>0);
export function capitalWaiting(world){
  return !!world.gate&&world.traffic?.some(ship=>{
    if(!ship.missionRetiring||!ship.missionGateGather||ship.missionGateRun||ship.missionGateIncoming||
      ship.destroyed||ship.disabled||ship.crippled||ship.hull<=0||!isCapitalHull(ship.hullId))return false;
    const local=gateLocal(world.gate,ship);
    return Math.abs(local.z+missionStageDistance(ship))<=stagingTolerance&&Math.hypot(local.x,local.y)<=capitalLaneOffset+stagingTolerance;
  });
}
