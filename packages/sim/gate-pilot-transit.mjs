import {gateSpeedLimit,gateActivity,gateChargeSweep,gateExitDistance,gateExitSpeed,gateSlots,gateStageGrace,transitEase,vortexSeconds,wingStageWindow} from './jump-timing.mjs';
import {arrivalPose,gateFunnelPoint,runHeading,runPoint} from './gate-run.mjs';
import {gateDir,gatePoint,gateYaw,gateYawOf} from './gate-frame.mjs';
import {gateClearanceDistance,isStaged,slotPosition,stagingHelm,steeringInput} from './gate-staging.mjs';
import {otherShips,planAvoidance} from './gate-avoidance.mjs';
import {boostAutopilotPower,latchedInput,restoreAutopilotPower,stepPilotMotion} from './flight.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {createInstance,detachMember,etaSeconds,exitIndex,holdSeconds,hyperLaneOfFit,hyperRatingOfFit,hyperSeat,inHyper,joinableInstance,joinInstance,reservedExits,stepMember,updateWindows} from './hyperspace.mjs';
import {duelOpponent} from './pilot-duels.mjs';
import {stepLaneWorld} from './hyperspace-lane-world.mjs';
import {defeatFight,finishFight,isDefeated,leaveFight,stepFight,tickAmbush,tickFight} from './hyperspace-ambush.mjs';
import {startFollow,stepFollow} from './hyperspace-wing.mjs';
import {stepBeacons} from './hyperspace-beacons.mjs';
import {beginSkip,blindExitIndex,lane,shareRanges,stepLane,useFlightStep} from './hyperspace-lane.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {simRandom} from './sim-random.mjs';
import {eliteCourierExit} from './elite-system-traits.mjs';

useFlightStep(stepPilotMotion);

// Gate travel for player ships, in two parts.
//  1. Staging: pilot.gateStage. The ship flies itself to a slot on the ring in front of the gate on its
//     own thrust and turn limits (pilot.gateHelm is ordinary stick input, see gate-staging.mjs). The pilot
//     stays in command: steering cancels it. No queue; the only shared resource is the slot.
//  2. Transit: pilot.jump. Once staged and confirmed, the batch charges for gateChargeSweep, then every
//     member accelerates along its own lane into the vortex. At the far gate the ship emerges at gateExitSpeed.
export const gateJumpSeconds=gateChargeSweep+vortexSeconds;
const arrivalWarmup=.65;
const epsilon=1e-9;
const curve=(from,to,fraction)=>from+(to-from)*fraction;
const angle=(from,to,fraction)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*fraction;
const stageGraceSeconds=gateStageGrace;

export function pilotCanFly(pilot) {
  return !!pilot && !pilot.disabled && !pilot.docked && !pilot.jump && !pilot.trainingRecoverySeconds && !pilot.hyper?.fight;
}

// Anything between "jump requested" and "control returned at the far gate".
export function pilotInTransit(pilot) {
  return !!pilot && !!(pilot.jump || pilot.gateStage);
}

// Wingmates join a wing jump only from inside the gate envelope at a manageable speed (unchanged safety rule).
export function pilotGateReady(world,pilot,withinSiteRange) {
  return pilotCanFly(pilot) && !pilot.gateStage && pilot.speed<=gateSpeedLimit && withinSiteRange(pilot,world.gate);
}

export function cancelStaging(pilot,message) {
  if(!pilot)return;
  pilot.gateStage=null;
  delete pilot.gateHelm;
  restoreAutopilotPower(pilot);
  if(message)pilot.jumpMessage=message;
}

function usedSlots(world,ownBatch) {
  const used=new Set();
  for(const pilot of world.pilots.values()) {
    // A ship in hyperspace has left the gate: its slot is free.
    const slot=pilot.gateStage?.slot ?? (pilot.jump?.phase==='hyperspace'?undefined:pilot.jump?.slot);
    const batch=pilot.gateStage?.batch ?? pilot.jump?.batch;
    if(slot!==undefined && batch!==ownBatch)used.add(slot);
  }
  return used;
}

// Each ship takes the free slot nearest to where it is; ties go to the lower index. Deterministic.
function assignSlots(world,pilots,batch) {
  const used=usedSlots(world,batch),result=[];
  for(const pilot of pilots) {
    const approachDistance=gateClearanceDistance(pilot);
    let best=-1,bestDistance=Infinity;
    for(let slot=0;slot<gateSlots.length;slot++) {
      if(used.has(slot))continue;
      const spot=slotPosition(world.gate,slot,approachDistance);
      const distance=Math.hypot(pilot.x-spot.x,pilot.y-spot.y,pilot.z-spot.z);
      if(distance<bestDistance-1e-9){best=slot;bestDistance=distance;}
    }
    if(best<0)return null;
    used.add(best);result.push(best);
  }
  return result;
}

// A ship sphere ([x,y,z,r,ship,underway] from planAvoidance) of a disabled ship (at one of `wrecks`) that covers `spot`.
function slotHeld(obstacles,spot,wrecks) {
  return (obstacles ?? []).some(([x,y,z,r,ship,underway])=>ship && !underway && Math.hypot(spot.x-x,spot.y-y,spot.z-z)<r &&
    wrecks.some(w=>Math.hypot(w.x-x,w.y-y,w.z-z)<2));
}
// The helm stands off from a ship sitting on the staging slot until it moves on. A disabled ship never moves on, so the
// stage takes the nearest free slot clear of it instead. Any other ship keeps the stand-off (traffic passes, a fleet holding
// at the gate leaves). Deterministic; nothing changes when no free slot is clear.
function reslotIfHeld(world,pilot,stage) {
  if(!(stage.obstacles ?? []).some(([x,y,z,r,ship,underway])=>ship && !underway && Math.hypot(stage.target.x-x,stage.target.y-y,stage.target.z-z)<r))return;// cheap test first: nothing parked on the slot
  const wrecks=otherShips(world,pilot).filter(ship=>ship.disabled && Number.isFinite(ship.x));
  if(!wrecks.length || !slotHeld(stage.obstacles,stage.target,wrecks))return;
  const used=usedSlots(world,stage.batch);
  for(const other of world.pilots.values())if(other!==pilot && other.gateStage?.batch===stage.batch)used.add(other.gateStage.slot);
  let best=-1,bestDistance=Infinity;
  for(let slot=0;slot<gateSlots.length;slot++) {
    if(slot===stage.slot || used.has(slot))continue;
    const spot=slotPosition(world.gate,slot,stage.approachDistance);
    if(slotHeld(stage.obstacles,spot,wrecks))continue;
    const distance=Math.hypot(pilot.x-spot.x,pilot.y-spot.y,pilot.z-spot.z);
    if(distance<bestDistance-1e-9){best=slot;bestDistance=distance;}
  }
  if(best<0)return;
  stage.slot=best;stage.target=slotPosition(world.gate,best,stage.approachDistance);stage.staged=false;
}

// Start (or restart) staging for one ship or a wing. Returns false when every slot is taken.
export function beginStaging(world,pilots,route,{batch,armed=false,auto=false,wing=false,roads=[]}={}) {
  const slots=assignSlots(world,pilots,batch);
  if(!slots) {for(const pilot of pilots)pilot.jumpMessage='Every staging slot at the gate is taken.';return false;}
  for(const [index,pilot] of pilots.entries()) {
    const approachDistance=gateClearanceDistance(pilot),target=slotPosition(world.gate,slots[index],approachDistance);
    pilot.gateStage={batch,lead:pilots[0].id,destination:route.destination,path:route.path,slot:slots[index],target,approachDistance,
      armed,auto,wing,elapsed:0,staged:false,...(roads.length&&{roads}),...(gateYawOf(world.gate)&&{gateYaw:gateYawOf(world.gate)})};
    pilot.wingJumpReady=false;
    pilot.jumpMessage=armed?'Flight computer is flying to the gate staging point.':'Course engaged. Hold at the staging point and confirm the jump.';
  }
  return true;
}

// Before the world step: drop invalid staging, hand the helm back on steering, else set the autopilot helm.
export function prepareGateStaging(region,world,{resolvePath,dt=1/30}) {
  for(const pilot of world.pilots.values()) {
    const stage=pilot.gateStage;
    if(!stage){if(pilot.gateHelm)delete pilot.gateHelm;restoreAutopilotPower(pilot);continue;}
    // Invalid flight or clearance ends the course; a pilot taking the helm pauses it.
    if(!pilotCanFly(pilot)){
      cancelStaging(pilot,pilot.docked?'':'Gate staging cancelled.');
      pilot.course=null;
      continue;
    }
    if(pilot.fullMomentum){cancelStaging(pilot,'Gate autopilot is unavailable in full-momentum flight.');pilot.course=null;continue;}
    if(!resolvePath(region,world,pilot,stage)){
      cancelStaging(pilot,'Clearance withdrawn. Staging cancelled.');
      if(pilot.course)pilot.course=null;
      continue;
    }
    if(stage.elapsed>=stageGraceSeconds && steeringInput(latchedInput(pilot.input,pilot.latch))) {
      cancelStaging(pilot,'Autopilot released · you have the helm.');
      if(pilot.course){pilot.course.auto=false;pilot.course.engage=false;}
      continue;
    }
    if(!planAvoidance(world,pilot,stage,dt)) {
      cancelStaging(pilot,'Autopilot cannot find a clear way to the gate · you have the helm.');
      pilot.course=null;
      continue;
    }
    reslotIfHeld(world,pilot,stage);
    boostAutopilotPower(pilot);
    pilot.gateHelm=stagingHelm(pilot,stage.target,world.gate,stage);
  }
}

// The run in is a straight line from the staging slot to the funnel point (gate-run.mjs: the dark throat the client draws at the narrow
// end of the vortex), flown with constant acceleration. Slots are off the axis (up to 110 m), so the line is slightly diagonal; the nose turns
// onto it while the gate charges, and the ship flies at the middle of the funnel.
export {runHeading};
function departurePose(world,pilot) {
  const jump=pilot.jump,gate=world.gate,{elapsed,from}=jump;
  const aim=runHeading(from,gateFunnelPoint(gate));
  if(elapsed<gateChargeSweep) {
    jump.phase='charging';
    const turn=transitEase(elapsed/gateChargeSweep);
    return {...from,yaw:angle(from.yaw,aim.yaw,turn),pitch:curve(from.pitch,aim.pitch,turn),roll:curve(from.roll || 0,0,turn)};
  }
  jump.phase='crossing';
  const run=elapsed-gateChargeSweep;
  const t=Math.min(1,run/vortexSeconds);
  const along=t*t;
  return {...runPoint(from,gate,along),yaw:aim.yaw,pitch:aim.pitch,roll:0};
}

function applyPose(pilot,pose,dt) {
  const {x,y,z}=pilot;
  Object.assign(pilot,pose,{vx:(pose.x-x)/dt,vy:(pose.y-y)/dt,vz:(pose.z-z)/dt});
  pilot.speed=Math.hypot(pilot.vx,pilot.vy,pilot.vz);
}

function groupIn(world,batch) {
  return [...world.pilots.values()].filter(pilot=>pilot.jump?.batch===batch);
}

export function pilotReservedSystems(region) {
  const reserved=new Set();
  for(const world of region.values())for(const pilot of world.pilots.values()) {
    const jump=pilot.jump;
    // In hyperspace neither gate is held: the destination is reserved only from exitLeadSeconds before the exit.
    if(!jump || jump.phase==='hyperspace')continue;
    reserved.add(world.systemId);
    if(jump.phase!=='arriving')reserved.add(jump.destination);
  }
  for(const id of reservedExits(region))reserved.add(id);
  return reserved;
}

export function playerGateActivity(world,region) {
  const jumps=[...world.pilots.values()].filter(p=>p.jump && !['arriving','hyperspace'].includes(p.jump.phase)).map(p=>p.jump);
  const open=jumps.filter(j=>j.phase==='crossing').sort((a,b)=>b.elapsed-a.elapsed)[0];
  if(open)return gateActivity('open',open.elapsed-gateChargeSweep,open.side,'departing');
  const charging=jumps.sort((a,b)=>b.elapsed-a.elapsed)[0];
  if(charging)return gateActivity('charging',charging.elapsed,charging.side,'departing');
  const arriving=[...world.pilots.values()].find(p=>p.jump?.phase==='arriving')?.jump;
  if(arriving)return gateActivity('open',arrivalWarmup+arriving.elapsed,-1,'arriving');
  for(const source of region.values())for(const pilot of source.pilots.values()) {
    const incoming=pilot.jump;
    if(!incoming || incoming.destination!==world.systemId || !['charging','crossing'].includes(incoming.phase))continue;
    const untilOpen=incoming.remaining-arrivalWarmup;
    if(untilOpen<=0)return gateActivity('open',-untilOpen,-1,'arriving');
    if(untilOpen<=gateChargeSweep)return gateActivity('charging',gateChargeSweep-untilOpen,-1,'arriving');
  }
}

function availableLane(world,used,slot,distance=gateExitDistance) {
  const candidates=[slot,...gateSlots.keys()].filter(i=>!used.has(i));
  const free=candidates.find(i=>{
    const [x,y]=gateSlots[i],lane=gatePoint(world.gate,x,y,-distance);
    return [...world.pilots.values()].every(pilot=>pilot.jump || pilot.docked ||
      Math.hypot(...[0,1,2].map(i=>[pilot.x,pilot.y,pilot.z][i]-[lane.x,lane.y,lane.z][i]))>=36);
  });
  return free ?? candidates[0] ?? slot;
}

function commit(world,members) {
  for(const pilot of members) {
    const stage=pilot.gateStage;
    const {x,y,z,yaw,pitch,roll}=pilot;
    pilot.vx=pilot.vy=pilot.vz=pilot.speed=pilot.throttle=0;
    pilot.jump={batch:stage.batch,destination:stage.destination,path:stage.path,...(stage.roads&&{roads:stage.roads}),phase:'charging',elapsed:0,
      remaining:gateJumpSeconds,side:-1,slot:stage.slot,from:{x,y,z,yaw,pitch,roll}};
    if(pilot.course && stage.armed)pilot.course.auto=true;
    cancelStaging(pilot);
    pilot.jumpMessage='Gate charging.';
  }
}

function tickStaging(region,world,dt,{evacBusy,clearInput}) {
  const batches=new Map();
  for(const pilot of world.pilots.values()) {
    const stage=pilot.gateStage;
    if(!stage)continue;
    stage.elapsed+=dt;
    stage.staged=isStaged(pilot,stage.target,world.gate);
    if(!batches.has(stage.batch))batches.set(stage.batch,[]);
    batches.get(stage.batch).push(pilot);
  }
  for(const [batch,members] of batches) {
    const lead=members.find(p=>p.id===members[0].gateStage.lead);
    if(!lead) {
      // The lead steered away or left: the wing jump is off. Each wingmate keeps no half-armed jump.
      for(const pilot of members)cancelStaging(pilot,'The wing lead left staging. Wing jump cancelled.');
      continue;
    }
    const stage=lead.gateStage;
    if(!stage.armed || !lead.gateStage.staged)continue;
    const wait=members.length>1 && !members.every(p=>p.gateStage.staged) && stage.elapsed<wingStageWindow;
    if(wait)continue;
    const next=region.get(stage.destination);
    if(!next || evacBusy(world) || evacBusy(next)) {
      for(const pilot of members)pilot.jumpMessage='Staged. Waiting for the scripted convoy crossing to clear.';
      continue;
    }
    const going=members.filter(p=>p.gateStage.staged);
    for(const pilot of members)if(!going.includes(pilot))cancelStaging(pilot,'Not staged in time. The wing jumped without you.');
    for(const pilot of going)clearInput(world,pilot.id);
    commit(world,going);
  }
}

// Velocity of a ship leaving a gate's lane inward, `speed` metres a second down the axis.
const exitVelocity=(gate,speed)=>{const v=gateDir(gate,0,0,-speed);return {vx:v.x,vy:v.y,vz:v.z};};
const nameIn=(region,id,systemNames)=>region.get(id)?.name || systemNames?.[id] || id;
const lanesOf=(map,id)=>{if(!map.has(id))map.set(id,new Set());return map.get(id);};

// Move one ship from its home world to the exit world: customs at the new gate, a free lane, the arriving script.
// `stops` are the worlds to run customs for, in order; `previous` is the system the ship came from.
function emerge(region,home,passenger,stops,previous,assigned,{clearInput,customsArrival,systemNames,completedHop}) {
  const pending=passenger.jump;
  clearInput(home,passenger.id);
  home.pilots.delete(passenger.id);
  let from=previous;
  for(const stop of stops) {
    Object.assign(passenger,{x:stop.gate.x,y:stop.gate.y,z:stop.gate.z});
    customsArrival(from,stop,passenger);
    from=stop.systemId;
  }
  const next=stops.at(-1);
  const exitDistance=gateClearanceDistance(passenger,gateExitDistance);
  const slot=availableLane(next,assigned,pending.slot,exitDistance);
  assigned.add(slot);
  const [x,y]=gateSlots[slot];
  Object.assign(passenger,gatePoint(next.gate,x,y,0),{
    yaw:gateYaw(next.gate,Math.PI),pitch:0,roll:0,...exitVelocity(next.gate,gateExitDistance/vortexSeconds),speed:gateExitDistance/vortexSeconds,
    jump:{...pending,destination:next.systemId,phase:'arriving',elapsed:0,remaining:vortexSeconds,side:-1,slot,exitDistance},
    jumpMessage:'Emerging at the '+nameIn(region,next.systemId,systemNames)+' gate.',lockTarget:null,lockProgress:0});
  if(passenger.hyper?.eliteCourierAssistUntil)passenger.jump.courierExit=true;
  delete passenger.hyper;
  next.pilots.set(passenger.id,passenger);
  completedHop?.(next,passenger);
}

// A batch that has crossed an origin gate with two or more hops enters one hyperspace instance. The ships stay in
// their home world's pilot map (so every `!p.jump` guard still excludes them) until the exit.
function enterHyperspace(region,world,batch,{clearInput,systemNames}) {
  const first=batch[0].jump;
  const route=[world.systemId,...first.path];
  const entries=batch.map(pilot=>{
    const fit=resolvePilotLoadout(pilot),{range,traits}=hyperLaneOfFit(fit);
    // A damaged drive halves the rating until it is repaired in port.
    return {pilot,rating:hyperRatingOfFit(fit)*(pilot.driveDamaged?lane.damagedDriveFactor:1),range,traits};
  });
  // Not a wing, but leaving the same gate on the same route a few seconds apart: share the beam with the pilot already on it.
  const join=joinableInstance(region,route,batch,(a,b)=>duelOpponent(a)===b);
  const instance=join?.instance ?? createInstance(region,{batch:first.batch,route,entries,tick:world.tick});
  if(join)joinInstance(join.instance,join.leader,entries,join.beside);
  for(const pilot of batch) {
    clearInput(world,pilot.id);
    pilot.vx=pilot.vy=pilot.vz=pilot.speed=0;
    pilot.lockTarget=null;pilot.lockProgress=0;
    pilot.jump={...pilot.jump,phase:'hyperspace',elapsed:0,remaining:etaSeconds(instance,pilot.hyper),side:-1,
      instance:instance.id,exit:route.at(-1)};
    pilot.jumpMessage=join?'Joined '+(join.leader.name || 'another pilot')+'\'s beam lane to '+nameIn(region,route.at(-1),systemNames)+'.'
      :'Entering hyperspace · beacon lane to '+nameIn(region,route.at(-1),systemNames)+'.';
  }
  // A pilot who jumped after a friend flies to them at once.
  if(join)for(const pilot of batch) {
    const mate=pilot.course?.follow && hyperSeat(region,instance,pilot.course.follow)?.pilot;
    if(mate?.hyper)startFollow(pilot,mate);
  }
  if(join)for(const id of join.instance.members) {
    const mate=hyperSeat(region,join.instance,id)?.pilot;
    if(mate && !batch.includes(mate))mate.jumpMessage=(batch.map(pilot=>pilot.name || 'A pilot').join(', '))+' joined your beam lane.';
  }
}

function nodeEvent(region,pilot,instance,index,{customsArrival,systemNames}) {
  const stop=region.get(instance.route[index]);
  if(!stop)return;
  const pose={x:pilot.x,y:pilot.y,z:pilot.z};
  Object.assign(pilot,{x:stop.gate.x,y:stop.gate.y,z:stop.gate.z});
  customsArrival(instance.route[index-1],stop,pilot);
  Object.assign(pilot,pose);
  (pilot.hyper.passed ??= []).push(instance.route[index]);
  pilot.jumpMessage='Passing '+nameIn(region,instance.route[index],systemNames)+'.';
}

function completeLaneHops(region,home,pilot,instance,first,last,{completedHop,resolvePath}) {
  if(!completedHop || !pilot.account?.hires?.length || first>last)return;
  const pose={x:pilot.x,y:pilot.y,z:pilot.z};
  try{
    for(let index=first;index<=last;index++){
      const stop=resolvePath(region,home,pilot,{path:instance.route.slice(1,index+1)})?.at(-1);
      if(!stop)break;
      // Use the hop's local market if a crew finishes its contract here.
      Object.assign(pilot,{x:stop.gate.x,y:stop.gate.y,z:stop.gate.z});
      completedHop(stop,pilot);
    }
  }finally{Object.assign(pilot,pose);}
}

// The lane closed or clearance lapsed: the ship comes out where it went in, never lost.
function returnToOrigin(region,home,pilot,assigned,{systemNames}) {
  const used=lanesOf(assigned,home.systemId);
  const slot=availableLane(home,used,pilot.jump.slot);
  used.add(slot);
  const [x,y]=gateSlots[slot];
  Object.assign(pilot,gatePoint(home.gate,x,y,0),{yaw:gateYaw(home.gate,Math.PI),pitch:0,roll:0,...exitVelocity(home.gate,gateExitDistance/vortexSeconds),
    speed:gateExitDistance/vortexSeconds,course:null,
    jump:{...pilot.jump,destination:home.systemId,phase:'arriving',elapsed:0,remaining:vortexSeconds,side:-1,slot},
    jumpMessage:'The lane closed behind you. Clearance withdrawn · emerging at the '+nameIn(region,home.systemId,systemNames)+' gate.'});
  delete pilot.hyper;
}

// Blind exit (owner 2026-12-04): Shift+X on the lane, or past the edge of hyperspace. The pilot leaves through the exit vortex at a
// random point in the route system nearest their last position on the beam, a seeded 40 to 90 percent of the way from the system
// centre to its boundary and clear of the planet, stations and the gate (encounterPositionClear). No damage. Replaces the old lock-loss exit.
export const blindArrivalFraction=[.4,.9];
const blindTries=24,blindClearanceM=400;
export function blindArrivalPoint(world) {
  const random=simRandom(world);
  for(let i=0;i<blindTries;i++) {
    const radius=SYSTEM_RADIUS*(blindArrivalFraction[0]+(blindArrivalFraction[1]-blindArrivalFraction[0])*random());
    const bearing=random()*Math.PI*2,lift=(random()-.5)*.4;
    const flat=Math.cos(lift)*radius;
    const spot={x:Math.sin(bearing)*flat,y:Math.sin(lift)*radius,z:Math.cos(bearing)*flat};
    if(encounterPositionClear(world,spot,blindClearanceM))return {...spot,yaw:Math.atan2(-spot.x,-spot.z)};
  }
  return null;
}

// Throw one member out of the lane. Returns false (and leaves the member on the lane) when it cannot be placed.
function blindExit(region,home,pilot,instance,assigned,hooks,reason) {
  const member=pilot.hyper,index=blindExitIndex(instance,member);
  const stops=index===0?[home]:hooks.resolvePath(region,home,pilot,{path:instance.route.slice(1,index+1)});
  const target=stops?.at(-1);
  const spot=target && blindArrivalPoint(target);
  detachMember(region,pilot.id);
  if(!spot){returnToOrigin(region,home,pilot,assigned,hooks);return true;}
  hooks.clearInput(home,pilot.id);
  home.pilots.delete(pilot.id);
  if(index>0) {
    // Customs as at a gate arrival, run at the system's gate pose before the ship is placed.
    Object.assign(pilot,{x:target.gate.x,y:target.gate.y,z:target.gate.z});
    hooks.customsArrival(instance.route[index-1],target,pilot);
  }
  Object.assign(pilot,{x:spot.x,y:spot.y,z:spot.z,yaw:spot.yaw,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,jump:null,course:null,gateStage:null,
    lockTarget:null,lockProgress:0,docked:false,
    jumpMessage:(reason==='edge'?'You flew past the edge of hyperspace. ':'Blind exit. ')+'Dropped out of hyperspace in the '+nameIn(region,instance.route[index],hooks.systemNames)+' system.'});
  delete pilot.hyper;
  target.pilots.set(pilot.id,pilot);
  // Dropping out adds no day for a waypoint already passed on the beam.
  if(reason==='manual' && index>member.node)hooks.completedHop?.(target,pilot);
  return true;
}

function skipRequested(region,home,pilot,instance,hooks) {
  if(!pilot.hyperSkipRequested)return;
  pilot.hyperSkipRequested=false;
  const member=pilot.hyper;
  const skipped=beginSkip(instance,member);
  if(skipped<0){pilot.jumpMessage='A hop skip is not available here.';return;}
  member.skipsUsed=(member.skipsUsed ?? 0)+1;
  // E10: a hop skip no longer moves the Shadow lean of the system it skips.
  pilot.jumpMessage='Running dark past '+nameIn(region,instance.route[skipped],hooks.systemNames)+'.';
}

const laneWorldFailed=new WeakSet();
function tickHyperspace(region,dt,hooks) {
  const hyper=region.hyper;
  if(!hyper)return;
  const assigned=new Map();
  for(const instance of Object.values(hyper.instances)) {
    instance.tick++;
    let lead=0;
    // An ambush (hyperspace-ambush.mjs): warn, contact and the temporary combat world run before the members step.
    tickAmbush(region,instance,hooks,dt);
    tickFight(region,instance,dt);
    shareRanges(instance.members.map(id=>hyperSeat(region,instance,id)?.pilot.hyper).filter(Boolean));
    for(const id of [...instance.members]) {
      const seat=hyperSeat(region,instance,id);
      const home=seat?.home,pilot=seat?.pilot;
      if(!pilot || !inHyper(pilot) || pilot.hyper.instance!==instance.id){detachMember(region,id);continue;}
      const member=pilot.hyper;
      const previousNode=member.node;
      if(member.pendingNodes){
        for(const index of member.pendingNodes)nodeEvent(region,pilot,instance,index,hooks);
        delete member.pendingNodes;
      }
      let events,fightMessage=null;
      if(member.fight) {
        const step=stepFight(region,instance,seat,dt);
        if(step.shieldDrain)pilot.shield=Math.max(0,pilot.shield-(pilot.maxShield ?? 0)*step.shieldDrain);
        if(step.outcome==='defeated') {
          // The normal defeat flow has run in the combat world; the transit ends here and recovery continues at the nearest system.
          defeatFight(region,instance,seat,hooks);
          detachMember(region,id);
          continue;
        }
        if(!step.outcome){lead=Math.max(lead,member.s);continue;}
        // Escape, win or next beacon: back on the lane with the progress made.
        leaveFight(region,instance,seat,step.outcome);
        events=step.events;
        fightMessage=pilot.jumpMessage;
      } else {
        let positionM;
        if(member.state==='lane' && isDefeated(pilot)) {
          // Destroyed on the lane (a site's guards): the normal defeat flow has run in the lane world, as in a fight.
          defeatFight(region,instance,seat,hooks);
          detachMember(region,id);
          continue;
        }
        if(member.state==='lane') {
          skipRequested(region,home,pilot,instance,hooks);
          stepBeacons(instance,pilot,dt);
          if(!stepFollow(region,instance,{pilot,member,home},pilot.tickInput ?? pilot.input,dt)){lead=Math.max(lead,member.s);continue;}
          const result=stepLane(instance,member,pilot.tickInput ?? pilot.input,dt,pilot);
          positionM=result.positionM;
          if(result.shieldDrain)pilot.shield=Math.max(0,pilot.shield-(pilot.maxShield ?? 0)*result.shieldDrain);
          // Shift+X (hyperBlind message) or past the edge of hyperspace: thrown out at a random point of the nearest route system.
          const manual=pilot.hyperBlindRequested;
          pilot.hyperBlindRequested=false;
          if(result.blind || manual){blindExit(region,home,pilot,instance,assigned,hooks,manual?'manual':'edge');continue;}
        }
        events=stepMember(instance,member,dt,positionM);
      }
      for(const event of events)if(event.type==='node')nodeEvent(region,pilot,instance,event.index,hooks);
      // The monotonic waypoint index includes dark skips. Reserve the exit hop
      // until its destination has been revalidated and the ship is transferred.
      completeLaneHops(region,home,pilot,instance,previousNode+1,Math.min(member.node,exitIndex(instance,member)-1),hooks);
      // Customs held during a fight must not hide why the fight ended.
      if(fightMessage && events.some(event=>event.type==='node'))pilot.jumpMessage=fightMessage;
      lead=Math.max(lead,member.s);
      if(member.state==='lane') {
        pilot.jump.remaining=etaSeconds(instance,member);
        pilot.jump.exit=instance.route[exitIndex(instance,member)];
        continue;
      }
      // At the exit node. Wait up to holdSeconds for a busy gate, then come out in the next free lane.
      const index=exitIndex(instance,member),dest=region.get(instance.route[index]);
      if(dest && hooks.gateBusy?.(dest) && member.hold<holdSeconds) {
        member.state='holding';member.hold+=dt;
        pilot.jump.remaining=0;
        pilot.jumpMessage='Holding at '+nameIn(region,dest.systemId,hooks.systemNames)+' · the gate is busy.';
        continue;
      }
      const list=lanesOf(assigned,instance.route[index]);
      const stops=dest && hooks.resolvePath(region,home,pilot,{path:instance.route.slice(1,index+1)});
      detachMember(region,id);
      if(!stops){returnToOrigin(region,home,pilot,assigned,hooks);continue;}
      emerge(region,home,pilot,[stops.at(-1)],instance.route[index-1],list,hooks);
    }
    // The one lane world (hyperspace-lane-world.mjs): the sites' ships, point defence, auto turrets, secondaries and NPC fire, the ordinary tick.
    try {
      stepLaneWorld(region,instance,hooks,dt);
    } catch(error) {
      // One bad instance logs once, not every tick; the other lanes go on.
      if(!laneWorldFailed.has(instance)){laneWorldFailed.add(instance);console.error('lane world',instance.id,error);}
    }
    if(instance.members.length)updateWindows(instance,lead);
    if(hyper.instances[instance.id])finishFight(region,instance);
  }
}

export function tickPlayerJumps(region,dt,{evacBusy=()=>false,gateBusy=()=>false,resolvePath,clearInput,customsArrival,systemNames,arrived,registerCombat,completedHop}) {
  const handled=new Set();
  for(const world of region.values())tickStaging(region,world,dt,{evacBusy,clearInput});
  tickHyperspace(region,dt,{gateBusy:world=>evacBusy(world) || gateBusy(world),resolvePath,clearInput,customsArrival,systemNames,registerCombat,completedHop});
  for(const world of region.values()) {
    for(const pilot of [...world.pilots.values()]) {
      const jump=pilot.jump;
      if(!jump || jump.phase==='hyperspace' || handled.has(jump.batch))continue;
      handled.add(jump.batch);
      const batch=groupIn(world,jump.batch);
      if(jump.phase==='arriving') {
        for(const passenger of batch) {
          const arrival=passenger.jump;
          // The ship is put at its lane when the jump resolves; the first tick starts it at the funnel point (no speed spike).
          if(!arrival.opened){arrival.opened=true;Object.assign(passenger,arrivalPose(world.gate,...gateSlots[arrival.slot],0));}
          arrival.elapsed=Math.min(vortexSeconds,arrival.elapsed+dt);
          arrival.remaining=vortexSeconds-arrival.elapsed;
          const [x,y]=gateSlots[arrival.slot],gate=world.gate,distance=arrival.exitDistance??gateExitDistance;
          const t=arrival.elapsed/vortexSeconds;
          // Released fast out of the funnel, easing down to the modest exit speed at the lane end (the whole line, funnel to lane end).
          const funnel=gateFunnelPoint(gate),laneEnd=gatePoint(gate,x,y,-distance),line=Math.hypot(laneEnd.x-funnel.x,laneEnd.y-funnel.y,laneEnd.z-funnel.z);
          const first=2*line/vortexSeconds-gateExitSpeed;
          const along=first*arrival.elapsed+(gateExitSpeed-first)*arrival.elapsed*arrival.elapsed/(2*vortexSeconds);
          applyPose(passenger,{...arrivalPose(gate,x,y,t>=1?1:along/line,distance),roll:0},dt);
          if(arrival.remaining<=epsilon) {
            passenger.jump=null;
            if(arrival.courierExit)eliteCourierExit(world,passenger);
            Object.assign(passenger,exitVelocity(gate,gateExitSpeed));passenger.speed=gateExitSpeed;
            passenger.jumpMessage='Arrived in '+(world.name || systemNames[world.systemId])+'.';
            arrived?.(region,world,passenger);
          }
        }
        continue;
      }
      for(const passenger of batch) {
        const pending=passenger.jump;
        pending.elapsed=Math.min(gateJumpSeconds,pending.elapsed+dt);
        pending.remaining=gateJumpSeconds-pending.elapsed;
        applyPose(passenger,departurePose(world,passenger),dt);
        if(pending.phase==='charging')passenger.vx=passenger.vy=passenger.vz=passenger.speed=0;
      }
      if(jump.remaining>epsilon)continue;
      const resolved=batch.map(passenger=>resolvePath(region,world,passenger,passenger.jump));
      if(resolved.some(stops=>!stops)) {
        for(const passenger of batch) {
          passenger.jump=null;
          passenger.vx=passenger.vy=passenger.vz=passenger.speed=0;
          passenger.jumpMessage='Clearance withdrawn. Transit aborted.';
          if(passenger.course)passenger.course=null;
        }
        continue;
      }
      for(const passenger of batch)passenger.prizeTravelRevision=(passenger.prizeTravelRevision??0)+1;
      // Two or more hops: the lane. A single hop keeps the instant swap.
      if(jump.path.length>=2) {
        enterHyperspace(region,world,batch,{clearInput,systemNames});
        continue;
      }
      const assigned=new Set();
      for(const [i,passenger] of batch.entries())emerge(region,world,passenger,resolved[i],world.systemId,assigned,{clearInput,customsArrival,systemNames,completedHop});
    }
  }
}
