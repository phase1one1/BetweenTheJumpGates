import {simNow} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';
import {hasLocalMissionObjective,liveMissionTraffic} from './encounter-locations.mjs';
import {suppliers} from './faction-benefits.mjs';
import {storyFor} from './encounter-stories.mjs';

export const encounterThreat=ship=>ship.frontierEventId??ship.id;

export function followupBlocked(world,pilot){
  return worldRegions.get(world)?.trainingReplay||world.storyClash||
    liveMissionTraffic(world)||hasLocalMissionObjective(world,pilot);
}

export function availableFollowup(world,pilot,navy){
  const row=pilot.account.encounterHistory?.find(row=>row.systemId===world.systemId&&row.followup?.name&&
    !row.followup.usedOn&&(!row.followup.faction||row.followup.faction===navy));
  if(!row||followupBlocked(world,pilot))return;
  const hail=pilot.encounterHail;
  if(hail?.systemId===world.systemId&&hail.expiresAt>simNow(worldRegions.get(world)??world))return;
  return row;
}

export function followupThreat(pilot,contact,foe){
  if(!contact||!foe||foe.cloaked||foe.darkContact||foe.provokedBy===pilot.id)return;
  const threat=encounterThreat(foe);
  if(!threat||contact.id===threat||pilot.account.encounterHistory.some(row=>row.systemId===contact.systemId&&
    row.followup?.usedOn===threat))return;
  return threat;
}

// Order planning is tentative. Only an actual local ship taking the assignment
// spends the favour and transmits the private hail.
export function acknowledgeFollowup(world,pilot,craft,contact,threat){
  pilot.account.encounterHistory=pilot.account.encounterHistory.map(row=>row===contact?
    {...row,followup:{...row.followup,usedOn:threat}}:row);
  const {name,faction,enemy,theme}=contact.followup;
  const enemyName=Object.hasOwn(suppliers,enemy)?suppliers[enemy].name:undefined;
  const memory=faction?(enemyName?`We remember your support against ${enemyName} ships. `:'We remember your support for our fleet. '):
    (storyFor(theme)?.callback??'You got us out alive last time.')+' ';
  const text=memory+
    craft.name+' is breaking off patrol to cover you.';
  pilot.encounterHail={id:contact.id+'-followup',speaker:name,text,systemId:world.systemId,
    expiresAt:simNow(worldRegions.get(world)??world)+20000};
}
