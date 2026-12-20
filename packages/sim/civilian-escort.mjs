import {encounterPositionClear,encounterRouteClear} from './encounter-locations.mjs';
import {gatePoint} from './gate-frame.mjs';
import {interactionPoint,interactionRadius} from './site-range.mjs';
import {gateApproachDistance} from './jump-timing.mjs';

const convoySpeed=66;
const receiverSpeed=90;
const coverGrace=5;
const minimumEscortSeconds=3;
const checkInterval=1;
const proximity=20;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const available=ship=>ship&&!ship.destroyed&&!ship.disabled&&ship.hull>0;
const stop=ship=>{ship.vx=ship.vy=ship.vz=0;};

function lateral(from,to,gap,side){
  const dx=to.x-from.x,dz=to.z-from.z,span=Math.hypot(dx,dz)||1;
  return {x:to.x+gap*side*dz/span,y:to.y+25,z:to.z-gap*side*dx/span};
}

function clinicRoute(world,ship,heading,nearby){
  const port=world.systemId==='epsilon'&&world.sites.find(site=>site.id==='station'&&!site.surface);
  if(!port)return;
  const dock=interactionPoint(port),[dx,dy,dz]=port.departure??[0,0,1],span=Math.hypot(dx,dy,dz)||1;
  const release=interactionRadius(port)+240;
  for(const offset of [180,-180,310,-310,0]){
    const launchPoint=reach=>({x:dock.x+dx*reach/span+offset,y:dock.y+dy*reach/span,z:dock.z+dz*reach/span});
    const berth=launchPoint(release),exit=launchPoint(release+180);
    if(nearby.some(other=>distance(other,berth)<150)||
      !encounterPositionClear(world,berth,90)||!encounterRouteClear(world,berth,exit,90))continue;
    for(const turn of [0,.55,-.55,1.1,-1.1,1.65,-1.65,Math.PI]){
      const yaw=heading+turn;
      const waypoint={x:ship.x+Math.sin(yaw)*1050,y:ship.y+80,z:ship.z+Math.cos(yaw)*1050};
      for(const side of [1,-1]){
        const receiverWaypoint=lateral(ship,waypoint,110,side);
        if(encounterRouteClear(world,ship,waypoint,125)&&encounterRouteClear(world,exit,receiverWaypoint,100))
          return {kind:'clinic',receiverName:'Clinic shuttle Mercy',destinationName:'Babylon 5 clinic rendezvous',
            waypoint,receiverWaypoint,origin:berth,exit};
      }
    }
  }
}

function gateRoute(world,ship){
  if(!world.gate)return;
  for(const depth of [1350,1800,2300]){
    for(const side of [1,-1]){
      const waypoint=gatePoint(world.gate,side*1050,180,-depth);
      // Offer a local escort only if the meeting is a meaningful but short
      // flight. Long transits remain a separate quoted delivery.
      const length=distance(ship,waypoint);
      if(length<450||length>5300||!encounterRouteClear(world,ship,waypoint,125))continue;
      const receiverWaypoint=lateral(ship,waypoint,115,side);
      const origin=gatePoint(world.gate,side*1300,400,-depth-420);
      if(encounterRouteClear(world,origin,receiverWaypoint,100))
        return {kind:'gate',receiverName:'Relief cutter Wayfarer',destinationName:(world.gate.name??'Jumpgate')+' outbound holding area',
          waypoint,receiverWaypoint,origin,exit:gatePoint(world.gate,0,0,-gateApproachDistance)};
    }
  }
}

export function planCivilianEscort(world,ship,event,heading,nearby=[]){
  const medical=event.theme.id==='medical-transfer';
  const route=(medical&&clinicRoute(world,ship,heading,nearby))||gateRoute(world,ship);
  if(!route||nearby.some(other=>distance(other,route.origin)<150))return;
  return {...route,phase:route.kind==='clinic'?'launch':'waiting',grace:0,clearanceCheck:0,service:0,
    faction:medical?'civilian':'minbari',medical};
}

export function civilianEscortView(event,ship,receiver,pilot){
  const job=event.escort;
  if(!job)return;
  const departing=job.phase==='departing';
  const waypoint=departing?(job.exit??job.waypoint):job.waypoint;
  const ward=available(ship)?ship:available(receiver)?receiver:undefined;
  return {recipientId:job.receiverId,recipientName:job.receiverName,destinationName:departing?'Outbound jumpgate':job.destinationName,
    waypoint,distance:ward?Math.round(distance(ward,waypoint)):0,
    pilotDistance:Math.round(distance(pilot,waypoint)),phase:job.phase,hold:job.hold,
    ...(available(receiver)&&{recipientDistance:Math.round(distance(pilot,receiver))}),
    ...(departing&&{departing:true})};
}

function moveIfClear(world,job,ship,goal,speed,dt,steer){
  if(job.clearanceCheck<=0){
    job.clearanceCheck=checkInterval;
    job.routeBlocked=!encounterRouteClear(world,ship,goal,90);
  }
  if(job.routeBlocked){
    stop(ship);
    job.hold='Approach blocked. Waiting for clearance.';
  }else steer(ship,goal,speed,dt);
}

export function stepCivilianEscort(world,event,ship,receiver,dt,covered,steer,headForGate){
  const job=event.escort;
  if(job.phase==='complete'||job.phase==='onward'||job.failed)return;
  const gateConfirmed=job.kind==='gate'&&job.phase==='departing';
  if((!available(receiver)&&!job.receiverDeparted)||(!available(ship)&&!job.shipDeparted)){
    job.failed='Lost contact with '+(!available(receiver)&&!job.receiverDeparted?job.receiverName:'the transport')+'. Handoff cancelled.';
    return;
  }
  if(gateConfirmed){
    job.hold='Awaiting confirmed jumps for the courier and relief cutter.';
    if(job.receiverDeparted&&job.shipDeparted){
      job.phase='complete';
      job.hold=undefined;
      event.extracted=true;
    }
    return;
  }
  const accepted=event.rescue.crew.some(row=>row.answered&&!row.barred);
  job.clearanceCheck=Math.max(0,job.clearanceCheck-dt);
  job.hold=undefined;
  if(job.phase==='launch'){
    steer(receiver,job.exit,receiverSpeed,dt);
    if(distance(receiver,job.exit)<1){job.phase='waiting';stop(receiver);}
  }
  if(covered)job.grace=coverGrace;
  else job.grace=Math.max(0,job.grace-dt);
  if(!accepted||!job.grace){
    job.hold=accepted?'Holding for escort to return within 600 m.':'Waiting for an escort to accept.';
    ship.status=accepted?'Holding for escort':'Awaiting escort';
    stop(ship);
    return;
  }
  if(!covered)job.hold='Escort out of range. Slowing briefly to let it catch up.';
  const remaining=distance(ship,job.waypoint);
  if(remaining>=1){
    ship.status='Making for '+job.destinationName;
    const approachSpeed=Math.min(convoySpeed,Math.max(12,remaining*.20));
    moveIfClear(world,job,ship,job.waypoint,covered?approachSpeed:approachSpeed*.45,dt,steer);
  }else{
    stop(ship);
    ship.status='Holding at '+job.destinationName;
  }
  if(job.phase==='launch')return;
  steer(receiver,job.receiverWaypoint,receiverSpeed,dt);
  if(distance(ship,job.waypoint)>=proximity||distance(receiver,job.receiverWaypoint)>=proximity)return;
  job.phase='handoff';
  job.hold=job.medical&&job.kind==='clinic'?'Shuttle alongside. Securing the patient transfer.':'Relief cutter alongside. Confirming the departure plan.';
  if(!covered)return;
  stop(ship);
  stop(receiver);
  job.service+=dt;
  if(job.service<4)return;
  if(job.kind==='clinic'){
    job.phase='complete';
    job.hold=undefined;
    receiver.status='Patient secured · returning to Babylon 5';
    event.extracted=true;
  }else{
    for(const row of event.rescue.crew)row.atHandoff=civilianEscortEligible(row)&&job.elapsed-row.coverAt<=coverGrace;
    job.phase='departing';
    // Both ships enter the normal withdrawal queue. Completion waits for
    // each to physically transit, including when other traffic owns the gate.
    headForGate(ship);
    headForGate(receiver);
  }
}

export function stepClinicReturn(event,receiver,dt,steer){
  const job=event.escort;
  if(!available(receiver)||job.receiverDeparted)return;
  const goal=job.returningToBerth?job.origin:job.exit;
  steer(receiver,goal,receiverSpeed,dt);
  if(distance(receiver,goal)>=1)return;
  if(job.returningToBerth){receiver.missionDeparted=true;job.receiverDeparted=true;}
  else job.returningToBerth=true;
}

export function noteCivilianEscortDeparture(world,ship){
  const event=world.frontierEncounter,job=event?.escort;
  if(job?.phase!=='departing'||ship.frontierEventId!==event.id)return;
  if(ship.id===event.freighterId)job.shipDeparted=true;
  if(ship.id===job.receiverId)job.receiverDeparted=true;
}

export const civilianEscortEligible=row=>row.answered&&row.coveredSeconds>=minimumEscortSeconds&&!row.barred;
