import {admittedTargets,legalCandidates} from './space-law.mjs';
import {settleEncounterTransit} from './encounter-transit.mjs';
import {eliteMarksFor} from './elite-weapon-runtime.mjs';
import {eliteOreMark} from './elite-mage-tools.mjs';
import {eliteSurveyView,recordEliteGateWakes,stepEliteSurvey,surveyVisible} from './elite-survey-traits.mjs';
import {authorizedLocation,travelAuthorized} from './location-access.mjs';
import {evictClosedPatronSystems} from './patron-departure.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {observeBerth} from './port-intel.mjs';
import {legalView} from './space-law.mjs';
import {distressView} from './distress-rescue.mjs';
import {adjacentRescueDispatch,frontierContactView,launchFrontierEncounter,noteGateArrival} from './frontier-encounters.mjs';
import {liveMissionTraffic,pendingAuthoredFleetEncounter} from './encounter-locations.mjs';
import {callsHeld} from './story-quiet.mjs';
import {attachCustomsCheckpoint,customsArrival,tickCustomsCheckpoint} from './customs-checkpoint.mjs';
import {withdrawalGateActivity} from './gate-withdrawal.mjs';
import {beginStaging,cancelStaging,pilotCanFly,pilotGateReady,pilotReservedSystems,playerGateActivity,prepareGateStaging,tickPlayerJumps} from './gate-pilot-transit.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {campaignYear,shadowWarActive} from './campaign-era.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {planLanes} from './lane-plan.mjs';
import {patrolForecast} from './patrol-forecast.mjs';
import {systemProfiles} from './galaxy-sortie.mjs';
import {miningView} from './mining.mjs';
import {missionLaneExits,privateRoads,roadExits,roadsOnPath} from './mission-lanes.mjs';
import {addPilot, clearInput, createWorld, neighbors, snapshot, systemNames, tick,withinSiteRange} from './flight.mjs';
import {trafficContacts} from './flight-traffic.mjs';
import {commissionNpcRoutes,fleetGateActivity,transferFleetWaves} from './faction-fleet.mjs';
import {skipAllowed} from './hyperspace-lane.mjs';
import {canBillCrew,finishHireDay,tickHires} from './hired-crew.mjs';
import {tickMarketRecovery} from './commodity-market.mjs';
import {MILLI,ensureHyper,hyperView,inHyper,legMilli,requestDropOut,routeLengthMilli,worldsOf} from './hyperspace.mjs';
import {combatView} from './hyperspace-ambush.mjs';
import {laneSnapshotView,laneWorldOf} from './hyperspace-lane-world.mjs';
import {requestFollow,tripToFollow} from './hyperspace-wing.mjs';
import {deathReportView} from './damage-log.mjs';
import {duelOpponent} from './pilot-duels.mjs';
import {nuclearLaunchesFor} from './nuclear-launch-events.mjs';
import {describePilotFit} from './flight-content.mjs';

import {worldRegions as regions} from './world-region.mjs';
import {simNow} from './sim-random.mjs';
import {advanceEliteClock} from './elite-state.mjs';
import {bodyStrikeView} from './body-strike.mjs';
import {syncBrokenPlanet} from './broken-planet.mjs';
import {stepDebrisField} from './debris-harm.mjs';
import {stationEffectView} from './station-breakup.mjs';
import {stepCareer} from './pilot-career.mjs';
import {groundLookView} from './ground-look.mjs';
import {chargeBeamView} from './charge-beam.mjs';
import {missionSceneryView} from './mission-scenery.mjs';
import {battleView} from './fleet-battle.mjs';
import {battleIntel} from './battle-intel.mjs';
import {reportedClashSeconds,routeClashCanReserve} from './fleet-ops.mjs';
import {battleIntercept,currentBattleIntercept,releaseBattleIntercept,reserveBattleIntercept,settleBattleIntercept} from './route-battle-state.mjs';
import {battleCueFor} from './clash-aid.mjs';
import {interceptSeconds,stepBattleIntercept} from './route-intercept.mjs';
import {crippleView} from './mission-cripple.mjs';
import {scriptedStrikeView} from './scripted-strike.mjs';
import {fleetDeliveryView} from './fleet-transport.mjs';
import {portById} from './port-services.mjs';

export function createRegion() {
  const region=new Map();
  ensureHyper(region);
  for(const id of Object.keys(systemNames)){
    const world=createWorld(id);
    stampWorldWar(world,2258,{},false);
    registerRegionalWorld(region,world);
  }
  attachCustomsCheckpoint(region);
  commissionNpcRoutes(region,false,true);
  return region;
}

export function registerRegionalWorld(region,world) {
  region.set(world.systemId,world);
  regions.set(world,region);
  adjacentRescueDispatch.set(world,(pilot,random)=>{
    const available=gateRoutes(region,world,pilot,1).map(route=>region.get(route.destination)).filter(next=>
      next.gate && !next.tradeRestricted && !next.dockingClosed && !next.frontierEncounter &&
      !next.storyClash && !['live','abstract'].includes(next.clash?.phase) &&
      !liveMissionTraffic(next) && !pendingAuthoredFleetEncounter(next) &&
      !next.raiders?.some(ship=>ship.frontierEventId && !ship.disabled && !ship.destroyed));
    if(!available.length)return false;
    const source=available[Math.floor(random()*available.length)];
    const anchor={...gatePoint(source.gate,1450,300,0),yaw:gateYaw(source.gate,Math.PI/2)};
    const event=launchFrontierEncounter(source,anchor,'distress',random);
    if(!event)return false;
    event.relaySystem=world.systemId;
    for(const ship of source.raiders)if(event.attackerIds.includes(ship.id))ship.responseDelay+=55;
    return true;
  });
}

// The world that holds this pilot's record. A ship in hyperspace is still held by the world it left, so
// `locate` never means "the system the pilot is in". Ask `pilotPlace` for that.
// A pilot fighting a hyperspace ambush is held by that instance's temporary combat world (region.hyper.combat), which is
// not in the region map but is found here, so setInput, regionalState and every locate caller work unchanged.
export function locate(region,id) {
  return worldsOf(region).find(world=>world.pilots.has(id));
}

// Where a pilot is: in a system, or on a hyperspace lane between two of them.
export function pilotPlace(region,pilot) {
  if(!pilot)return null;
  if(inHyper(pilot)) {
    const instance=region.hyper?.instances?.[pilot.hyper.instance];
    if(!instance)return null;
    const node=pilot.hyper.node;
    return {kind:'hyper',instance:instance.id,near:instance.route[node],nextNode:instance.route[Math.min(node+1,instance.legs.length)],legIndex:Math.min(node,instance.legs.length-1)};
  }
  const world=locate(region,pilot.id);
  return world?{kind:'system',systemId:world.systemId}:null;
}
// The system id for "is the pilot in system X" questions: null while on a lane.
export const pilotSystemId=(region,pilot)=>{const place=pilotPlace(region,pilot);return place?.kind==='system'?place.systemId:null;};

export function joinRegion(region,id,name,fit) {
  addPilot(region.get('epsilon'),id,name,fit);
}

export {authorizedLocation} from './location-access.mjs';
// `roads`: private roads of somebody else that this pilot may take, as a wingmate behind the lead.
function seatRoutes(world,pilot,roads=[]) {
  const own=roadExits([...privateRoads(pilot.account),...roads],world.systemId);
  const publicRoutes=[...new Set([...neighbors[world.systemId] || [],...missionLaneExits(regions.get(world),pilot,world.systemId),...own])].map(destination=>({destination,name:systemNames[destination]}));
  return publicRoutes.concat((world.privateLinks || []).filter(link=>authorizedLocation(pilot.account,link.permit))
    .map(({destination,name})=>({destination,name})));
}
function gateRoutes(region,world,pilot,reach) {
  const seen=new Set([world.systemId]);
  const queue=[{world,path:[]}],results=[];
  for(const {world:node,path} of queue) {
    if(path.length>=reach)break;
    for(const route of seatRoutes(node,pilot)) {
      const next=region?.get(route.destination);
      if(seen.has(route.destination) || (region && (!next || !travelAuthorized(region.missionGraph,pilot.account,next.permit))))continue;
      seen.add(route.destination);
      const nextPath=[...path,route.destination];
      results.push({...route,hops:nextPath.length,path:nextPath});
      if(next)queue.push({world:next,path:nextPath});
    }
  }
  return results;
}

function laneRoutes(region,world,pilot,safer=false,stopAt) {
  const stances=safer&&patrolForecast(region,pilot.account);
  const exits=id=>seatRoutes(region.get(id),pilot).flatMap(({destination})=>{
    const next=region.get(destination);
    return next&&travelAuthorized(region.missionGraph,pilot.account,next.permit)?[destination]:[];
  });
  return planLanes(world.systemId,exits,safer?id=>stances[id]?.stance==='hostile':undefined,stopAt)
    .map(route=>({...route,name:systemNames[route.destination]||region.get(route.destination)?.name||route.destination}));
}

function scanTraffic(region,world,pilot,fit) {
  if(!fit.scanHops)return [];
  return gateRoutes(region,world,pilot,fit.scanHops).map(({destination:systemId,hops,name,path})=>{
    const local=region.get(systemId);
    const pilots=[...local.pilots.values()].filter(surveyVisible)
      .map(p=>({id:p.id,name:p.name,kind:'pilot'}));
    const traffic=trafficContacts(local).filter(surveyVisible);
    const raiders=local.targets.filter(c=>surveyVisible(c) && !c.plundered && (c.boardable || c.escortRaider))
      .map(({id,name})=>({id,name,kind:'raider'}));
    const contacts=[...pilots,...traffic,...raiders].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))
      .slice(0,fit.scanLimit).map(({name,kind})=>({name,kind}));
    return {systemId,hops,name,path,contacts};
  });
}

// Gate travel has no reach limit (hyperspace contract, answer 1): the drive buys time, not range.
function eligibleJump(world,pilot,destination) {
  return laneRoutes(regions.get(world),world,pilot).find(link=>link.destination===destination);
}

export function setWingJumpReady(world,id,ready) {
  const pilot=world?.pilots.get(id);
  if(pilot && !pilot.docked && !pilot.jump && typeof ready==='boolean')pilot.wingJumpReady=ready;
}

function readyWingmates(world,pilot,route,online) {
  const roads=roadsOnPath(pilot.account,[world.systemId,...route.path]);
  return [...world.pilots.values()].filter(peer=>
    peer!==pilot && online.has(peer.id) && peer.wingJumpReady && pilotGateReady(world,peer,withinSiteRange) &&
    (eligibleJump(world,peer,route.destination)?.path.join()===route.path.join() ||
      roads.length>0 && !!revalidatePath(regions.get(world),world,peer,{path:route.path,roads})));
}

export function wingJumpOptions(world,pilot,online) {
  if(!pilotGateReady(world,pilot,withinSiteRange))return {};
  return Object.fromEntries(gateRoutes(regions.get(world),world,pilot,1).map(route=>[
    route.destination,readyWingmates(world,pilot,courseRoute(world,pilot,route),online).length,
  ]));
}

// A requested jump no longer needs the pilot to be at the gate: the ship flies itself to a staging slot
// and jumps from there (gate-pilot-transit.mjs). Asking again for the destination it is already staging
// for confirms the jump. A request with cancel:true drops the course and any staging.
export function requestJump(world,id,request,wing) {
  const pilot=world?.pilots.get(id);
  if (!pilot || pilot.jump || pilot.hyper?.fight) return;
  if(request?.cancel===true){cancelCourse(world,id);return;}
  const destination=request?.destination;
  let route=eligibleJump(world,pilot,destination);
  if (!route) {
    pilot.jumpMessage='No authorised gate route to that system.';
    return;
  }
  if(!pilotCanFly(pilot)){pilot.jumpMessage='Launch before requesting a jump.';return;}
  const requestedRoute=route;
  route=courseRoute(world,pilot,route);
  const followsCourse=route!==requestedRoute;
  const existing=pilot.gateStage;
  if(existing && existing.destination===route.destination && request?.group!==true) {
    existing.armed=true;
    pilot.jumpMessage='Jump confirmed.';
    return;
  }
  const passengers=[pilot];
  if(request?.group===true) {
    if(!wing?.lead) {pilot.jumpMessage='Only the wing lead can initiate a wing jump.';return;}
    passengers.push(...readyWingmates(world,pilot,route,wing.online));
    if(passengers.length===1) {pilot.jumpMessage='No opted-in wingmates are ready for this route.';return;}
  }
  if(pilot.course && !followsCourse)pilot.course=null;
  cancelStaging(pilot);
  const roads=passengers.length>1?roadsOnPath(pilot.account,[world.systemId,...route.path]):[];
  beginStaging(world,passengers,route,{batch:world.systemId+':'+(++world.serial),armed:true,wing:passengers.length>1,roads});
}

const nameOf=(region,id)=>region?.get(id)?.name || systemNames[id] || id;

// Shortest gate route from this system, over the links this pilot may use. Server authoritative.
function planCourse(region,world,pilot,destination,safer=false) {
  if(!region?.get(destination))return null;
  const route=laneRoutes(region,world,pilot,safer,destination).find(link=>link.destination===destination);
  return route?[world.systemId,...route.path]:null;
}

function battleInterceptRoute(home,pilot,world,path){
  const eta=interceptSeconds(home,pilot,world,path);
  const canIntercept=!currentBattleIntercept(pilot,world)?.helm && !home.fullMomentum && !world.fullMomentum &&
    routeClashCanReserve(world) && eta<=reportedClashSeconds(world,world.clash);
  return {path,eta,canIntercept};
}

// Is every link of `rest` a gate link this pilot may use, starting from `world`?
function pathAllowed(region,world,pilot,rest) {
  let current=world;
  for(const id of rest) {
    const next=region.get(id);
    if(!next || !travelAuthorized(region.missionGraph,pilot.account,next.permit) || !seatRoutes(current,pilot).some(route=>route.destination===id))return false;
    current=next;
  }
  return true;
}

// The next transit of a course: the whole rest of the planned path, in one jump. Two or more hops fly through
// hyperspace and come out only at the destination; one hop is the instant gate swap.
function nextTransit(region,world,pilot) {
  const course=pilot.course;
  if(!course || !region)return;
  for(let attempt=0;attempt<2;attempt++) {
    let at=course.path.indexOf(world.systemId);
    if(at<0) {
      const path=planCourse(region,world,pilot,course.destination,course.safer);
      if(!path)return;
      course.path=path;at=0;
    }
    const rest=course.path.slice(at+1);
    if(!rest.length)return;
    if(pathAllowed(region,world,pilot,rest)) {
      const destination=rest.at(-1);
      return {destination,name:nameOf(region,destination),hops:rest.length,path:rest,lengthMilli:routeLengthMilli([world.systemId,...rest])};
    }
    course.path=[];
  }
}

// The chart exposes the next hop as a gate choice, while a plotted course travels the whole lane.
// Use the same resolved route for the advertised wing count and the eventual request.
function courseRoute(world,pilot,route) {
  const onward=pilot.course && nextTransit(regions.get(world),world,pilot);
  return onward && (route.destination===onward.path[0] || route.destination===onward.destination)?onward:route;
}

function startCourseStaging(region,world,pilot,{armed,auto}) {
  const route=nextTransit(region,world,pilot);
  if(!route) {
    pilot.course=null;
    pilot.jumpMessage='Course lost: no gate route onward from here.';
    return false;
  }
  return beginStaging(world,[pilot],route,{batch:world.systemId+':'+(++world.serial),armed,auto});
}

// One click: set the destination, plan the gate route and start flying to the first gate. The first jump
// still needs confirming (requestJump); later jumps follow the route until the pilot cancels or steers away.
export function plotCourse(world,id,request) {
  const pilot=world?.pilots.get(id),region=regions.get(world);
  if(!pilot || pilot.hyper?.fight)return false;
  const safer=request?.safer===true;
  const destination=request?.destination;
  if(typeof destination!=='string')return false;
  const intercept=request?.intercept===true;
  let path;
  if(intercept){
    const target=region?.get(destination);
    if(!target || target.tradeRestricted || target.dockingClosed || !travelAuthorized(region.missionGraph,pilot.account,target.permit))return false;
    // "Locate battle": the marker and the hold, with the helm left to the pilot.
    const claim=currentBattleIntercept(pilot,target);
    if(claim&&(claim.helm||request.manual===true))return true;
    if(request.manual===true){
      if(world!==target||pilot.course||pilot.gateStage||!battleCueFor(world,pilot))return false;
      reserveBattleIntercept(world,pilot,world,false);
      return true;
    }
    const planned=world===target||pilot.jump?null:planCourse(region,world,pilot,destination,safer);
    const plan=battleInterceptRoute(world,pilot,target,planned);
    if(!plan.canIntercept){pilot.jumpMessage='That battle report is no longer reachable.';return false;}
    path=plan.path;
    if(world===target || pilot.jump){
      if(!pilot.jump){
        pilot.course=null;
        cancelStaging(pilot);
      }
      reserveBattleIntercept(target,pilot,world);
      pilot.jumpMessage='Battle intercept plotted for '+nameOf(region,destination)+'.';
      return true;
    }
  }
  if(pilot.jump)return false;
  const sameCourse=pilot.course && destination===pilot.course.destination && !!pilot.course.safer===safer && (pilot.gateStage || pilot.course.engage);
  if(sameCourse){
    if(intercept)reserveBattleIntercept(region.get(destination),pilot,world);
    else releaseBattleIntercept(pilot);
    return true;
  }
  if(destination===world.systemId){pilot.jumpMessage='Already in '+nameOf(region,destination)+'.';return false;}
  path??=planCourse(region,world,pilot,destination,safer);
  if(!path){pilot.jumpMessage='No charted gate route to that system.';return false;}
  if(intercept)reserveBattleIntercept(region.get(destination),pilot,world);
  else releaseBattleIntercept(pilot);
  cancelStaging(pilot);
  pilot.course={destination,path,auto:true,engage:true,...(safer&&{safer})};
  pilot.jumpMessage='Course set for '+nameOf(region,destination)+'.';
  engageCourse(region,world,pilot);
  return true;
}

function engageCourse(region,world,pilot) {
  const course=pilot.course;
  if(!course?.engage || pilot.gateStage || !pilotCanFly(pilot))return;
  course.engage=false;
  // Setting a course is the whole instruction: fly to the gate and jump, for every hop.
  startCourseStaging(region,world,pilot,{armed:true,auto:true});
}

/**
 * Fly with a friend (the "hyperFollow" message): on a lane the ship goes to that pilot and stays beside them (hyperspace-wing.mjs); in a system it
 * takes the gate after a friend who has jumped from here, on the friend's own route, and flies to them once it is in hyperspace.
 */
export function flyWithWingmate(world,id,mateId) {
  const pilot=world?.pilots.get(id),region=regions.get(world);
  if(!pilot || !region)return false;
  if(inHyper(pilot)) {
    const instance=region.hyper?.instances?.[pilot.hyper.instance];
    return requestFollow(region,instance,pilot,mateId,laneWorldOf(instance));
  }
  if(pilot.jump)return false;
  const trip=tripToFollow(region,world.systemId,pilot,(a,b)=>duelOpponent(a)===b);
  if(!trip){pilot.jumpMessage='No friend has jumped from this gate.';return false;}
  if(pilot.course?.follow===trip.pilot.id && (pilot.gateStage || pilot.course.engage))return true;
  if(!pathAllowed(region,world,pilot,trip.route.slice(1))){pilot.jumpMessage=trip.pilot.name+' took a route that is closed to you.';return false;}
  releaseBattleIntercept(pilot);
  cancelStaging(pilot);
  const destination=trip.route.at(-1);
  pilot.course={destination,path:trip.route,auto:true,engage:true,follow:trip.pilot.id};
  pilot.jumpMessage='Following '+trip.pilot.name+' into hyperspace.';
  engageCourse(region,world,pilot);
  return true;
}

// In hyperspace the pilot may leave the lane at the next system: the transit ends there and the course ends with it.
export function dropOutOfHyperspace(world,id) {
  const pilot=world?.pilots.get(id),region=regions.get(world);
  if(!inHyper(pilot) || !region)return false;
  // In an ambush fight the way out is the fight (escape, win, next beacon): no drop-out request.
  if(pilot.hyper.fight){pilot.jumpMessage='No drop-out in a fight. Break contact or reach the next beacon.';return false;}
  const instance=region.hyper?.instances?.[pilot.hyper.instance];
  pilot.course=null;
  const drop=instance && requestDropOut(instance,pilot.hyper);
  if(!drop)return false;
  releaseBattleIntercept(pilot);
  pilot.jump.exit=drop.systemId;
  pilot.jumpMessage='Dropping out at '+nameOf(region,drop.systemId)+'.';
  return true;
}

// In hyperspace a pilot with a drive that carries hopSkips may skip the next system (Amendment A 20.11). The sim
// validates on its next tick; here only the request is recorded.
export function requestHopSkip(world,id) {
  const pilot=world?.pilots.get(id),region=regions.get(world);
  if(!inHyper(pilot) || !region || pilot.hyper.fight)return false;
  const instance=region.hyper?.instances?.[pilot.hyper.instance];
  if(!instance || !skipAllowed(instance,pilot.hyper))return false;
  pilot.hyperSkipRequested=true;
  return true;
}

// The nav beacon key on the lane: the sim launches one on its next tick when a launcher is fitted and a beacon is carried.
export function requestBeacon(world,id) {
  const pilot=world?.pilots.get(id),region=regions.get(world);
  if(!inHyper(pilot) || !region || pilot.hyper.fight || pilot.hyper.state!=='lane')return false;
  pilot.hyperBeaconRequested=true;
  return true;
}

// Shift+X on the lane: a blind exit to a random point of the route system nearest the last position on the beam. The sim does it on its next tick.
export function requestBlindExit(world,id) {
  const pilot=world?.pilots.get(id),region=regions.get(world);
  if(!inHyper(pilot) || !region || pilot.hyper.fight || pilot.hyper.state!=='lane')return false;
  pilot.hyperBlindRequested=true;
  return true;
}

export function cancelCourse(world,id) {
  const pilot=world?.pilots.get(id);
  // Cancelling during hyperspace means dropping out at the next system.
  if(inHyper(pilot))return dropOutOfHyperspace(world,id);
  if(!pilot || pilot.jump)return false;
  const claim=battleIntercept(pilot);
  if(claim)settleBattleIntercept(pilot,claim.world);
  const had=releaseBattleIntercept(pilot) || !!pilot.course || !!pilot.gateStage;
  pilot.course=null;
  cancelStaging(pilot,had?'Course cancelled.':'');
  return had;
}

function courseView(region,world,pilot) {
  const course=pilot.course;
  if(!course)return null;
  const next=nextTransit(region,world,pilot);
  const at=course.path.indexOf(world.systemId);
  const rest=at<0?[]:course.path.slice(at+1);
  const stage=pilot.gateStage;
  // `next` is the first gate on the route; the whole rest of the route is one transit.
  return {destination:course.destination,destinationName:nameOf(region,course.destination),...(course.safer&&{safer:true}),
    route:course.path.map(item=>({id:item,name:nameOf(region,item)})),
    next:next?{id:next.path[0],name:nameOf(region,next.path[0]),hops:next.hops}:null,
    jumpsRemaining:rest.length,auto:!!course.auto,
    lengthLu:next?next.lengthMilli/MILLI:null,
    state:pilot.jump?'transit':stage?(stage.staged?'staged':'approach'):'idle'};
}

function arrivedHook(region,world,pilot) {
  pilot.hireHold=false;
  recordEliteGateWakes(world,pilot);
  noteGateArrival(world,pilot);
  const course=pilot.course;
  if(!course)return;
  if(world.systemId===course.destination) {
    pilot.course=null;
    pilot.jumpMessage=currentBattleIntercept(pilot,world)?'Closing on the reported contact.':'Course complete · arrived in '+nameOf(region,world.systemId)+'.';
    return;
  }
  if(course.auto)startCourseStaging(region,world,pilot,{armed:true,auto:true});
}

function revalidatePath(region,world,pilot,jump) {
  let current=world;
  const stops=[];
  for(const id of jump.path) {
    const next=region.get(id);
    if(!next || !travelAuthorized(region.missionGraph,pilot.account,next.permit) || !seatRoutes(current,pilot,jump.roads).some(route=>route.destination===id))return;
    stops.push(next);current=next;
  }
  return stops.length?stops:undefined;
}

// Errors from one world's tick go to `region.onError(error,{systemId})` when the host sets it (the server can route it to its diagnostic log).
// Without a callback each distinct message is written to the console at most once a minute.
const regionErrorSeen=new Map();
// A world made after the region (a hyperspace site or ambush world): map it to the region and give it the host's adapters
// (region.worldHooks, for example the reward ledger's sealLoot). One failing hook stays local.
function registerWorld(region,world){
  regions.set(world,region);
  for(const hook of region.worldHooks ?? []){try{hook(world);}catch(error){reportRegionError(region,error,world.systemId);}}
}

function reportRegionError(region,error,systemId){
  if(typeof region.onError==='function'){try{region.onError(error,{systemId});}catch{}return;}
  const message=systemId+': '+(error?.stack??error?.message??String(error)),now=simNow(region),key=systemId+':'+(error?.message??String(error));
  if(now-(regionErrorSeen.get(key)??-Infinity)<60000)return;
  if(regionErrorSeen.size>200)regionErrorSeen.clear();
  regionErrorSeen.set(key,now);
  console.error('tickRegion error in '+message);
}
// Measurement focus (opt-in: region.measureFocus=true, set only by the mission measurement tools in mission-combat-flight.mjs and
// mission-measure.mjs; the live server never sets it). The systems that can touch a measured fight stay fully ticked: every system with a
// pilot in it (docked, flying or charging a jump), every gate a jump holds (pilotReservedSystems, the same rule that blocks fleet gates),
// every destination a pilot is heading for from the moment it asks (staging, jump, hyperspace exit, plotted course), and every system an
// active mission run refers to: its groups, and for the current node and each node one step on (their entry spawns, transits such as a
// ward gate hop, and arrival happen at node entry) the objective systems, the arrival system and the systems of the entry effects.
// A skipped system keeps its clock (world.tick and the elite clock) and nothing else: when it wakes, its ships stand where they were when
// it fell asleep and its tick-keyed timers (traffic spawns, memories) read the real elapsed time, as after a quiet stretch.
export function focusSystems(region) {
  const awake=new Set(pilotReservedSystems(region));
  const add=id=>{if(typeof id==='string')awake.add(id);};
  for(const world of region.values())for(const pilot of world.pilots.values()) {
    add(world.systemId);
    add(pilot.gateStage?.destination);add(pilot.jump?.destination);add(pilot.jump?.exit);add(pilot.course?.destination);
  }
  const objectiveSystems=objective=>{if(!objective)return;add(objective.systemId);for(const child of objective.objectives ?? [])objectiveSystems(child);};
  const nodeSystems=node=>{if(!node)return;objectiveSystems(node.objective);add(node.enterOnArrival);for(const effect of node.enter ?? [])add(effect?.systemId);};
  for(const run of region.missionGraph?.runs ?? []) {
    if(run?.stage!=='active')continue;
    for(const group of Object.values(run.groups ?? {}))add(group?.systemId);
    const nodes=run.definitionSnapshot?.nodes ?? {},node=nodes[run.node];
    nodeSystems(node);
    for(const next of [node?.onSuccess,node?.onFailure,...(node?.branches ?? []).map(item=>item?.next),...(node?.choices ?? []).map(item=>item?.next)])nodeSystems(nodes[next]);
  }
  return awake;
}
/** note(system, part), optional: called as each part of a system's step ends, for a host that times them (apps/server/diag-log.mjs). */
export function tickRegion(region,dt,{note}={}) {
  if (!Number.isFinite(dt) || dt<=0 || dt>1) return;
  const shadowWar=shadowWarActive(region);
  if(region.npcWarPhase!==shadowWar){
    commissionNpcRoutes(region,shadowWar);
    region.npcWarPhase=shadowWar;
  }
  tickCustomsCheckpoint(region.get('epsilon'),dt);
  // Remember who was on duty when this step began. Landing and completed hops
  // take priority over the clock if two duty triggers happen in one step.
  const dutyPilots=new Map();
  for(const world of worldsOf(region))for(const pilot of world.pilots.values()){
    if(canBillCrew(world,pilot))dutyPilots.set(pilot,{docked:pilot.docked,phase:pilot.jump?.phase});
  }
  const requested=pilotReservedSystems(region,true);
  const awake=region.measureFocus===true?focusSystems(region):null;
  for (const world of region.values()) {
    // One failing system must not stop the others (SIM-1): report it and go on to the next world.
    try{
      world.shadowWar=shadowWar;
      tickMarketRecovery(world,dt);
      stampWorldWar(world,campaignYear(region),region.missionGraph?.flags ?? {},shadowWar);
      world.fleetGateBlocked=requested.has(world.systemId) || !!withdrawalGateActivity(world);
      // Under measurement focus a system nobody is in or heading for only keeps its clock: no traffic, fleets, asteroids or collisions.
      if(awake && !awake.has(world.systemId)){world.tick++;advanceEliteClock(world,dt);continue;}
      for(const pilot of world.pilots.values())if(pilot.course?.engage)engageCourse(region,world,pilot);
      prepareGateStaging(region,world,{resolvePath:revalidatePath,dt});
      for(const pilot of world.pilots.values())stepBattleIntercept(world,pilot,dt);
      note?.(world.systemId,'upkeep');
      syncBrokenPlanet(region,world);
      tick(world,dt,note&&(part=>note(world.systemId,part)));
      stepDebrisField(world);
      if(!region.trainingReplay)stepCareer(world.pilots.values(),dt,region.missionGraph?.year);
      for(const pilot of world.pilots.values()){
        observeBerth(world,pilot);
        if(pilot.account.encounterTransit)settleEncounterTransit(world,pilot);
        stepEliteSurvey(world,pilot,dt);
      }
    }catch(error){reportRegionError(region,error,world.systemId);}
    note?.(world.systemId,'upkeep');
  }
  const authorityPhase=(region.values().next().value?.belligerents??[]).filter(row=>row.kind==='occupation').map(row=>row.id).join('|');
  if(region.npcAuthorityPhase!==authorityPhase){commissionNpcRoutes(region,shadowWar);region.npcAuthorityPhase=authorityPhase;}
  // No queue: fleets never make a player wait; they wait for the player (fleetGateBlocked above). A wave already crossing does not
  // hold an arriving pilot either (owner 2026-12-04, "jump in with priority"): the pilot comes out at once in a free gate lane.
  tickPlayerJumps(region,dt,{
    resolvePath:revalidatePath,clearInput,customsArrival,systemNames,arrived:arrivedHook,registerCombat:world=>registerWorld(region,world),
    completedHop:(world,pilot)=>{
      dutyPilots.delete(pilot);
      try{finishHireDay(world,pilot);}catch(error){reportRegionError(region,error,world.systemId);}
    }});
  // The homeworld roads close when the ancients leave: a pilot still inside (or loaded there from a save) is berthed at the road's public origin.
  try{evictClosedPatronSystems(region);}catch(error){reportRegionError(region,error,'patron-departure');}
  for(const world of worldsOf(region))for(const pilot of world.pilots.values()){
    const start=dutyPilots.get(pilot);
    if(!dutyPilots.delete(pilot) || (start.docked && !pilot.docked) ||
      (start.phase && !pilot.jump) || (start.phase==='hyperspace' && pilot.jump.phase==='arriving'))continue;
    try{tickHires(world,pilot,dt);}catch(error){reportRegionError(region,error,world.systemId);}
  }
  const reserved=pilotReservedSystems(region);
  transferFleetWaves(region,world=>reserved.has(world.systemId) || !!withdrawalGateActivity(world));
  note?.('between systems','travel');
}

// A pilot on a hyperspace lane flies like in normal space: the snapshot is the snapshot of an empty flight space in the lane frame,
// with the pilot's own entry carrying the pose, velocity and flight outputs of the ship flown on the lane (hyperspace-lane.mjs).
// The pilot's `jump` stays on the entry (the pilot is not in a system) and `laneFlight` tells the client to fly and predict it.
const laneShipFields=['x','y','z','yaw','pitch','roll','vx','vy','vz','speed','yawCommand','pitchCommand','rollVelocity','rollJet','maneuver','drivePlume','longitudinalThrust','thrustLimit','throttle','brake','engineDrawJ'];
function laneFlightState(state,pilot,view) {
  const member=pilot?.hyper,ship=member?.ship;
  if(!ship || member.fight || pilot.jump?.phase!=='hyperspace')return;
  // The other pilots on the lane come from the lane world (below), in the same lane frame as this ship; pilots left in the home system are not here.
  state.pilots=state.pilots.filter(entry=>entry.id===pilot.id).map(entry=>{
    // The pilot flies like in normal space, so it has no `jump` here (every client "not flying" gate reads it); the transit record
    // goes in hyper.transit (below).
    const own={...entry,jump:null,laneFlight:true,laneAuto:!!member.skip,hyperControl:member.skip?'skip':'flight'};
    for(const key of laneShipFields)if(ship[key]!==undefined)own[key]=Array.isArray(ship[key])?[...ship[key]]:ship[key];
    own.spin=ship.spin && [...ship.spin];
    return own;
  }).concat((view?.pilots ?? []).map(entry=>({...entry,jump:null})));
  // The ships, shots and impacts come from the instance's lane world (hyperspace-lane-world.mjs): the loot sites' wrecks and guards.
  // The lane world counts its own ticks from the trip's start, while the snapshot carries the home world's tick: impact ticks are shifted into
  // the home count, or the client reads every blast as hours old and drops it unplayed (owner 2026-12-05: ships "still not exploding").
  const shift=Number.isFinite(view?.tick) && Number.isFinite(state.tick)?state.tick-view.tick:0;
  const rebase=hit=>shift?{...hit,...(Number.isFinite(hit.tick) && {tick:hit.tick+shift}),...(Number.isFinite(hit.detonateTick) && {detonateTick:hit.detonateTick+shift})}:hit;
  Object.assign(state,{traffic:view?.traffic ?? [],targets:view?.targets ?? [],shots:view?.shots ?? [],impacts:(view?.impacts ?? []).map(rebase),sites:[]});
}

// Friendly-pilot roster (owner 2026-11-29): every other human pilot is a friend of the recipient unless hostile to it (an active duel
// or a pending duel offer between the two). Hostile pilots are left out, so the client never learns where they are beyond its
// normal sensor contacts. Position is given only for pilots flying in the recipient's own system. Nothing here is saved.
export function pilotRoster(region,id) {
  const home=worldsOf(region).find(world=>world.pilots.has(id)),me=home?.pilots.get(id);
  if(!me)return [];
  const hostile=duelOpponent(me),roster=[];
  for(const world of worldsOf(region)) for(const p of world.pilots.values()) {
    if(p===me || p===hostile)continue;
    const shipName=describePilotFit(p)?.hull?.name ?? 'Pilot ship';
    const seen=authorizedLocation(me.account,world.permit);
    const entry={id:p.id,name:p.name,ship:shipName};
    const lane=inHyper(p) || p.jump?.phase==='hyperspace';
    if(lane) {
      const instance=region.hyper?.instances?.[p.hyper?.instance];
      const destination=instance?.route?.at(-1) ?? p.jump?.destination;
      Object.assign(entry,{status:'hyperspace',systemId:null,destination:destination ?? null,destinationName:destination ? nameOf(region,destination) : null,
        ...(instance && instance.route[0]===home.systemId && !me.jump && !inHyper(me) && {canFollow:true})});
    } else {
      const systemId=seen && world.systemId ? world.systemId : null;
      if(p.docked) {
        const site=world.sites?.find(item=>item.id===p.portId);
        Object.assign(entry,{status:'docked',systemId,portId:p.portId ?? null,portName:site?.name ?? p.portId ?? null});
      } else Object.assign(entry,{status:'flight',systemId});
      if(world===home && !p.docked)Object.assign(entry,{sameSystem:true,x:Math.round(p.x),y:Math.round(p.y),z:Math.round(p.z)});
    }
    roster.push(entry);
  }
  return roster;
}

export function regionalState(region,id) {
  const world=locate(region,id);
  if (!world) return null;
  const state=snapshot(world);
  if (world.customsBusySeconds) state.sites=state.sites.map(site=>site.id==='customs-reader'?
    {...site,name:'Epsilon customs checkpoint · inspecting a ship'}:site);
  const pilot=world.pilots.get(id);
  state.nuclearLaunches=nuclearLaunchesFor(world,pilot);
  const eliteMarks=pilot ? eliteMarksFor(world,pilot,legalCandidates(world,admittedTargets(world,pilot)).map((ship)=>ship.id)) : [];
  if(eliteMarks.length)state.marks=[...(state.marks ?? []),...eliteMarks];
  const laneFlown=!!pilot?.hyper?.ship && !pilot.hyper.fight && pilot.jump?.phase==='hyperspace';
  laneFlightState(state,pilot,laneFlown?laneSnapshotView(region,world,pilot):null);
  const fit=resolvePilotLoadout(pilot);
  const mining=miningView(world,pilot),oreMark=eliteOreMark(world,pilot);
  const party=[];
  for(const ship of state.pilots) {
    delete ship.account.relationships;
    delete ship.account.portIntel;
    delete ship.account.portIntelRevision;
    if(ship.account.rewardLedger){
      if(ship.id===id)ship.account.pendingLoot=ship.account.rewardLedger.pending.map(({destination,title})=>{
        for(const sector of region.values()){
          if(!authorizedLocation(pilot.account,sector.permit))continue;
          const port=sector.sites.find(site=>site.id===destination && site.kind==='port');
          if(port)return {destination,title,portName:port.name,systemId:sector.systemId};
        }
        return {destination,title};
      });
      delete ship.account.rewardLedger;
    }
  }
  for (const local of worldsOf(region)) for (const member of local.pilots.values()) {
    party.push({id:member.id,name:member.name,systemId:authorizedLocation(pilot.account,local.permit) && !inHyper(member)?local.systemId:null});
  }
  const privatePort=world.privatePort;
  const portDirectory=[];
  if(privatePort && authorizedLocation(pilot.account,world.permit)) {
    const atBerth=pilot.docked && pilot.portId===privatePort.id;
    portDirectory.push(atBerth ? privatePort : {...privatePort,services:{}});
  }
  // The listed routes are the gates of this system. Farther systems are reached by plotting a course.
  const routes=gateRoutes(region,world,pilot,1).map(route=>({...route,lengthMilli:legMilli(world.systemId,route.destination)}));
  const nearbyDistress=[];
  if(!pilot.docked && !pilot.trainingRecoverySeconds && !pilot.disabled && !callsHeld(world,pilot)){
    for(const route of routes.filter(route=>route.hops===1)){
      const event=region.get(route.destination)?.frontierEncounter;
      if(event?.type!=='distress' || event.rescue?.stage!=='under-fire')continue;
      nearbyDistress.push({id:event.id,freighterId:event.freighterId,name:event.rescue.shipName,
        systemId:route.destination,systemName:route.name});
    }
  }
  // hyper.combat is the ambush flag for the client (docs/reviews/hyperspace-h2-architecture.md section 8). In a fight the pilot
  // has no `jump` (flight rules) and the snapshot keeps it that way, so every client gate that means "not flying" (boarding,
  // loot, warnings, hails) works as in normal space. The stored transit record goes only in `hyper.transit`.
  const hyper=hyperView(region,pilot,item=>nameOf(region,item));
  if(hyper)hyper.combat=combatView(region,pilot);
  const fightJump=pilot.hyper?.fight?.jump ?? (laneFlown?pilot.jump:null);
  if(hyper && fightJump)hyper.transit={remaining:fightJump.remaining,phase:fightJump.phase,side:fightJump.side};
  if(fightJump)for(const ship of state.pilots) {
    const fight=world.pilots.get(ship.id)?.hyper?.fight;
    if(!fight)continue;
    Object.assign(ship,{combatFlight:true,laneAuto:!!fight.passing,hyperControl:fight.passing?'auto':'combat'});
  }
  const rescue=distressView(world,pilot,{direct:true});
  const survey=eliteSurveyView(world,pilot);
  const interceptStage=battleIntercept(pilot)?.stage;
  if(interceptStage&&!pilot.jump&&!pilot.docked){
    const own=state.pilots.find(ship=>ship.id===pilot.id);
    if(own)own.interceptStage={target:interceptStage.target,obstacles:interceptStage.obstacles,detour:interceptStage.detour};
  }
  let interceptRoutes;
  const interceptView=target=>{
    if(target===world||pilot.jump)return battleInterceptRoute(world,pilot,target,null);
    interceptRoutes??=new Map(laneRoutes(region,world,pilot).map(route=>[route.destination,[world.systemId,...route.path]]));
    return battleInterceptRoute(world,pilot,target,interceptRoutes.get(target.systemId));
  };
  return {...state,...bodyStrikeView(region,world,pilot),...stationEffectView(region,world,pilot),...groundLookView(region,world),...chargeBeamView(region,world,pilot),...missionSceneryView(region,world,pilot),distress:rescue?.broadcast?rescue:null,...(rescue && !rescue.broadcast && {distressChannel:rescue}),
    ...battleView(region,world,pilot),...crippleView(region,world,pilot),...scriptedStrikeView(region,world,pilot),nearbyDistress,frontierContact:frontierContactView(world,pilot),
    gateActivity:playerGateActivity(world,region) ?? withdrawalGateActivity(world) ?? fleetGateActivity(world),
    // The death report goes out only while the ship is disabled or destroyed.
    deathReport:(pilot.disabled || pilot.trainingRecoverySeconds>0) ? deathReportView(pilot) : null,
    law:legalView(world,pilot),mining:oreMark ? {...mining,prospect:oreMark} : mining,systemId:world.systemId,systemName:hyper?.header ?? (world.name || systemNames[world.systemId]),systemProfile:world.profile || systemProfiles[world.systemId],portDirectory,party,jump:pilot.jump && !laneFlown ? {destination:pilot.jump.destination,phase:pilot.jump.phase,remaining:pilot.jump.remaining} : null,
    wingJumpReady:!!pilot.wingJumpReady,jumpMessage:pilot.jumpMessage ?? '',course:courseView(region,world,pilot),
    hyper,battleIntel:battleIntel(region,pilot,world,routes,hyper,interceptView),
    fleetDelivery:fleetDeliveryView(region,portById,world,pilot),
    routes,scannerHops:fit.scanHops,shipIntel:scanTraffic(region,world,pilot,fit),
    ...(survey.gateWakes&&{gateWakes:survey.gateWakes}),...(survey.parallaxEstimate&&{parallaxEstimate:survey.parallaxEstimate}),
    // A ship on a hyperspace lane is not in this system: only its own pilot sees it.
    pilots:state.pilots.filter(ship=>ship.id===id || ship.jump?.phase!=='hyperspace').map(ship=>{if (ship.id!==id) delete ship.account;return ship;})};
}


