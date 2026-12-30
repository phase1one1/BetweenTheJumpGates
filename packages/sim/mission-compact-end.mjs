// The patron ends a compact for something a pilot did in a mission: effect {type:'withdrawCompact', patron:'vorlon'|'shadow'}, on a choice or on an
// event. It is staged on that one pilot's run member, beside the other personal rows, and takes effect when the mission is settled, at the berth
// (compact-break.mjs applyCompactEnds). A wingmate's compact is never touched, and a pilot who holds no such compact by then loses nothing.
// Whose act it was: the pilot who answered the choice; for a `proximity` event the pilot nearest to the ship of its group; for a `scanHeld` event the
// pilot who held that scan. An event with any other trigger has nobody of its own: the run's acting pilot stands in.
import {findMissionEntities,missionPilotKey,proximityAnchor} from './mission-entities.mjs';
import {pilotSystemId} from './regional.mjs';
import {scanLeaves} from './mission-scan.mjs';

const away=(pilot,ship)=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z);

/** The pilot an event fired for, by key, or undefined. `pilots`: the run's pilots who are online. */
export function eventActor(region,run,trigger,pilots){
  if(trigger.kind==='proximity'){
    const systemId=run.groups[trigger.group]?.systemId,ships=findMissionEntities(region,run,trigger.group).filter(proximityAnchor);
    const near=pilots.filter(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===systemId)
      .map(pilot=>({key:missionPilotKey(pilot),away:Math.min(...ships.map(ship=>away(pilot,ship)))})).filter(row=>row.away<=trigger.distance)
      .sort((a,b)=>a.away-b.away||(a.key<b.key?-1:1));
    return near[0]?.key;
  }
  if(trigger.kind==='scanHeld'){
    const node=run.definitionSnapshot?.nodes?.[run.node],held=node?.objective?scanLeaves(node).filter(row=>row.item.group===trigger.group):[];
    return held.map(row=>run.scans?.[row.path]).find(scan=>scan?.elapsed>=trigger.seconds)?.actor;
  }
}
/** A step tried again applies its effects again: one row for one patron. */
export function stageCompactEnd(run,effect,by){
  const member=run.members.find(entry=>entry.id===(by??run.actor??run.carrier));
  if(!member)return;// that pilot has left the mission since
  const rows=member.consequences??=[];
  if(!rows.some(row=>row.kind==='compactEnds'&&row.patron===effect.patron))rows.push({kind:'compactEnds',patron:effect.patron});
}
