import {launchFrame} from './combat-vectors.mjs';
import {arrivalPose} from './gate-run.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {flyToward} from './npc-performance.mjs';
import {worldBodies} from './planet-flight.mjs';
import {hasOwnJumpPoint} from './mission-transit.mjs';
import {OPEN_SECONDS,VORTEX_HOLD_SECONDS,beginJumpOut,markMissionDeparted,vortexRadius} from './jump-fx.mjs';

const live=ship=>ship&&!ship.destroyed&&ship.hull>0&&!ship.crippled&&!ship.disabled&&!ship.missionDeparted;
const size=ship=>hullBound(shipBoxes(ship))+12;
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const stop=ship=>{ship.vx=ship.vy=ship.vz=ship.speed=0;};
const coords=({x,y,z})=>[x,y,z];
const offset=(pose,x,y,z)=>launchFrame(pose,[x,y,z]);
const patience=60;

// One axial lane for the opener and parallel outer lanes for the rest.
// Size the aperture for both lateral clearance and the longest hull.
// Followers are staggered inside the existing four-second audio/FX cue.
function layout(leader,followers){
  const outer=Math.max(0,...followers.map(size)),center=size(leader);
  // Four side lanes per rank. A second rank follows the first through
  // the same mouth, keeping the aperture bounded even for eight escorts.
  const columns=Math.min(4,followers.length),gap=followers.length>columns?2*outer:0;
  const ring=Math.max(center+outer,outer/Math.sin(Math.PI/Math.max(2,columns)));
  const radius=Math.ceil(Math.max(vortexRadius(leader),ring+outer));
  const lanes=[{x:0,y:0,z:0},...followers.map((_,i)=>{
    const angle=(i%columns)*2*Math.PI/columns;
    return {x:ring*Math.cos(angle),y:ring*Math.sin(angle),z:i<columns?0:-gap};
  })];
  return {lanes,radius,gap,depth:Math.max(center,outer)+20};
}

function open(leader,followers,arriving,{lanes,radius,depth,gap}=layout(leader,followers)){
  const {yaw,pitch}=leader;
  let origin=leader;
  if(arriving){
    // Additional groups can join during this same effects list. Rebuild
    // from the authored exit, never from a previous generation's start.
    const fx=leader.missionVortex;
    const [x,y,z]=fx.shared?.target??fx.anchor.map((v,i)=>2*v-coords(leader)[i]);
    origin={x,y,z,yaw,pitch};
  }
  const mouth=offset(origin,0,0,arriving?-depth-gap:depth),frame={...mouth,yaw,pitch};
  for(const [index,ship] of [leader,...followers].entries()){
    const {x,y,z}=lanes[index],order=arriving?index:(index===0?followers.length:index-1);
    // Reused lanes translate together, preserving separation along the
    // axis. Their different depths stagger the actual crossing times.
    const start=OPEN_SECONDS+(gap?0:order*.12),end=VORTEX_HOLD_SECONDS-(gap?0:(followers.length-order)*.12);
    const target=coords(offset(frame,x,y,depth+gap+z));
    if(arriving){
      [ship.x,ship.y,ship.z]=coords(offset(frame,x,y,-depth+z));
      ship.inTransit=true;
    }
    stop(ship);
    ship.yaw=yaw;ship.pitch=pitch;ship.roll=0;
    ship.missionVortex={kind:arriving?'arrive':'depart',age:0,anchor:coords(mouth),radius,
      shared:{id:leader.id,yaw,pitch,start,end,target}};
    delete ship.missionForming;
  }
}

// A navy fleet on its way out (fleet-withdraw.mjs) uses the same lanes and the same mouth, without the mission's orders.
export const departureSlots=(leader,followers)=>layout(leader,followers).lanes.slice(1).map(({x,y,z})=>offset({...leader,roll:0},x,y,z));
export function openSharedDeparture(leader,followers){
  if(followers.length)open(leader,followers,false);
  else beginJumpOut(leader);
}

export function joinArrival(world,leader,wing){
  const fx=leader?.missionVortex;
  if(!live(leader)||!world.traffic.includes(leader)||!hasOwnJumpPoint(leader.hullId)||fx?.kind!=='arrive'||fx.age!==0){
    // Pinned saves may have lost an opener. A follower never substitutes a drive.
    for(const ship of wing){
      if(!world.gate){markMissionDeparted(ship);continue;}
      ship.inTransit=true;
      ship.missionGateIncoming={phase:'waiting',elapsed:0};
      Object.assign(ship,arrivalPose(world.gate,0,0,0));
    }
    return;
  }
  const previous=world.traffic.filter(s=>s!==leader&&s.missionVortex?.shared?.id===leader.id&&s.missionVortex.kind==='arrive');
  open(leader,[...previous,...wing],true);
}

function fallback(world,ship){
  delete ship.missionForming;
  if(!live(ship))return;
  if(!world.gate&&!hasOwnJumpPoint(ship.hullId))markMissionDeparted(ship);
  else ship.missionDepart=true;
}

export function orderSharedDeparture(world,leaders,escorts){
  // An order racing a gate arrival can't redirect a hull in the throat.
  // Let it finish emerging, then use the ordinary route out.
  for(const ship of [...leaders,...escorts]){
    if(live(ship)&&world.traffic.includes(ship)&&(ship.missionGateIncoming||ship.missionGateArrive))ship.missionDepart=true;
  }
  const ready=ship=>live(ship)&&world.traffic.includes(ship)&&!ship.missionRetiring&&!ship.missionGateRun&&!ship.missionGateDone&&
    !ship.missionGateIncoming&&!ship.missionGateArrive&&!ship.missionForming&&ship.missionVortex?.kind!=='depart';
  const leader=leaders.find(ship=>ready(ship)&&hasOwnJumpPoint(ship.hullId));
  const followers=[...leaders,...escorts].filter(ship=>ship!==leader&&ready(ship));
  if(!leader){
    for(const ship of followers)fallback(world,ship);
    return;
  }
  for(const ship of [leader,...followers]){
    ship.missionForming={leader:leader.id,elapsed:0};
    Object.assign(ship,{aggressor:null,npcTarget:null,alertSeconds:0,missionHoldFire:true,status:'Forming for a jump'});
  }
}

// Run once before ordinary movement, even after the last player disconnects.
// A fleet approaches its slots in real space. Only the crossing itself is
// scripted. Stragglers resume ordinary retirement when the window expires.
export function stepSharedDepartures(starts,dt){
  const orders=new Map();
  for(const [ship,{world}] of starts){
    const fx=ship.missionVortex;
    if(fx?.shared&&!live(ship)){delete ship.missionVortex;delete ship.inTransit;}
    else if(fx?.shared&&fx.kind==='depart'&&fx.age<OPEN_SECONDS&&!live(world.traffic.find(s=>s.id===fx.shared.id))){
      // A point that has already opened can finish its crossing without the opener.
      delete ship.missionVortex;
      fallback(world,ship);
    }
    const id=ship.missionForming?.leader;
    if(!id)continue;
    if(!live(ship)){delete ship.missionForming;continue;}
    if(!orders.has(id))orders.set(id,{world,ships:[]});
    orders.get(id).ships.push(ship);
  }
  for(const [id,{world,ships}] of orders){
    const leader=ships.find(ship=>ship.id===id);
    if(!leader){
      for(const ship of ships)fallback(world,ship);
      continue;
    }
    if(ships.some(ship=>ship.missionVortex?.kind==='arrive'))continue;
    const followers=ships.filter(ship=>ship!==leader);
    if(!followers.length){
      delete leader.missionForming;
      beginJumpOut(leader);
      continue;
    }
    stop(leader);
    const plan=layout(leader,followers),ready=[],lanes=[plan.lanes[0]];
    leader.missionForming.elapsed+=dt;
    const timeout=leader.missionForming.elapsed>=patience;
    for(const [index,ship] of followers.entries()){
      const lane=plan.lanes[index+1],goal=offset({...leader,roll:0},lane.x,lane.y,lane.z);
      if(range(ship,goal)>8)flyToward(ship,coords(goal),Infinity,dt,{avoidPlanet:worldBodies(world)});
      if(range(ship,goal)<=8){
        stop(ship);ship.yaw=leader.yaw;ship.pitch=leader.pitch;
        ready.push(ship);lanes.push(lane);
      }else if(timeout)fallback(world,ship);
    }
    if(ready.length===followers.length||timeout){
      // Keep each ready ship's actual slot even when a straggler drops out.
      open(leader,ready,false,{...plan,lanes});
    }
  }
}
