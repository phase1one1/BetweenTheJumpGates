// Which marks the flight screen shows, and which one owns the bearing line.
// Pure: main.js draws from this, and the playtest harness (tools/playtest) reads the same marks a player sees.
import {findNavigationContact,missionNavigationEntity,missionNavigationDestination} from './mission-navigation.mjs';
import {hyperTransmissionTarget} from './hyper-site-nav.mjs';
import {interactionPoint} from '../../packages/sim/site-range.mjs';
import {wayRound,worldBodies} from '../../packages/sim/planet-flight.mjs';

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

// The place of a timed hold is reached while the pilot is inside its radius: the readout says how long and how far it is to the edge
// (mission-observe.mjs), and a marker would only turn a pilot who overshot away from what he came to see. Outside it the marker is back.
function holdReached(step,pilot,focus){
  const hold=step?.scans?.find(row=>row.kind==='hold'&&row.radius>0);
  if(!hold||!pilot||!step.position||focus?.entityId||focus?.siteId!=='operation-'+step.runId)return false;
  // A goal of its own at some other place, or a standoff that happens to run beside it, keeps its marker.
  if(!step.objectives?.some(row=>row.objectiveType==='wait'&&row.position?.every((value,axis)=>value===step.position[axis])))return false;
  return Math.hypot(pilot.x-step.position[0],pilot.y-step.position[1],pilot.z-step.position[2])<=hold.radius;
}

// While a planet stands in the way, the mission's mark leads round its edge. The ship or place itself takes the mark again once the way to it is clear.
function roundPlanet(target,state,systemId,pilot){
  const way=target&&pilot&&wayRound(pilot,target,worldBodies({systemId,combatSpace:state.combatSpace,hyper:state.hyper}));
  return way?{...way,id:'way-round',kind:'mission',radius:100,name:'Round the planet · '+target.name,objectiveLabel:'Round the planet · '+(target.objectiveLabel??target.name)}:target;
}

// `focus` is the mission's navigation objective, `hop` the next system towards it, `plotted` the pilot's own waypoint.
// `lane` is the snapshot to read the open-lane marker from, only while on the lane.
// `chosen` is what the pilot or the mission picked, before the default port or a battle takes the bearing.
// `reached`: the pilot is inside the place he has to hold, which therefore has no mark.
// `gateMark`: the gate out, marked beside a ship to fight when the step can also be finished by leaving.
export function flightMarks({state,systemId,pilot,sites,focus,hop,plotted,lane}){
  const step=state.missionSystem?.active,reached=!lane&&focus?.systemId===systemId&&holdReached(step,pilot,focus);
  let missionTarget;
  if(focus?.systemId===systemId){
    const target=findNavigationContact(state,focus.entityId);
    if(target)missionTarget=missionNavigationEntity(target.entity,target.group,state.missionSystem?.active?.objectiveType,pilot);
    if(!reached)missionTarget??=sites.find(site=>site.id===focus.siteId);
  }else if(hop)missionTarget=state.sites.find(site=>site.kind==='gate');
  const gate=hop && !lane && missionTarget?.missionRole==='target' && focus?.systemId===systemId && state.sites.find(site=>site.kind==='gate');
  const gateMark=gate?{...interactionPoint(gate),objectiveLabel:'Gate to '+(step?.objectives?.find(row=>row.systemId===hop && row.place)?.place ?? state.routes.find(route=>route.destination===hop)?.name)}:undefined;
  // A ship to fight keeps its own name when the step can also be finished through a gate; the gate itself says where it leads.
  if(missionTarget)missionTarget={...missionTarget,objectiveLabel:hop&&missionTarget.missionRole!=='target'?'Gate to '+state.routes.find(route=>route.destination===hop)?.name:missionTarget.name};
  // The one green marker on the open lane: the sim's hyper.transmission (hyper-site-nav.mjs), drawn like any objective.
  if(lane)missionTarget=hyperTransmissionTarget(lane) ?? missionTarget;
  let chosen=missionNavigationDestination(plotted,missionTarget);
  if(!lane){const straight=missionTarget;missionTarget=roundPlanet(straight,state,systemId,pilot);if(chosen===straight)chosen=missionTarget;}
  // A running mission step with no place of its own shows none: an ordinary port would read as the way to go.
  const standBy=reached || !!step && step.joined!==false && step.status==='active' && !focus;
  let destination=chosen || (standBy?undefined:state.sites[0]);
  if(destination)destination=interactionPoint(destination);
  if(missionTarget)missionTarget=interactionPoint(missionTarget);
  // The battle cue owns the bearing during an intercept. A default port marker would direct the pilot away from the plotted formation.
  const {intercept,cue}=battleMark(state,systemId,pilot);
  const toBattle=!!cue && !!(intercept || cue.tracked&&!chosen);
  if(toBattle)destination={...cue,name:'Battle intercept'};
  return {missionTarget,gateMark,destination,toBattle,chosen,reached};
}
