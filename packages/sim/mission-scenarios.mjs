import {driftCrippled,stepCrippleBeams,syncWardStrain,wardSpec} from './mission-cripple.mjs';
import {simNow} from './sim-random.mjs';
import {collisionCourse} from './mission-contact-effects.mjs';
import {stepScriptedStrikes,scriptedMoving} from './scripted-strike.mjs';
import {holdForWing} from './mission-carriers.mjs';
import {clearBay} from './carrier-deck.mjs';
import {stepCarrierWings} from './mission-effects.mjs';
import {stepSharedDepartures} from './mission-shared-point.mjs';
import {isEscortWard} from './escort-ward.mjs';
import {assignTarget,choosePilot,circleDowned,eligiblePilot,eligibleShip,engageFleet,fleetTargets,hostileSight,missionGroupAlert,moveOrderedCombat,wingTarget} from './mission-engagement.mjs';
import {fleetFits,fleetGateBusy} from './faction-fleet.mjs';
import {hasOwnJumpPoint} from './mission-transit.mjs';
import {locate,pilotSystemId} from './regional.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {behaviourSpeed,flyToward,npcLimits,slewFacing,steerVelocity,watchNearest} from './npc-performance.mjs';
import {buildingLost} from './ground-building.mjs';
import {keepOutOfPlanet,worldBodies} from './planet-flight.mjs';
import {isFighterClass} from './npc-strafe.mjs';
import {shroudPull} from './mission-shroud.mjs';
import {pilotsOnly} from './named-killer.mjs';
import {BREAK_OFF_HULL_FRACTION,MISSION_ESCAPE_RADIUS,assistMissionSide,missionSide,noteContractSide,noteMissionSide,sensorRange} from './npc-engagement.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {assignWingRoles,pilotHits,provokedPilot} from './npc-wing.mjs';
import {isCapitalHull} from './capital-hulls.mjs';
import {activeFleetContacts} from './faction-fleet.mjs';
import {rememberOutcome} from './mission-outcomes.mjs';
import {routeAccel,routePace} from './route-pace.mjs';
import {ESCORT_RANGE,pendingStop,reportWard,stepWardStop,wardGroupState,wardMates} from './ward-report.mjs';
import {stepTow} from './ward-tow.mjs';
import {cancelWardGateRun,firstGateArrival,gateApproachGoal,startGateArrival,startWardGateRun,stepWardArrival,stepWardGateRun} from './ward-gate.mjs';
import {canOpenRetirementPoint,receivingVisitors,retireGroupShips,retireShip,recoveryTarget,retireThroughGate,returnPort,returnToBerth,returnToCarrier} from './mission-retirement.mjs';
import {exitWaypoint} from './fleet-clearance.mjs';
import {gateChargeSweep} from './jump-timing.mjs';
import {withdrawalGateActivity} from './gate-withdrawal.mjs';
import {approachDepth,holdingSpot,inThroat,pilotOnApproach} from './gate-lane.mjs';
import {beginJumpOut,stepMissionVortex,markMissionDeparted} from './jump-fx.mjs';
import {shouldJumpOut} from './mission-withdraw.mjs';
import {heldForWing} from './mission-defense.mjs';
import {gridTarget,isGridSatellite} from './grid-satellite.mjs';
import {aimedOrder,orderReady,stepAimedFire,stepBombard,stepStationFire,stationTargetsLeft} from './station-combat.mjs';
import {detectionRange,detectorObjective,leafObjectives,PURSUIT_START_FACTOR,PURSUIT_STOP_FACTOR,PURSUIT_SPEED,PURSUIT_TURN,PURSUIT_SECONDS,PURSUIT_COOLDOWN,PURSUIT_STANDOFF,PURSUIT_NOTICE,SEARCH_STANDOFF_FACTOR} from './mission-detection.mjs';
import {coverOf} from './mission-cover.mjs';
import {sweepOf,sweepStation} from './mission-sweep.mjs';
import {flightLinesIn} from './mission-step-rules.mjs';
import {missionPilotKey,missionPilots,findMissionEntities,missionTrafficIndex} from './mission-entities.mjs';
const SWEEP_CLOSE=1.5;// share of the gap to its station that a sweeping scanner closes in a second
export {markMissionDeparted};
export {missionPilotKey,missionPilots,proximityAnchor,findMissionEntities,migratePendingEscortGrace,cargoPickupLocation,cargoPickupPilot,landCargo,trackCargo,restoreCargo} from './mission-entities.mjs';
export {applyMissionEffect} from './mission-effects.mjs';
// An attacker bound to a ward that a pilot hits, from any range, turns on that pilot for ESCORT_PROVOKE_SECONDS (owner 2026-12-19). A capital
// or anchored ship on ward duty leaves it only for a shooter within CAPITAL_PROVOKE_RANGE. (reactToAttack ignores mission raiders, and this function
// rewrote their target every tick, so shooting them used to change nothing.) An idle wing provokes nothing.
export const ESCORT_ARRIVAL_RANGE=2000;
const MISSION_ATTACKER_SPEED=90;
const CAPITAL_PROVOKE_RANGE=1500,ESCORT_PROVOKE_SECONDS=10;
// Escort wards (owner bug 2026-11-28: wards sat at their spawn until the player happened to fly over, and froze mid-route when the player
// chased a raider away). One rule for every non-hostile routed mission ship: it waits at its spawn until a wing pilot first comes within
// ESCORT_RANGE ("joined"), then flies its route without stopping: full speed with a wing pilot inside ESCORT_RANGE, half speed with the
// wing farther away, and stopped only when no wing pilot is flying in its system. The same range counts as the witness at the destination.
// A route may name a stop on the way (route.stop). What the ward says and shows is in ward-report.mjs.
export {isEscortWard};
export {ESCORT_RANGE,escortWardLine,wardStateOf} from './ward-report.mjs';
const wingFlying=(region,world,pilot)=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===world.systemId;
// Support ships stop firing at a foe below the floor so the wing gets the kill.
export const SUPPORT_FINISH_FLOOR=.35;
const fullHealth=ship=>(ship.maxHull??ship.hull)+(ship.maxArmor??ship.armor??0)+(ship.maxShield??ship.shield??0);
const supportMayEngage=target=>(target.hull+(target.armor??0)+(target.shield??0))>SUPPORT_FINISH_FLOOR*fullHealth(target);
// The customs scanner watching this run's undeclared cargo: its detector objective on the current node, the carrier and the
// effective scan range. Null for any other ship, or once the cargo is registered, detected or the carrier is gone.
function scannerWatch(region,run,ship){
  if(ship.missionRole!=='avoid')return null;
  const node=run.definitionSnapshot?.nodes[run.node],item=node&&detectorObjective(node.objective,ship.missionGroup);
  if(!item)return null;
  const key=run.cargo[item.cargo]?.carrier,carrier=missionPilots(region,run).find(pilot=>missionPilotKey(pilot)===key),held=carrier?.account.missionCargo;
  if(!held||held.registered||held.detected)return null;
  const cover=coverOf(region,run,item.cover,carrier,locate(region,carrier.id));
  return {carrier,range:detectionRange(region,item,run.groups[item.detectorGroup]?.systemId),startFactor:item.pursuitStartFactor??PURSUIT_START_FACTOR,
    immediate:!!item.pursueOnActivation,waits:Number.isFinite(item.pursueOnActivation)&&(run.flightElapsed??0)<item.pursueOnActivation,hidden:!!cover?.covered,...(cover?.covered&&item.cover.sweeps&&{shelter:cover.ship,cover:item.cover})};
}
// Pursuit state machine for a scanner: idle at its post, pursuing, or returning to the post. Returns the motion to apply, or null.
function scannerPursuit(region,world,run,ship,dt){
  const watch=scannerWatch(region,run,ship);
  const p=ship.missionPursuit??={active:false,seconds:0,cooldown:0,home:{x:ship.x,y:ship.y,z:ship.z},started:false};
  const carrier=watch?.carrier,here=!!carrier&&pilotSystemId(region,carrier)===world.systemId&&!carrier.docked&&!carrier.jump&&!carrier.disabled;
  const gap=here?Math.hypot(carrier.x-ship.x,carrier.y-ship.y,carrier.z-ship.z):Infinity;
  const immediate=watch?.immediate;
  if(p.cooldown>0)p.cooldown=Math.max(0,p.cooldown-dt);
  // A carrier under cover (mission-cover.mjs) is lost to the scanner. A hunter keeps searching nearby; any other goes back to its post.
  if(here&&watch.hidden){
    p.active=false;p.noticed=0;
    // One that searches in passes keeps pace with the ship that hides the carrier (mission-sweep.mjs).
    if(watch.shelter){p.started=true;return {mode:'sweep',lit:!!sweepOf(run,watch.cover),target:sweepStation(run,watch.shelter,watch.cover,run.groups[ship.missionGroup]?.ids.indexOf(ship.id)??0,1/SWEEP_CLOSE),shelter:watch.shelter};}
    if(immediate){p.started=true;return {mode:'search',target:carrier,gap,standoff:Math.max(watch.range*SEARCH_STANDOFF_FACTOR,PURSUIT_STANDOFF)};}
    return p.started?{mode:'return',target:p.home}:null;
  }
  if(here&&watch.waits&&!p.active){p.started=true;return {mode:'search',target:carrier,gap,standoff:Infinity};}// it has not made out the ship yet (`pursueOnActivation` in seconds)
  const inReach=here&&!immediate&&gap<=watch.range*watch.startFactor;
  p.noticed=!p.active&&inReach&&p.cooldown<=0?(p.noticed??0)+dt:0;
  if(!p.active&&(immediate?here:p.noticed>=PURSUIT_NOTICE)){p.active=true;p.started=true;p.seconds=0;p.noticed=0;p.turned=!p.announced;p.announced=true;}
  if(p.active){
    if(!immediate)p.seconds+=dt;
    if(!here||(!immediate&&(gap>watch.range*PURSUIT_STOP_FACTOR||p.seconds>PURSUIT_SECONDS))){p.active=false;p.cooldown=PURSUIT_COOLDOWN;}
  }
  if(p.active)return {mode:'pursue',target:carrier,gap};
  if(p.started&&Math.hypot(ship.x-p.home.x,ship.y-p.home.y,ship.z-p.home.z)>25)return {mode:'return',target:p.home};
  return null;
}
function steerScanner(ship,motion,dt){
  const goal=motion.target,dx=goal.x-ship.x,dy=goal.y-ship.y,dz=goal.z-ship.z,flat=Math.hypot(dx,dz);
  if(motion.mode==='sweep'){
    // Beside a ship under way: its station moves, so it flies the ship's velocity plus what closes the gap, and keeps its nose along the course.
    const {shelter}=motion,k=Math.min(SWEEP_CLOSE,1/dt),want={x:(shelter.vx??0)+dx*k,y:(shelter.vy??0)+dy*k,z:(shelter.vz??0)+dz*k},fast=Math.hypot(want.x,want.y,want.z),scale=Math.min(1,PURSUIT_SPEED/Math.max(1,fast));
    steerVelocity(ship,{x:want.x*scale,y:want.y*scale,z:want.z*scale},dt);
    const c=Math.cos(shelter.pitch??0);slewFacing(ship,Math.sin(shelter.yaw??0)*c,Math.sin(shelter.pitch??0),Math.cos(shelter.yaw??0)*c,dt);
    ship.status=motion.lit?'Sweeping with search lights':'Searching';return;
  }
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),limit=PURSUIT_TURN*dt;
  const yaw=wrap(Math.atan2(dx,dz)-ship.yaw),pitch=Math.atan2(dy,flat)-ship.pitch;
  ship.yaw=wrap(ship.yaw+Math.max(-limit,Math.min(limit,yaw)));ship.pitch+=Math.max(-limit,Math.min(limit,pitch));
  const arrived=motion.mode==='pursue'?motion.gap<=PURSUIT_STANDOFF:motion.mode==='search'?motion.gap<=motion.standoff:Math.hypot(dx,dy,dz)<25;
  const speed=arrived?0:motion.mode==='pursue'?PURSUIT_SPEED:PURSUIT_SPEED*.6;
  const [oldX,oldY,oldZ]=[ship.x,ship.y,ship.z],c=Math.cos(ship.pitch);
  ship.x+=Math.sin(ship.yaw)*c*speed*dt;ship.y+=Math.sin(ship.pitch)*speed*dt;ship.z+=Math.cos(ship.yaw)*c*speed*dt;
  ship.vx=(ship.x-oldX)/dt;ship.vy=(ship.y-oldY)/dt;ship.vz=(ship.z-oldZ)/dt;ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
  ship.status=motion.mode==='pursue'?'Pursuing the marked vessel':motion.mode==='search'?'Searching':'Returning to its post';
}
// A customs fight follows one pilot through a node change. It uses the same
// helm and weapons as ordinary NPC combat, without choosing another wingmate.
function stepInspectionCombat(world,run,ship,members,dt){
  const target=members.find(pilot=>missionPilotKey(pilot)===ship.missionInspectionTarget);
  // The save can open before a seat reconnects. Pause the fight with its run;
  // if the rest of the wing is active, the ordinary response timer still runs.
  if(!target&&ship.alertSeconds>0&&run.members.some(member=>member.id===ship.missionInspectionTarget)){
    if(members.length)ship.alertSeconds=Math.max(0,ship.alertSeconds-dt);
    Object.assign(ship,{aggressor:null,npcTarget:null,vx:0,vy:0,vz:0,speed:0,status:'Waiting for the marked vessel'});
    return true;
  }
  if(target&&world.pilots.get(target.id)===target&&ship.alertSeconds>0){
    if(ship.startedFightWith){ship.startedFightWith=target.id;delete ship.provokedBy;}
    else ship.provokedBy=target.id;
    ship.missionRole='target';
    ship.aggressor=target.id;ship.npcTarget=null;
    if(moveAlertTraffic(world,ship,dt)){
      ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
      ship.status='Engaging the marked vessel';
      return true;
    }
  }
  delete ship.missionInspectionTarget;
  Object.assign(ship,{missionHostile:false,missionRole:'avoid',aggressor:null,npcTarget:null,alertSeconds:0});
  return false;
}
// A story mission has a side (npc-engagement missionSide). While the run is active its members are stamped with it, so that navy forgives
// stray hits, and its armed navy ships near a hostile mission ship engage it.
function stampMissionSide(run,members,contacts){
  if(run.stage!=='active')return;
  const side=missionSide(run.definitionSnapshot);
  if(!side)return;
  for(const pilot of members)noteMissionSide(pilot,side);
  // `sideHelp:'holds'` (mission option): the side stays friendly and forgiving, but its navy never engages this run's hostiles.
  if(run.definitionSnapshot?.sideHelp==='holds')return;
  for(const [world,{hostiles}] of contacts){
    const navy=[...activeFleetContacts(world),...(world.ambientTraffic??[])].filter(craft=>!craft.missionEntity&&fleetFits[craft.hullId]?.weapon);
    assistMissionSide(side,navy,hostiles.filter(ship=>!pilotsOnly(ship)));
  }
}
// Gate crossing with a ward (owner 2026-11-29), for every mission, with no opt-in field. An escort node whose next node (onSuccess or a branch)
// runs a `transit` effect for the same group is a gate hop, and the engine derives it (wardGateHop): the ward holds where its leg ends, and when a
// pilot of the run commits a jump toward the transit's system from near the ward, the ward runs into the gate on the pilot's clock. The leg
// completes when the run has ended (mission-system.mjs), and the transit effect then brings the ward out beside the pilot.
export function wardGateHop(definition,nodeId,item){
  const node=definition?.nodes?.[nodeId];
  if(!node||item?.type!=='escort')return null;
  for(const next of [node.onSuccess,...(node.branches??[]).map(branch=>branch.next)]){
    const hop=definition.nodes[next]?.enter?.find(effect=>effect.type==='transit'&&effect.group===item.group);
    if(hop)return hop.systemId;
  }
  return null;
}
const departing=pilot=>pilot.jump&&(pilot.jump.phase==='charging'||pilot.jump.phase==='crossing');
const sameShipRange=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
// A route can wait for a whole group to be destroyed. No spawn, a disability,
// escape or a despawn is not a kill; recorded outcomes survive wreck cleanup.
export function gatePrerequisiteMet(run,group){
  if(!group)return true;
  const record=run.groups?.[group];
  return Array.isArray(record?.ids)&&record.ids.length>0&&record.ids.every(id=>{
    const outcome=record.outcomes?.[id];
    return outcome?.destroyed===true&&!outcome.despawned&&!outcome.departed&&!outcome.escaped;
  });
}
function awaitJumpItem(run,ship){
  const visit=item=>{
    if(item?.objectives)return item.objectives.map(visit).find(Boolean);
    const jumpTo=item?.type==='escort'&&item.group===ship.missionGroup&&wardGateHop(run.definitionSnapshot,run.node,item);
    return jumpTo?{...item,jumpTo}:null;
  };
  return visit(run.definitionSnapshot?.nodes?.[run.node]?.objective)??null;
}
// True while the gate crossing owns the ward this tick (it then does nothing else); false when the ward carries on with its normal rules.
function wardGateStep(region,run,world,ship,item,members,dt){
  if(ship.missionGateDone){ship.vx=ship.vy=ship.vz=ship.speed=0;ship.status='Waiting at the gate';return true;}
  const crossing=ship.missionGateRun;
  if(crossing){
    const pilot=members.find(entry=>entry.id===crossing.pilot&&world.pilots.has(entry.id));
    // The pilot's jump was withdrawn before the vortex took the ward: it goes back to holding at the stop.
    if(pilot&&!pilot.jump){cancelWardGateRun(ship);return true;}
    const ended=stepWardGateRun(ship,world.gate,dt);
    ship.status='Jumping with the wing';ship.missionWardState='jumping';
    // The ward is through when its own run is over and the pilot that took it has left the departure (arrived, in hyperspace, or gone).
    if(ended&&!(pilot&&departing(pilot))){ship.missionGateDone=true;ship.missionExit={kind:'gate'};}
    return true;
  }
  // Holding at the gate counts as at the stop: a ward flying under its hull's acceleration limit coasts (and the formation offset shifts its
  // aim), so it can settle past the objective radius while still being parked at the gate (missionAtGate).
  if(!ship.missionAtGate&&sameShipRange(ship,{x:item.destination[0],y:item.destination[1],z:item.destination[2]})>item.radius)return false;
  if(holdForWing(ship,'gate'))return true;
  const jumper=members.find(pilot=>world.pilots.has(pilot.id)&&departing(pilot)&&pilot.jump.path?.[0]===item.jumpTo&&pilot.jump.from&&sameShipRange(pilot.jump.from,ship)<=ESCORT_RANGE);
  if(!jumper){
    // A ship of a convoy that reaches the gate after the others have gone through with the pilot follows on its own; the convoy re-forms beyond.
    if(!findMissionEntities(region,run,ship.missionGroup).some(mate=>mate!==ship&&mate.missionGateDone&&!mate.disabled&&mate.hull>0))return false;
    startWardGateRun(ship);ship.status='Following the convoy';ship.missionWardState='jumping';
    return true;
  }
  startWardGateRun(ship,jumper.jump.elapsed,jumper.id);
  ship.status='Jumping with the wing';ship.missionWardState='jumping';
  return true;
}
// Planets are solid (owner 2026-12-03): after the scripted movers have run, no mission ship ends a tick inside the globe.
// Station orders (station-combat.mjs) and the flight clock (event-triggers.mjs): both run on the sim tick. One failing order never stops the run.
function stepRunStations(region,run,dt){
  const flying=missionPilots(region,run).some(pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&(Object.values(run.groups??{}).some(record=>record.systemId===pilotSystemId(region,pilot))||flightLinesIn(run.definitionSnapshot?.nodes?.[run.node],pilotSystemId(region,pilot))));
  if(flying&&run.stage==='active')run.flightElapsed=(run.flightElapsed??0)+dt;
  if(run.stage!=='active')return;
  for(const key of ['stationFire','bombard'])for(const order of Array.isArray(run[key])?run[key]:[run[key]]){
    if(!order)continue;
    try{
      const world=region.get(order.systemId);if(!world||!orderReady(order,dt))continue;
      const ships=findMissionEntities(region,run,order.group);
      if(key==='bombard'&&aimedOrder(order)){
        if(!run.paused)stepAimedFire(world,order,ships,order.at?findMissionEntities(region,run,order.at):null,dt);
      }else if(key==='bombard'){
        const intercept=run.groups[order.group]?.config?.attackPattern==='intercept';
        if(!intercept||!run.paused)stepBombard(world,order,ships,dt,{intercept});
      }else stepStationFire(world,order,ships,dt);
    }catch(error){console.error('station order failed',key,error?.message);}
  }
}
export function moveMissionEntities(region,run,dt){
  if(run.compacted)return;
  stepCrippleBeams(run,dt);
  stepCarrierWings(region,run,dt);
  const starts=new Map(),contacts=new Map(),records=Object.values(run.groups??{});
  for(const record of records){
    const world=region.get(record.systemId);if(!world)continue;
    if(!contacts.has(world))contacts.set(world,{byId:missionTrafficIndex(world),hostiles:[],assignments:new Map()});
    const {byId}=contacts.get(world);
    for(const id of record.ids){
      const ship=byId.get(id);
      if(ship&&Number.isFinite(ship.x))starts.set(ship,{world,start:{x:ship.x,y:ship.y,z:ship.z}});
    }
  }
  try{stepScriptedStrikes(region,run,dt);stepSharedDepartures(starts,dt);moveMissionEntitiesStep(region,run,dt,contacts,records);stepRunStations(region,run,dt);}
  finally{
    for(const [ship,{world,start}] of starts){
      if(!ship.destroyed&&!ship.inTransit)keepOutOfPlanet(world,ship,start,dt);
      // Ended and offline runs still move but skip the usual observation
      // pass. Preserve a completed exit before its ship can be pruned.
      const record=run.groups[ship.missionGroup];
      if(ship.missionExit&&record&&!record.outcomes?.[ship.id]?.exit)rememberOutcome(record,ship);
    }
  }
}
function noteMissionEscape(run,record,ship){
  ship.escaped=true;
  run.escaped=(run.escaped??0)+1;
  if(ship.id===record.ids[0])run.escapedLeader=true;
}
function moveMissionEntitiesStep(region,run,dt,contacts,records){
  if(run.compacted)return;
  const members=missionPilots(region,run);
  // An active contract tells nearby navies which side the pilot is working for (npc-engagement.mjs pilotOnOtherSide).
  if(run.stage==='active'&&run.definitionSnapshot?.kind==='contract')for(const pilot of members)noteContractSide(pilot,run.definitionSnapshot.contract?.issuer?.standing);
  for(const [world,local] of contacts){local.pilots=members.filter(pilot=>eligiblePilot(world,pilot));local.hits=pilotHits(world);}
  // Who is shooting at whom inside this run (one pass; hostile raiders never count: wards and screens keep their escort rules): a non-hostile ship with no orders of its own, or any ship of its group, that another mission ship targets fires back.
  const attackedBy=new Map(),battle=run.definitionSnapshot?.nodes?.[run.node]?.battle;
  if(run.stage==='active')for(const record of records){
    const local=contacts.get(region.get(record.systemId));
    if(!local)continue;
    for(const id of record.ids){
      const ship=local.byId.get(id);
      if(!eligibleShip(ship))continue;
      if(ship.missionHostile){local.hostiles.push(ship);continue;}
      if(!ship.npcTarget||ship.missionHoldFire||ship.missionHold)continue;
      attackedBy.set(ship.npcTarget,ship);
      const victim=local.byId.get(ship.npcTarget);
      if(victim?.missionGroup)attackedBy.set('group:'+victim.missionGroup,ship);
    }
  }
  stampMissionSide(run,members,contacts);
  for(const record of records){
    const world=region.get(record.systemId);
    if(!world)continue;
    const {byId,pilots,hostiles,assignments,hits}=contacts.get(world);
    const orderedTargets=fleetTargets(run,record,byId);
    let splitIndex=0,reserveTargets;
    // What one ship of a hostile group sees or suffers, the whole group knows (missionGroupAlert).
    const alert=orderedTargets?null:missionGroupAlert(record,{world,byId,pilots,hits});
    let pilotSlots=alert?.pilotSlots??Infinity;
    // Wing roles for a hostile group of three or more (npc-wing.mjs): anchor, press, flank.
    if(!orderedTargets&&record.config?.hostile&&run.stage==='active'&&record.ids.length>=3)
      assignWingRoles(record.ids.map(id=>byId.get(id)).filter(Boolean),pilots);
    for(const id of record.ids){
      const ship=byId.get(id);if(!ship||ship.destroyed||ship.hull<=0)continue;
      if(ship.disabled&&!ship.crippled)continue; // Combat disables coast in the world tick, outside the mission helm.
      if(ship.missionAnchored&&Number.isFinite(ship.missionPosted)&&members.length)ship.missionPosted=Math.min(POSTED_MAX,ship.missionPosted+dt);// how long it has held its post (trigger `posted`)
      if(ship.missionForming){
        if(ship.missionVortex?.kind==='arrive')stepMissionVortex(ship,dt);
        continue;
      }
      if(clearBay(ship,dt))continue;
      if(!ship.carrierDeck&&ship.missionRecall==='retire'){
        if(receivingVisitors(world,ship))continue;
        delete ship.missionRecall;
        ship.missionDepart=true;
      }
      if(ship.carrierDeck&&!ship.disabled){
        const order=ship.missionRecall??(ship.missionWithdrawing||shouldJumpOut(ship)&&!heldForWing(world,ship)?'jump':ship.missionDepart?'retire':null);
        if(order){
          if(holdForWing(ship,order))continue;
          delete ship.missionRecall;
          if(order==='jump'&&!ship.missionVortex)beginJumpOut(ship);
          if(order==='retire')ship.missionDepart=true;
        }
      }
      const carrier=ship.missionRecoverGroup&&recoveryTarget(world,run,ship,dt);
      if(scriptedMoving(run,ship))continue;
      if(ship.missionWithdrawing&&!ship.missionVortex&&!ship.crippled){beginJumpOut(ship);ship.status='Breaking off';}// `withdrawAt` reached (mission-withdraw.mjs): opens its own jump point where it is
      {const covered=wardSpec(run)?.group===ship.missionGroup;if(covered!==!!ship.wardCovered){if(covered)ship.wardCovered=true;else delete ship.wardCovered;}}// the node's ward ship counts hostile hits as strain, cripple or not (mission-cripple.mjs)
      // An authored release or a restored gate-bound retirement can use the hull's own drive. A crossing in progress owns the ship.
      const berth=(ship.missionDepart||ship.missionRetiring)&&returnPort(world,record);
      if(!carrier&&!berth&&!ship.disabled&&(ship.missionDepart||ship.missionRetiring)&&canOpenRetirementPoint(ship)){
        if(!ship.missionRetiring)retireShip(world,ship,true);
        else beginJumpOut(ship);
      }
      if(ship.missionRetiring&&ship.missionGateRun&&!ship.missionGateDone&&!ship.disabled){
        retireThroughGate(world,run,ship,dt);
        continue;
      }
      if(ship.crippled){
        if(ship.missionVortex?.kind==='depart')stepMissionVortex(ship,dt);
        else driftCrippled(ship,dt,collisionCourse(run,world,ship));
        continue;
      }// scripted cripple: a slowing drift unless an authored jump takes the ship out
      if(ship.missionInspectionTarget&&stepInspectionCombat(world,run,ship,members,dt))continue;
      if(ship.missionGateIncoming){
        const incoming=ship.missionGateIncoming;
        if(incoming.phase==='waiting'){
          if(firstGateArrival(world)===ship&&!world.fleetGateBlocked&&!fleetGateBusy(world)&&!withdrawalGateActivity(world)){incoming.phase='charge';incoming.elapsed=0;}
        }else if(incoming.phase==='charge'){
          incoming.elapsed+=dt;
          if(incoming.elapsed>=gateChargeSweep){incoming.phase='emerge';incoming.elapsed=0;startGateArrival(world,ship);}
        }else{
          if(stepWardArrival(ship,world.gate,dt)){delete ship.missionGateArrive;delete ship.missionGateIncoming;delete ship.inTransit;}
          else incoming.elapsed=ship.missionGateArrive.elapsed;
        }
        ship.aggressor=null;ship.npcTarget=null;ship.status='Emerging through the gate';continue;
      }
      if(shouldJumpOut(ship)&&!ship.missionVortex&&!heldForWing(world,ship))beginJumpOut(ship);
      if(ship.missionDepart&&!ship.missionRetiring)retireShip(world,ship,true,berth);
      if(ship.missionRetiring&&ship.missionGateArrive){
        if(stepWardArrival(ship,world.gate,dt))ship.missionGateArrive=null;
        ship.status='Emerging through the gate';
        continue;
      }
      if(ship.missionVortex&&stepMissionVortex(ship,dt)){
        if(ship.missionDeparted&&ship.missionFleeing)noteMissionEscape(run,record,ship);
        continue;
      }
      // A release during emergence waits for the arrival aperture to close.
      // Do not start steering a drive-equipped hull to the gate during the tail.
      if(ship.missionRetiring){
        // Released ships finish their last order even if the crew disconnects.
        if(carrier)returnToCarrier(world,ship,carrier,dt);
        else if(berth)returnToBerth(world,ship,berth,dt);
        else if(!hasOwnJumpPoint(ship.hullId)||ship.missionGateDone)retireThroughGate(world,run,ship,dt);
        continue;
      }
      if(ship.missionHold){
        Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0});
        if(ship.missionPost&&stepFiringPost(run,world,ship,dt))continue;
        if(ship.watches)watchNearest(ship,pilots,dt);
        Object.assign(ship,{speed:0,vx:0,vy:0,vz:0,status:'Holding position'});continue;
      }// held ships reach their post before waiting for `release`
      if(ship.missionCeased&&!ship.missionRetiring){if(stepFiringPost(run,world,ship,dt))continue;if(ship.watches)watchNearest(ship,pilots,dt);Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,missionHoldFire:true,speed:0,vx:0,vy:0,vz:0});continue;}// cease-fire: holds where it is
      if(ship.missionPost&&!ship.missionRetiring&&stepFiringPost(run,world,ship,dt))continue;
      const retaliation=ship.missionHostile&&!ship.missionAttackGroup&&ship.alertSeconds>0&&ship.provokedBy===ship.aggressor?world.pilots.get(ship.aggressor):null;
      const attacker=retaliation&&eligiblePilot(world,retaliation)?retaliation:null;
      // Pause mission orders and progress while the wing is offline. An ordinary hostile still defends itself.
      if(run.stage==='active'&&!members.length){
        if(attacker&&!ship.missionFleeing){
          ship.npcTarget=null;
          ship.missionHoldFire=false;
          if(moveAlertTraffic(world,ship,dt)){
            ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
            ship.status='Engaging the target';
            continue;
          }
        }
        ship.aggressor=null;ship.npcTarget=null;ship.speed=0;ship.vx=ship.vy=ship.vz=0;
        if(ship.missionPursuit)ship.missionPursuit.active=false;
        ship.status='Waiting for the operation wing';continue;
      }
      // A marked contract ship below the hull threshold breaks off, and so does any ship at its own `fleeAt` share (a spawn option). It stays a valid target until it crosses its own jump point
      // or reaches the gate escape radius. A ship disabled on the way stays and can be boarded.
      if((ship.missionFlees||ship.fleeAt>0)&&run.stage==='active'&&(ship.missionFleeing||ship.hull<ship.maxHull*(ship.fleeAt??BREAK_OFF_HULL_FRACTION))){
        ship.missionFleeing=true;
        if(holdForWing(ship,'flee'))continue;
        if(hasOwnJumpPoint(ship.hullId)||!world.gate){beginJumpOut(ship);continue;}
        const gate=world.gate,dx=gate.x-ship.x,dy=gate.y-ship.y,dz=gate.z-ship.z,distance=Math.max(1,Math.hypot(dx,dy,dz));
        Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,status:'Breaking off · escaping to the jumpgate'});
        const out=exitWaypoint(world,ship,gate);
        flyToward(ship,[out.x,out.y,out.z],behaviourSpeed(ship,'breakOff'),dt,{avoidPlanet:worldBodies(world)});// the ship's own speed, acceleration and turn rates (npc-performance.mjs)
        if(Math.hypot(gate.x-ship.x,gate.y-ship.y,gate.z-ship.z)<=MISSION_ESCAPE_RADIUS){ship.destroyed=true;ship.missionDeparted=true;ship.missionExit={kind:'cleanup'};noteMissionEscape(run,record,ship);}
        continue;
      }
      if(orderedTargets){
        if(!ship.missionHoldFire&&(orderedTargets.length||!circleDowned(world,ship,run,record,byId,dt)))engageFleet(world,ship,orderedTargets,assignments,dt);
        continue;
      }
      const chase=ship.missionRole==='avoid'&&run.stage==='active'&&!ship.missionRetiring?scannerPursuit(region,world,run,ship,dt):null;
      if(chase){steerScanner(ship,chase,dt);continue;}
      // A hostile that is hit answers from any range (a long gun or a capital's reach is past the 2.5 km wake-up radius): the first
      // loss of health latches `missionEngaged`, and an engaged hostile keeps fighting any pilot of the run in its system.
      const roused=!!alert?.answers(ship);
      if(ship.missionHostile){
        if(roused&&record.engaged)ship.missionEngaged=true;
        const seen=ship.hull+ship.armor+ship.shield;
        if(ship.missionSeenHealth!==undefined&&seen<ship.missionSeenHealth-1e-6)ship.missionEngaged=true;
        ship.missionSeenHealth=seen;
      }
      const inSystem=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&locate(region,pilot.id)===world;
      // A hostile follows the shared engagement rules (npc-engagement.mjs, owner 2026-11-29): it wakes when a pilot is inside its sensor range
      // (sensorRange of its longest usable weapon), then chases while the pilot stays within chaseRange. Other mission ships keep 2.5 km.
      const {reach,wake:wakeRadius}=ship.missionHostile?hostileSight(ship):{reach:0,wake:2500};
      const nearby=!!attacker||roused&&alert.contacts.length>0||(ship.missionHostile?pilots:members).some(pilot=>inSystem(pilot)&&(Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<wakeRadius||ship.missionEngaged));
      if(ship.missionHostile&&nearby)ship.missionAwake=true;
      // A hostile with a pilot inside its weapon reach is trading fire: it latches `missionEngaged` and never gives up the chase in this system.
      if(ship.missionHostile&&reach>0&&pilots.some(pilot=>Math.hypot(pilot.x-ship.x,pilot.y-ship.y,pilot.z-ship.z)<=reach))ship.missionEngaged=true;
      const boundTargets=ship.missionEntity&&!ship.missionRetiring&&ship.missionAttackGroup&&run.stage==='active'&&run.groups[ship.missionAttackGroup]?.systemId===world.systemId
        ?run.groups[ship.missionAttackGroup].ids.map(id=>byId.get(id)).filter(target=>eligibleShip(target)&&!target.missionSheltered):[];
      // A battle roster gives armed support an assignment even without
      // an explicit order. Routes, named orders and canon holds win.
      const reserve=run.stage==='active'&&battle?.allies.includes(ship.missionGroup)&&!ship.missionHostile&&
        ship.missionShipRole==='support'&&!ship.invulnerable&&!ship.missionAttackGroup&&!ship.missionDefendGroup&&
        !ship.missionRoute&&!ship.missionAnchored&&!ship.missionFollow&&!ship.missionHoldFire&&fleetFits[ship.hullId]?.weapon;
      const assailant=!ship.missionHostile&&!ship.missionAttackGroup&&!ship.missionDefendGroup&&!ship.missionRetiring&&run.stage==='active'?attackedBy.get(ship.id)??attackedBy.get('group:'+ship.missionGroup):null;
      if(ship.missionSheltered&&(ship.missionSheltered!==run.node||!ship.missionArrived)){delete ship.missionSheltered;delete ship.invulnerable;}
      const ward=run.stage==='active'&&isEscortWard(ship);let wardPace=1,halt=null;// halt: the stop on its way that a ward is flying to or standing at
      const pace=()=>ship.missionRoute?routePace(ship.missionRoute,wardMates(region,run,ship,contacts)):0;// the authored speed of its route, or what the ships of its group can all do
      // A freighter ward saved before hulls carried shields (owner 2026-12-05) picks up its hull's shield here, once; new spawns get it from the roster.
      if(ward&&!ship.maxShield&&!ship.shield&&fleetFits[ship.hullId]?.shield>0)ship.maxShield=ship.shield=fleetFits[ship.hullId].shield;
      // A fleeing hostile uses the convoy gate queue without escort protection.
      const escaping=run.stage==='active'&&ship.missionHostile&&ship.missionRoute?.gateDeparture;
      if(ship.missionRoute?.tow&&run.stage==='active'&&!stepTow(run,world,ship,members.filter(pilot=>wingFlying(region,world,pilot)),dt,simNow(region)))continue;
      if(ward||escaping){
        if(ship.missionRoute?.gateDeparture){
          ship.missionJoined=true;
          if(ship.missionGateDone){ship.speed=ship.vx=ship.vy=ship.vz=0;continue;}
          if(ship.missionGateRun){
            if(stepWardGateRun(ship,world.gate,dt)){
              ship.missionGateDone=true;
              const escorted=leafObjectives(run.definitionSnapshot?.nodes?.[run.node]?.objective)
                .some(item=>item.type==='escort'&&item.group===ship.missionGroup);
              if(escaping||!escorted)markMissionDeparted(ship,'gate');
              else{ship.missionDeparted=true;ship.missionExit={kind:'gate'};}
            }
            ship.status='Jumping clear';continue;
          }
          const gateReady=gatePrerequisiteMet(run,ship.missionRoute.gateWaitForDestroyed);
          let blockadeTarget;
          if(ship.missionRoute.batteriesOnly||ship.missionRoute.holdWeapons){
            blockadeTarget=findMissionEntities(region,run,ship.missionRoute.gateWaitForDestroyed,contacts).find(target=>target.missionHostile&&eligibleShip(target));
            ship.npcTarget=(ship.missionRoute.batteriesOnly&&blockadeTarget?.id)||null;
            ship.aggressor=null;ship.alertSeconds=ship.npcTarget?3600:0;
          }
          if(!gateReady&&Array.isArray(ship.missionRoute.gateHoldPosition)){
            const goal=ship.missionRoute.gateHoldPosition;
            const range=Math.hypot(ship.x-goal[0],ship.y-goal[1],ship.z-goal[2]);
            const guns=ship.missionRoute.holdWeapons==='guns',holding=range<(guns?1:80);
            const aiming=guns&&blockadeTarget&&range<80;
            if(guns&&holding)ship.speed=ship.vx=ship.vy=ship.vz=0;
            else{
              flyToward(ship,goal,pace(),dt,{world,face:!aiming,avoidPlanet:worldBodies(world)});
              if(holding)flyToward(ship,goal,0,dt,{avoidPlanet:worldBodies(world)});// pinned flank-only route
            }
            if(aiming){
              slewFacing(ship,blockadeTarget.x-ship.x,blockadeTarget.y-ship.y,blockadeTarget.z-ship.z,dt);
              ship.npcTarget=blockadeTarget.id;ship.alertSeconds=3600;
            }
            ship.status=holding?'Holding for hostile destruction':'Approaching the fighting position';
            continue;
          }
          if(hasOwnJumpPoint(ship.hullId)&&!awaitJumpItem(run,ship)){
            // Follow the authored departure waypoint. A pinned route already staged at the gate can open its point there.
            const staged=ship.missionGateApproach?.phase==='stage'&&sameShipRange(ship,gateApproachGoal(ship,world.gate))<80;
            const distance=staged?0:flyToward(ship,ship.missionRoute.destination,pace(),dt,{world,face:true,avoidPlanet:worldBodies(world)});
            ship.status='Flying to the jump rendezvous';
            if(distance<80){if(gateReady){if(holdForWing(ship,'jump'))continue;ship.missionArrived=true;beginJumpOut(ship);}else{flyToward(ship,ship.missionRoute.destination,0,dt,{avoidPlanet:worldBodies(world)});ship.status='Holding for hostile destruction';}}
            continue;
          }
          const point=gateApproachGoal(ship,world.gate),goal=[point.x,point.y,point.z];
          if(ship.missionGateApproach.phase==='stage'&&Math.hypot(ship.x-goal[0],ship.y-goal[1],ship.z-goal[2])<80){
            if(!gateReady){flyToward(ship,goal,0,dt,{avoidPlanet:worldBodies(world)});ship.status='Holding for hostile destruction';}
            else if(holdForWing(ship,'gate'))continue;
            else if(!world.fleetGateBlocked&&!fleetGateBusy(world)&&!withdrawalGateActivity(world))startWardGateRun(ship);
            else {flyToward(ship,goal,0,dt,{avoidPlanet:worldBodies(world)});ship.status='Waiting for the jumpgate';}
            continue;
          }
          flyToward(ship,goal,ship.missionRoute.pace||ship.missionRoute.tow?pace():Infinity,dt,{avoidPlanet:worldBodies(world)});ship.status='Withdrawing to the jumpgate';continue;// pace:true is a damaged ship limping at its authored speed; otherwise full speed
        }
        // Gate crossing with the pilot (ward-gate.mjs): emerging beside the pilot, holding for the pilot's jump, or running into the gate with it.
        if(ship.missionGateArrive){if(stepWardArrival(ship,world.gate,dt))ship.missionGateArrive=null;ship.missionJoined=true;ship.status='Emerging through the gate';continue;}
        const gateItem=awaitJumpItem(run,ship);
        if(gateItem&&wardGateStep(region,run,world,ship,gateItem,members,dt))continue;
        const mates=wardMates(region,run,ship,contacts),together=ship.missionLane?mates:[ship];// ships in lanes (convoy-lanes.mjs) set out and slow down as one
        const wing=members.filter(pilot=>wingFlying(region,world,pilot)),range=wing.length?Math.min(...wing.flatMap(pilot=>together.map(mate=>Math.hypot(pilot.x-mate.x,pilot.y-mate.y,pilot.z-mate.z)))):Infinity;
        if(!ship.missionJoined&&range<=ESCORT_RANGE)ship.missionJoined=true;
        if(wing.length)stepWardStop(region,run,ship,mates,dt,contacts);
        ship.missionHalfway=!!ship.missionArrived&&!gateItem&&(!!ship.missionHalfway||fliesOnLater(run.definitionSnapshot,run.node,ship));// and it stays so until its next order
        reportWard(region,run,world,ship,mates,wing,!!gateItem,dt,contacts);
        // A ward that has arrived with its attackers beaten is safe while its escort step lasts: nothing can hurt it. Until they are beaten it can still be lost,
        // because an escort needs its pilot. The next step or a new leg ends the shelter.
        if(!gateItem&&ship.missionArrived&&!ship.missionPressed&&!ship.invulnerable&&!ship.disabled&&leafObjectives(run.definitionSnapshot?.nodes?.[run.node]?.objective)
          .some(item=>item.type==='escort'&&item.group===ship.missionGroup)){ship.missionSheltered=run.node;ship.invulnerable=true;}
        if(!ship.missionJoined||!wing.length){ship.aggressor=null;ship.npcTarget=null;ship.speed=0;ship.vx=ship.vy=ship.vz=0;ship.status=ship.missionJoined?'Waiting for the operation wing':'Waiting for an escort';ship.missionWardState=ship.missionJoined?'holding':'waiting';continue;}
        halt=pendingStop(ship);
        wardPace=range<=ESCORT_RANGE?1:.5;
        // 'gate' is the word to jump, so a ship there with others of its group still flying says 'gathering'.
        ship.missionWardState=ship.missionHalfway?'stopped':ship.missionArrived?(!ship.missionAtGate?'arrived':wardGroupState(mates)==='gate'?'gate':'gathering'):halt&&ship.missionStop?.arrived?'stopped':wardPace===1?'near':'alone';
        ship.status=ship.missionHalfway?'Waiting to go on':ship.missionArrived?'Holding at its destination':ship.missionWardState==='stopped'?'Stopped at '+halt.name:'Mission convoy under way';
      }else if(!nearby&&!assailant&&!reserve&&!boundTargets.length&&!isGridSatellite(ship)&&!ship.missionDefendGroup&&!ship.missionFollow&&!ship.missionRetiring&&!ship.missionRoute?.departs&&!ship.missionRoute?.jumpOut){if(!ship.missionHostile&&circleDowned(world,ship,run,record,byId,dt))continue;ship.aggressor=null;ship.npcTarget=null;ship.speed=0;ship.vx=ship.vy=ship.vz=0;ship.status='Waiting for the operation wing';continue;}
      let formationAnchor;
      let destination=halt?halt.position:ship.missionRoute?.destination,speed=pace()*wardPace;
      const lane=ship.missionLane??[ship.missionOffset*.45,0,0];
      if(destination)destination=[destination[0]+lane[0],destination[1]+lane[1]+Math.sin(world.tick*.009+ship.missionPhase)*8,destination[2]+lane[2]];
      // A ward whose stop sits in the gate lane (gate-lane.mjs) may stay on it until a pilot stages for the gate; then it steps out to the holding ring
      // and stays there, so the pilot's staging slot is free and the lane has nothing to clear (1.2 Mind War ferry, 2026-12-03).
      if(ward&&destination&&world.gate&&pilotOnApproach(world)&&inThroat(world,{x:destination[0],y:destination[1],z:destination[2]},approachDepth)){const spot=holdingSpot(world,ship);destination=[spot.x,spot.y,spot.z];}
      // Returning fire (set pieces): a ship under attack by another mission ship turns on its attacker, the same movement and fire as a support ship.
      if(assailant&&!ward){
        ship.aggressor=null;ship.npcTarget=assailant.id;ship.alertSeconds=3600;ship.status='Returning fire';
        if(ship.kind==='freighter'&&fleetFits[ship.hullId]?.weapon)ship.kind='escort';// an armed hull answers with its guns (trafficWeapon arms patrols and escorts)
        // No matchVelocity: two ships adding each other's velocity would drift apart.
        moveAlertTraffic(world,ship,dt,{closeOnNpc:true});
        continue;
      }
      // Earned support (mission design plan 9a): a friendly spawn with attackGroup flies with the wing and engages that group, but only
      // softens: it holds fire on a ship below SUPPORT_FINISH_FLOOR of its full health, so the kills stay the pilot's.
      if(!ship.missionHostile&&(ship.missionAttackGroup||ship.missionDefendGroup||reserve)&&!ship.missionRetiring&&run.stage==='active'){
        const flying=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===world.systemId;
        const wing=members.filter(flying).sort((a,b)=>Math.hypot(a.x-ship.x,a.y-ship.y,a.z-ship.z)-Math.hypot(b.x-ship.x,b.y-ship.y,b.z-ship.z))[0];
        const defended=ship.missionDefendGroup&&run.groups[ship.missionDefendGroup]?.systemId===world.systemId?findMissionEntities(region,run,ship.missionDefendGroup,contacts).find(target=>!target.destroyed&&!target.disabled&&target.hull>0):null;
        const pulled=shroudPull(run,world,ship);// an unmasked shrouded enemy of a fleet battle draws every ally that fights (mission-shroud.mjs)
        const baseThreats=boundTargets.length?boundTargets:reserve?hostiles.filter(target=>battle.enemies.includes(target.missionGroup)):ship.missionDefendGroup?hostiles:[];
        // Unassigned support covers the line while the pilot screens fighters.
        // Keep marked fighters eligible and fall back when the line is clear.
        if(reserve&&!pulled.length&&!reserveTargets)reserveTargets=baseThreats.filter(target=>eligibleShip(target)&&(!isFighterClass(target)||target.designatedSeconds>0));
        const threats=pulled.length?[...baseThreats,...pulled.filter(target=>!baseThreats.includes(target))]:reserve&&reserveTargets.length?reserveTargets:baseThreats;
        const foe=wingTarget(ship,threats.filter(target=>{
          if(!eligibleShip(target)||target.missionHold)return false;
          // A ward's screen wastes no fire on a ship that only pilots can hurt (`markGuard`), until a pilot marks it.
          if(pilotsOnly(target)&&ship.missionDefendGroup&&!boundTargets.includes(target))return false;
          // A ship that stays by its man leaves him only for one that attacks its ward: it never goes after the pilot's prize.
          if(record.config?.afterTargets&&!boundTargets.includes(target)&&target.missionAttackGroup!==ship.missionDefendGroup)return false;
          if(ship.missionDefendFightersOnly&&(!target.missionHostile||!isFighterClass(target)))return false;
          if(ship.missionDefendRadius&&(!defended||Math.hypot(defended.x-target.x,defended.y-target.y,defended.z-target.z)>=ship.missionDefendRadius))return false;
          return pulled.includes(target)||(ship.missionDefendGroup?(boundTargets.includes(target)||Math.hypot(ship.x-target.x,ship.y-target.y,ship.z-target.z)<sensorRange(0)):(battle||ship.noQuarter||supportMayEngage(target)));
        }),assignments);
        if(foe){
          if(ship.kind==='freighter'&&ship.missionShipRole==='support'&&fleetFits[ship.hullId]?.weapon)ship.kind='escort';
          ship.aggressor=null;ship.npcTarget=foe.id;ship.alertSeconds=3600;ship.status='Engaging with the wing';
          moveOrderedCombat(world,ship,dt,{closeOnNpc:true,preferred:ship.missionCombatStandoff,matchVelocity:true});continue;
        }else{
          if(circleDowned(world,ship,run,record,byId,dt,target=>!supportMayEngage(target)))continue;
          ship.aggressor=null;ship.npcTarget=null;ship.alertSeconds=0;ship.status='Flying with the wing';
          if(ship.missionAnchored){Object.assign(ship,{vx:0,vy:0,vz:0,speed:0,status:'Holding position'});continue;}
          // Target filters affect engagement only. Every mobile defender follows its ward between contacts.
          const anchor=ship.missionDefendGroup?defended:wing;// Each ship keeps its own slot round the anchor (its formation offset plus a ring place from its spawn phase), so a wing of several
          // groups never stacks on one point (owner playtest 2026-12-04: Alpha Wing flew stuck together).
          const ring=ship.missionPhase??0,own=ship.missionSlot,slot=own?[own[0]+(ship.missionOffset??-35)+35,own[1],own[2]+(ship.missionTrail??0)]:[140+(ship.missionOffset??0)+Math.cos(ring)*90,60+Math.sin(ring)*50,-160+(ship.missionTrail??0)];
          formationAnchor=anchor;
          destination=anchor?[anchor.x+slot[0],anchor.y+slot[1],anchor.z+slot[2]]:null;
          speed=behaviourSpeed(ship,'closing');
        }
      }
      if(ship.missionHostile){
        const flying=pilot=>!pilot.docked&&!pilot.jump&&!pilot.disabled&&!pilot.trainingRecoverySeconds&&pilotSystemId(region,pilot)===world.systemId;
        const health=ship.hull+ship.armor+ship.shield;
        const intercept=record.config?.attackPattern==='intercept'&&run.stage==='active';
        if(intercept&&ship.missionAnchored&&Array.isArray(run.bombard)&&run.bombard.some(o=>o.priority&&o.group===ship.missionGroup)){
          // Hand the same main gun to stepBombard once the formation arrives.
          ship.aggressor=null;ship.npcTarget=null;ship.alertSeconds=0;
          ship.status='Bombarding station';
          continue;
        }
        const damaged=ship.missionHealth!==undefined&&health<ship.missionHealth-1e-6;
        ship.missionHealth=health;
        const candidates=intercept&&ship.missionAnchored?pilots.filter(p=>Math.hypot(ship.x-p.x,ship.y-p.y,ship.z-p.z)<=reach):pilots;
        const onDuty=!intercept&&(ship.missionAnchored||isCapitalHull(ship.hullId));
        const drawn=damaged&&(!onDuty||hits.get(ship.id)?.some(p=>Math.hypot(ship.x-p.x,ship.y-p.y,ship.z-p.z)<=CAPITAL_PROVOKE_RANGE));
        const provoker=(intercept||boundTargets.length)&&provokedPilot(world,ship,candidates,drawn,ESCORT_PROVOKE_SECONDS,dt);
        // A split wave's first operational member stays on the ward even after
        // losses. Other slots spread across eligible wing pilots, then rejoin. A ship that a hit drew off the ward fills one of those slots.
        const escort=record.config?.attackPattern==='split'&&boundTargets.length&&splitIndex++%2===1&&!provoker&&pilotSlots-->0;
        const splitPilot=escort&&nearby&&choosePilot(ship,pilots,ESCORT_ARRIVAL_RANGE,ship.missionSplitTarget,assignments);
        if(escort||ship.missionSplitTarget)ship.missionSplitTarget=splitPilot?.id??null;
        // A runner keeps its independent route. An interceptor may continue
        // pursuing a contact beyond acquisition range once engaged.
        const runner=!ship.missionAttackGroup&&!!(ship.missionRoute?.departs||ship.missionRoute?.jumpOut);
        let target;
        if(!runner){
          if(isGridSatellite(ship))target=gridTarget(world,ship,pilots);
          else{
            if(intercept){
              const available=ship.missionEngaged?candidates.filter(p=>p.id===ship.aggressor||roused&&alert.contacts.includes(p)||Math.hypot(p.x-ship.x,p.y-ship.y,p.z-ship.z)<wakeRadius):candidates;
              target=provoker||attacker||choosePilot(ship,available,ship.missionEngaged||roused&&alert.contacts.length?Infinity:wakeRadius,ship.aggressor,assignments);
            }else target=provoker||splitPilot;
            if(target)assignTarget(assignments,target);
            // Keep the attack group together on its first eligible objective.
            // Split escorts and reactions to a pilot take precedence above.
            else if(boundTargets.length)target=assignTarget(assignments,boundTargets[0]);
            else if(!intercept)target=attacker||choosePilot(ship,pilots,Infinity,ship.aggressor);
          }
        }
        // Adopt only an already-running legacy spawn hold. Old retargets always wrote
        // missionCombatMovement, so a rebind (including Gorash) cannot restart staging.
        if(boundTargets.length&&!ship.missionEscortStaging&&ship.missionHoldFire===true&&ship.missionEscortSeen!==undefined){
          const remaining=Math.max(0,8-(ship.missionAge??0));
          if(ship.missionCombatMovement===undefined&&!boundTargets[0].missionRoute?.gateDeparture){
            ship.missionEscortStaging={remaining,arrived:!!ship.missionEscortSeen,legacy:true};
          }else if(remaining>0)ship.responseDelay=0;
        }
        if(!boundTargets.length)delete ship.missionEscortStaging;
        const staging=ship.missionEscortStaging;
        if(staging&&!staging.arrived&&boundTargets.some(ward=>members.some(pilot=>flying(pilot)&&Math.hypot(pilot.x-ward.x,pilot.y-ward.y,pilot.z-ward.z)<ESCORT_ARRIVAL_RANGE)))staging.arrived=true;
        if(staging&&!staging.arrived&&staging.wait!==undefined){staging.wait=Math.max(0,staging.wait-dt);if(staging.wait<=0)staging.arrived=true;}
        if(staging?.arrived)staging.remaining=Math.max(0,staging.remaining-dt);
        if(staging?.arrived&&staging.remaining<=0){if(staging.legacy)ship.responseDelay=0;delete ship.missionEscortStaging;}
        ship.missionHoldFire=!!ship.missionEscortStaging&&boundTargets.includes(target);
        if(target){
          if(target.account){ship.aggressor=target.id;ship.npcTarget=null;}else{ship.aggressor=null;ship.npcTarget=target.id;}
          if(target!==attacker)ship.alertSeconds=3600;
          const moved=moveOrderedCombat(world,ship,dt,target.account?{}:{closeOnNpc:true,preferred:ship.missionCombatStandoff,matchVelocity:true});
          if(moved){ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);ship.status=ship.missionAnchored?'Holding position':target===splitPilot?'Engaging the escort':ship.closingGap?'Closing on the target':isFighterClass(ship)?'Strafing run':'Engaging the target';}
          else{ship.speed=0;ship.vx=ship.vy=ship.vz=0;}
          if(ship.missionHoldFire)ship.status=staging.arrived?'Holding fire · '+Math.ceil(staging.remaining)+' s':'Holding fire · awaiting escort';
          continue;
        }else{ship.aggressor=null;ship.npcTarget=null;ship.alertSeconds=0;}
      }
      if(!destination||speed<=0)continue;
      // Scripted pace (ward and convoy routes, attackers circling a ward) is still capped by the ship: its speed limit, acceleration and turn rates (npc-performance.mjs).
      if(['Waiting for the operation wing','Holding position'].includes(ship.status))ship.status='Under way';// the crew is back, or the hold is over: it sails on
      const collisionTarget=collisionCourse(run,world,ship);
      if(collisionTarget)destination=[collisionTarget.x,collisionTarget.y,collisionTarget.z];
      const distance=flyToward(ship,destination,speed,dt,{world,face:!ship.missionHostile,avoidPlanet:worldBodies(world),collisionTarget,formationAnchor:collisionTarget?undefined:formationAnchor,...(ship.missionLane&&ward&&{accel:routeAccel(ship.missionRoute,wardMates(region,run,ship,contacts))})});
      if(distance<150){
        if(halt){ship.missionStop??={arrived:true,left:halt.seconds};continue;}
        if((ship.missionRoute?.jumpOut||ship.missionRoute?.departs)&&holdForWing(ship,'route'))continue;
        ship.missionArrived=true;
        if(ship.missionRoute?.jumpOut||ship.missionRoute?.departs&&hasOwnJumpPoint(ship.hullId))beginJumpOut(ship);
        else if(ship.missionRoute?.departs)markMissionDeparted(ship);
      }
    }
  }
}
// The pilot fields `assignFit` (ship-shop.mjs) writes from `combatSystems` (flight-combat.mjs); breakCompact reaches them through revokeCompactGear.
const FIT_FIELDS=['loadoutId','hullId','cockpitId','shield','maxShield','armor','maxArmor','hull','maxHull','ammo','maxAmmo','mountAmmo','weaponControls','pointDefenseStatus',
  'cargoCapacity','trainingRecoverySeconds','shieldDelay','lockTarget','lockProgress','chargeProgress','chargeTripped'];
const snapshotFit=pilot=>Object.fromEntries(FIT_FIELDS.map(field=>[field,Object.hasOwn(pilot,field)?structuredClone(pilot[field]):undefined]));
// Compacted runs are settled summaries nothing mutates (MIS-2): shared, not cloned. An ended story run keeps its definition for the replay library, most
// of its size, and nothing changes that one either. A long campaign holds megabytes of them, so only the rest of such a run is cloned.
function runCopy(run){
  if(run.compacted)return run;
  if(run.stage==='active'||!run.definitionSnapshot)return structuredClone(run);
  const copy=structuredClone({...run,definitionSnapshot:null});copy.definitionSnapshot=run.definitionSnapshot;return copy;
}
export function missionTransaction(region,operation,commit){
  const {runs,...rest}=region.missionGraph,graph={...structuredClone(rest),runs:runs.map(runCopy)};
  const worlds=[...region.values()].map(world=>({world,traffic:structuredClone(world.traffic),sites:structuredClone(world.sites),impactCount:world.impacts.length,serial:world.serial,
    prices:structuredClone(world.missionPrices),stock:structuredClone(world.missionStock),marketStock:world.marketStock,dockingClosed:world.dockingClosed,tradeRestricted:world.tradeRestricted,independentDispatch:world.independentDispatch,campaignFlight:structuredClone(world.campaignFlight)}));
  const pilots=[...region.values()].flatMap(world=>[...world.pilots.values()]).map(pilot=>({pilot,account:structuredClone(pilot.account),portId:pilot.portId,x:pilot.x,y:pilot.y,z:pilot.z,fit:snapshotFit(pilot)}));
  try{const result=operation();commit?.();return result;}catch(error){
    region.missionGraph=graph;
    for(const entry of worlds){entry.world.traffic=entry.traffic;entry.world.sites=entry.sites;entry.world.missionPrices=entry.prices;entry.world.missionStock=entry.stock;entry.world.marketStock=entry.marketStock;entry.world.dockingClosed=entry.dockingClosed;entry.world.tradeRestricted=entry.tradeRestricted;entry.world.independentDispatch=entry.independentDispatch;entry.world.campaignFlight=entry.campaignFlight;entry.world.impacts.length=entry.impactCount;entry.world.serial=entry.serial;}
    for(const entry of pilots){
      Object.assign(entry.pilot,{account:entry.account,portId:entry.portId,x:entry.x,y:entry.y,z:entry.z});
      for(const [field,value] of Object.entries(entry.fit))if(value===undefined)delete entry.pilot[field];else entry.pilot[field]=value;
    }
    throw error;
  }
}

// A hostile spawned with `post` (a capital that comes out of the jumpgate) flies to its firing post, then holds it for the rest of the scene: it turns and
// fires from there (anchored). Returns true while it is under way.
const POST_ARRIVED=60,POSTED_MAX=300,TURN_IN=250;// a `maneuver` may ask for a closer stop (`within`), such as a craft that has to touch a hull
// `turnIn` (metres): a huge ship brakes and turns evenly over that whole stretch, so that it comes to rest with its nose already on `facing`.
const postSpeed=ship=>Math.min((ship.missionPostSpeed??MISSION_ATTACKER_SPEED)*shipSpeedScale,npcLimits(ship).speedLimit);
const turnInBraking=ship=>postSpeed(ship)**2/(2*ship.missionPostTurnIn);
function evenTurn(ship,facing,left){
  const own=npcLimits(ship),within=ship.missionPostWithin??POST_ARRIVED;
  const seconds=Math.max(.05,Math.SQRT2*(Math.sqrt(left)-Math.sqrt(Math.min(left,within)))/Math.sqrt(turnInBraking(ship)));
  const yaw=Math.atan2(facing[0],facing[2])-ship.yaw,pitch=Math.atan2(facing[1],Math.hypot(facing[0],facing[2]))-ship.pitch;
  return {...own,yaw:Math.min(own.yaw,Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))/seconds),pitch:Math.min(own.pitch,Math.abs(pitch)/seconds)};
}
function stepFiringPost(run,world,ship,dt){
  if(!ship.missionPost)return false;
  delete ship.missionPosted;
  // Ordered into another ship (`scriptedCollision`): steer for the ship itself, and let nothing turn her aside.
  const collisionTarget=collisionCourse(run,world,ship);
  // Each ship of a group keeps its own formation slot at the post (the spawn's line or wedge offsets), so a group never stacks on one point.
  const slot=collisionTarget?[collisionTarget.x,collisionTarget.y,collisionTarget.z]:[ship.missionPost[0]+(ship.missionOffset??-35)+35,ship.missionPost[1],ship.missionPost[2]+(ship.missionTrail??0)];
  const postYaw=ship.missionPostYaw;// a `blind` maneuver (a wreck nobody steers) goes round nothing on its way
  const turnIn=ship.missionPostTurnIn,left=Math.hypot(slot[0]-ship.x,slot[1]-ship.y,slot[2]-ship.z);
  const facing=ship.missionPostFacing&&left<(turnIn??TURN_IN)?ship.missionPostFacing:null;// turns in for the last stretch
  const distance=flyToward(ship,slot,(ship.missionPostSpeed??MISSION_ATTACKER_SPEED)*shipSpeedScale,dt,{...(!ship.missionPostBlind&&{world}),face:postYaw===undefined&&!facing,avoidPlanet:worldBodies(world),...(collisionTarget&&{collisionTarget}),...(facing&&turnIn&&{accel:turnInBraking(ship)})});
  if(facing)slewFacing(ship,...facing,dt,turnIn?evenTurn(ship,facing,left):undefined);
  if(postYaw!==undefined)slewFacing(ship,Math.sin(postYaw),0,Math.cos(postYaw),dt);
  ship.status='Moving to its firing post';
  if(distance<(ship.missionPostWithin??POST_ARRIVED)){delete ship.missionPost;delete ship.missionPostSpeed;delete ship.missionPostYaw;delete ship.missionPostWithin;delete ship.missionPostBlind;delete ship.missionPostFacing;delete ship.missionPostTurnIn;ship.missionAnchored=true;ship.missionPosted=0;Object.assign(ship,{vx:0,vy:0,vz:0,speed:0,status:'Holding position'});return false;}
  ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);return true;
}
export function retireMissionEntities(region,run){
  for(const record of Object.values(run.groups))retireGroupShips(region,record,false);
}
// Group ids a node, or anything reachable from it, still names. Cached per definition snapshot object.
const reachCache=new WeakMap();
function nodeLinks(node){
  const links=[];
  const walk=value=>{
    if(Array.isArray(value)){for(const item of value)walk(item);return;}
    if(!value||typeof value!=='object')return;
    for(const [key,item] of Object.entries(value)){
      if((key==='next'||key==='onSuccess'||key==='onFailure'||key==='onDisabled'||key==='continueTo')&&typeof item==='string')links.push(item);
      else walk(item);
    }
  };
  walk(node);return links;
}
// Every string (keys and values) in a value: the Set a group id is tested against (MIS-7: Set.has instead of a substring search per tick).
function collectStrings(value,into){
  if(typeof value==='string'){into.add(value);return;}
  if(Array.isArray(value)){for(const item of value)collectStrings(item,into);return;}
  if(!value||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)){
    // The target identifies the receipt. A carrier is needed only while a
    // live wing is trying to land, not for the lifetime of the predicate.
    if(key==='groupExited'&&item?.group){into.add(item.group);continue;}
    into.add(key);collectStrings(item,into);
  }
}
function neededGroups(definition,fromNode,includeNodes=[]){
  const cache=reachCache.get(definition)??new Map();reachCache.set(definition,cache);
  const key=fromNode+'|'+includeNodes.join(',');
  if(cache.has(key))return cache.get(key);
  const seen=new Set(),queue=[fromNode,...includeNodes];
  while(queue.length){
    const id=queue.pop();
    if(seen.has(id)||!definition.nodes?.[id])continue;
    seen.add(id);queue.push(...nodeLinks(definition.nodes[id]));
  }
  const {nodes,...rest}=definition;
  const text=[...seen].map(id=>JSON.stringify(definition.nodes[id])).join('\n')+'\n'+JSON.stringify(rest);
  const names=new Set();for(const id of seen)collectStrings(definition.nodes[id],names);collectStrings(rest,names);
  const result={text,names,later:[...seen].filter(id=>id!==fromNode)};cache.set(key,result);return result;
}
// Whether a later step orders this ward to fly on to another place: the end of its route now is a halt on the way, and not where it was going.
// The same order given again (a second try at the same escort) sends it nowhere new.
function fliesOnLater(definition,fromNode,ship){
  const steps=neededGroups(definition,fromNode);
  if(!steps.onward){
    steps.onward=[];
    const walk=value=>{
      if(!value||typeof value!=='object')return;
      if((value.type==='reroute'||value.type==='transit')&&value.group)steps.onward.push(value);
      for(const item of Object.values(value))walk(item);
    };
    for(const id of steps.later)walk(definition.nodes[id]);
  }
  const here=ship.missionRoute?.destination;
  return steps.onward.some(order=>order.group===ship.missionGroup&&(order.type==='transit'||!here||Math.hypot(...order.destination.map((v,i)=>v-here[i]))>250));
}
export function neededGroupText(definition,fromNode,includeNodes=[]){return neededGroups(definition,fromNode,includeNodes).text;}
export function neededGroupNames(definition,fromNode,includeNodes=[]){return neededGroups(definition,fromNode,includeNodes).names;}
// Release every group no reachable node still names (a step whose radio lines need ships around lists them in `stays`). Safe to call every tick: ships already retiring are skipped, so old saves release on first tick.
export function releaseSpentMissionGroups(region,run,definition){
  if(run.stage!=='active'||!definition?.nodes?.[run.node])return;
  // Retry: a node entered right after a failed node may step back to it, so the failed node's groups stay.
  const rows=(run.history??[]).filter(event=>event.node),previous=!definition.nodes[run.node].noRetry&&rows.length>=2&&rows.at(-1).node===run.node&&rows.at(-2).completed?.outcome==='failure'?[rows.at(-2).node]:[];
  const needed=neededGroupNames(definition,run.node,previous);
  for(const [group,record] of Object.entries(run.groups??{})){
    if(needed.has(group)||record.carrierWing&&needed.has(record.carrierWing))continue;
    // Keep an otherwise spent carrier until recovery completes or times out.
    // An explicit departure order still wins in the movement step.
    if(region.get(record.systemId)?.traffic.some(ship=>ship.missionRun===run.id&&ship.missionRecoverGroup===group&&
      !ship.disabled&&!ship.destroyed&&ship.hull>0&&!ship.crippled))continue;
    if(run.stationFire?.group===group&&stationTargetsLeft(findMissionEntities(region,run,group)))continue;// the grid is still finishing it (station-combat.mjs)

    // An independent ward has physically crossed; after its successful escort
    // is consumed, remove it from this system rather than leave it at the gate.
    if(record.config?.route?.independent&&record.config.route.gateDeparture){
      const crossed=(run.history??[]).some(event=>event.completed?.outcome==='success'&&
        leafObjectives(definition.nodes?.[event.node]?.objective).some(item=>item.type==='escort'&&item.group===group));
      if(crossed){
        const world=region.get(record.systemId);
        if(world?.traffic.some(ship=>record.ids.includes(ship.id)&&ship.missionGateDone))world.traffic=world.traffic.filter(ship=>!(record.ids.includes(ship.id)&&ship.missionGateDone));
      }
    }
    retireGroupShips(region,record,true);
  }
}

// Wrecks and leftovers of mission ships leave world.traffic (owner save 2026-11-28: 122 destroyed raiders from 47 ended runs, and a plundered
// hulk still wearing its red Target mark, piled up in one system). A run's outcomes stay in its group record, so nothing reads the ship again.
//  - destroyed ship of an ended run (or one whose run is gone): removed at once;
//  - destroyed ship of a live run: removed after MISSION_WRECK_SECONDS, once its outcome is recorded;
//  - plundered, scuttled or cooperative-payload hulk of an ended run: removed; a disabled prize still open to boarding stays but loses its role mark.
// Ships of a live run are otherwise untouched. Runs on version 7 saves are pruned by the same pass on the first tick after load.
export const MISSION_WRECK_SECONDS=10;
export function pruneMissionLeftovers(region,runs,dt){
  const byId=new Map(runs.filter(run=>run.stage==='active').map(run=>[run.id,run]));// only live runs are read; an ended or compacted run behaves as not live
  for(const world of region.values()){
    if(!world.traffic?.some(ship=>ship.missionEntity))continue;
    let changed=false;
    const keep=world.traffic.filter(ship=>{
      if(!ship.missionEntity)return true;
      const run=byId.get(ship.missionRun),live=run?.stage==='active';
      if(ship.destroyed){
        if(!live){changed=true;return false;}
        ship.wreckSeconds=(ship.wreckSeconds??0)+dt;
        const outcome=run.groups[ship.missionGroup]?.outcomes?.[ship.id];
        if(ship.despawned&&outcome?.despawned||ship.wreckSeconds>=MISSION_WRECK_SECONDS&&outcome?.destroyed){changed=true;return false;}
        return true;
      }
      if(!live){
        if(['plundered','scuttled','recovered'].includes(ship.boardingState)||ship.missionCooperativePayload){changed=true;return false;}
        if(ship.disabled&&ship.missionRole!==undefined)delete ship.missionRole;
      }
      return true;
    });
    if(changed)world.traffic=keep;
  }
}

export function rememberMissionEntities(region,run){
  // Observation can run independently of movement, including after a gate
  // transfer. Rebuild once per world and preserve traffic order for strain.
  const worlds=new Map(),observed=[];
  for(const [group,record] of Object.entries(run.groups)){
    record.outcomes??={};
    const world=region.get(record.systemId);
    if(!worlds.has(world))worlds.set(world,{byId:missionTrafficIndex(world),strained:world.traffic.filter(entry=>entry.wardStrain>0)});
    const {byId,strained}=worlds.get(world);
    if(strained.length||run.wardStrain)syncWardStrain(run,group,strained.filter(entry=>record.ids.includes(entry.id)));
    for(const id of record.ids){
      const ship=byId.get(id);
      if(ship){rememberOutcome(record,ship);observed.push(ship);if(ship.destroyed)buildingLost(region.missionGraph,run,ship);}
    }
  }
  return observed;
}

