import {shipBoxes} from './ship-boxes.mjs';
import {hullBound} from './compound-sweep.mjs';
import {sceneSpeaker} from './departure-catch.mjs';

// A navigation proxy only: never change the real ship's combat, trade or
// boarding radius. Escort assistance needs clearance around the rendered hull
// and the follower, including large capital ships with long extremities.
export function missionNavigationEntity(entity,group,objectiveType,pilot={}){
  const proxy={...entity,group,radius:group==='targets'?150:45};
  if(objectiveType==='escort' && !entity.disabled && !entity.destroyed){
    proxy.kind='escort';
    proxy.radius=Math.max(180,hullBound(shipBoxes(entity))+hullBound(shipBoxes(pilot))+80);
  }
  return proxy;
}

export function missionNavigationDestination(plotted,mission){
  // Navigate to objective explicitly plots the merchant too. Keep the escort
  // clearance in that case, while unrelated manual courses retain priority.
  return plotted?.id===mission?.id && mission?.kind==='escort' ? mission : plotted || mission;
}

// A wait has a destination only when its primary objective has a position.
// A temporary optional waypoint can replace the top-level position.
// A step whose pilot is the bait (mission-lure.mjs) marks a hunter: the ship to stay in sight of.
export const passiveWait=row=>row?.objectiveType==='wait' && !row.targetId && !(row.navigationLabel?row.objectives?.[0]?.position:row.position);

export function missionNavigationObjective(current){
  // A scene waiting at a berth the pilot is away from is a place to go: the HUD waypoint and Navigate to objective route there.
  if(current?.objectiveType==='choice' && current.scene?.kind==='landing' && !current.scene.here && current.scene.systemId && current.scene.portId){
    const who=sceneSpeaker(current);
    return {id:current.runId,title:current.title,step:!who?.name?'A scene is waiting for your answer':who.channel==='message'?'A message from '+who.name+' is waiting':
      who.channel==='aboard'?who.name+' is aboard':current.scene.debrief?'Report to '+who.name:who.name+' is waiting for your answer',
      systemId:current.scene.systemId,siteId:current.scene.portId};
  }
  // `navigateFirst` of an optional goal gives even a bare wait a place to go: its label and its position are then on the view.
  const sideGoal=!!(current?.navigationLabel && (current.position || current.targetId));
  if(!current || current.objectiveType==='choice' || current.standBy || passiveWait(current) && !sideGoal)return;
  // A finished mission leads to its reward berth only while the credits wait there; once collected there is nowhere to go (owner 2026-12-05:
  // 2.2 showed "Reward collected" and the chart and HUD still pointed at it).
  if(current.objectiveType==='complete' && current.claimSummary?.credits?.paid)return;
  return {id:current.runId,title:current.title,step:typeof current.next==='string'?current.next:current.next?.text,
    systemId:current.systemId,siteId:current.siteId || (current.position && 'operation-'+current.runId),entityId:current.targetId,...(current.jumpTo&&{jumpTo:current.jumpTo})};
}
