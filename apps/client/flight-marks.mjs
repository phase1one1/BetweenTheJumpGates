// Which marks the flight screen shows, and which one owns the bearing line.
// Pure: main.js draws from this, and the playtest harness (tools/playtest) reads the same marks a player sees.
import {findNavigationContact,missionNavigationEntity,missionNavigationDestination} from './mission-navigation.mjs';
import {hyperTransmissionTarget} from './hyper-site-nav.mjs';
import {interactionPoint} from '../../packages/sim/site-range.mjs';

// The battle marker: the server's cue, or the formation an intercept course flies to. `followed`: it stays up with no time limit.
export function battleMark(state,systemId,pilot){
  const intercept=pilot?.interceptStage;
  const cue=state.battleCue ?? (intercept && {id:'intercept:'+systemId,...intercept.target,members:[]});
  return {intercept,cue,followed:!!(intercept||cue?.tracked)};
}

// A mission step at a bare position is a place of its own.
export function operationSite(operation,systemId){
  if(!operation?.position || operation.systemId!==systemId || operation.siteId || operation.targetId)return;
  const [x,y,z]=operation.position;
  return {id:'operation-'+operation.runId,name:operation.navigationLabel || operation.placeName || operation.nodeTitle || operation.title,x,y,z,radius:100,kind:'mission'};
}

// `focus` is the mission's navigation objective, `hop` the next system towards it, `plotted` the pilot's own waypoint.
// `lane` is the snapshot to read the open-lane marker from, only while on the lane.
// `chosen` is what the pilot or the mission picked, before the default port or a battle takes the bearing.
export function flightMarks({state,systemId,pilot,sites,focus,hop,plotted,lane}){
  let missionTarget;
  if(focus?.systemId===systemId){
    const target=findNavigationContact(state,focus.entityId);
    if(target)missionTarget=missionNavigationEntity(target.entity,target.group,state.missionSystem?.active?.objectiveType,pilot);
    missionTarget??=sites.find(site=>site.id===focus.siteId);
  }else if(hop)missionTarget=state.sites.find(site=>site.kind==='gate');
  if(missionTarget)missionTarget={...missionTarget,objectiveLabel:hop?'Gate to '+state.routes.find(route=>route.destination===hop)?.name:missionTarget.name};
  // The one green marker on the open lane: the sim's hyper.transmission (hyper-site-nav.mjs), drawn like any objective.
  if(lane)missionTarget=hyperTransmissionTarget(lane) ?? missionTarget;
  const chosen=missionNavigationDestination(plotted,missionTarget);
  let destination=chosen || state.sites[0];
  if(destination)destination=interactionPoint(destination);
  if(missionTarget)missionTarget=interactionPoint(missionTarget);
  // The battle cue owns the bearing during an intercept. A default port marker would direct the pilot away from the plotted formation.
  const {intercept,cue}=battleMark(state,systemId,pilot);
  const toBattle=!!cue && !!(intercept || cue.tracked&&!chosen);
  if(toBattle)destination={...cue,name:'Battle intercept'};
  return {missionTarget,destination,toBattle,chosen};
}
