// A mission ward crossing a gate with the pilot (owner 2026-11-29: "when I jump we go through together").
// The ward holds at its gate stop. When a wing pilot's jump toward the next system commits, the ward starts its own run into the gate on
// the pilot's clock (the same charge sweep and vortex as gate-pilot-transit.mjs departurePose), so both show the same orange vortex and
// both reach the far gate together. The run is published as gate activity (withdrawalGateActivity) like a raider's withdrawal.
import {arrivalPose,gateFunnelPoint,runHeading,runPoint} from './gate-run.mjs';
import {gateDir,gateLocal,gatePoint} from './gate-frame.mjs';
import {gateActivity,gateChargeSweep,gateClipZ,gateExitDistance,gateExitSpeed,gateSlots,vortexSeconds} from './jump-timing.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {capitalWaiting,missionStageDistance} from './mission-gate-queue.mjs';

export const wardGateSeconds=gateChargeSweep+vortexSeconds;
const stamp=(ship,x,y,z,dt)=>{
  if(dt>0){ship.vx=(x-ship.x)/dt;ship.vy=(y-ship.y)/dt;ship.vz=(z-ship.z)/dt;ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);}
  ship.x=x;ship.y=y;ship.z=z;
};

// `elapsed` is the committed pilot's jump clock, so the two runs stay in step. `pilotId` is the pilot that took the ward.
export function startWardGateRun(ship,elapsed=0,pilotId=null){
  ship.missionGateRun={elapsed:Math.max(0,Math.min(wardGateSeconds,elapsed)),from:{x:ship.x,y:ship.y,z:ship.z},pilot:pilotId};
}
export const cancelWardGateRun=ship=>{
  const run=ship.missionGateRun;
  if(run)Object.assign(ship,{x:run.from.x,y:run.from.y,z:run.from.z,vx:0,vy:0,vz:0,speed:0});
  ship.missionGateRun=null;
};
// Advances the run by dt: turn and charge, then accelerate into the funnel point (position along = t squared, as for a player ship).
// Returns true once the run has ended.
export function stepWardGateRun(ship,gate,dt){
  const run=ship.missionGateRun;
  run.elapsed=Math.min(wardGateSeconds,run.elapsed+Math.max(0,dt));
  const funnel=gateFunnelPoint(gate),local=run.parallel?gateLocal(gate,run.from):null;
  const end=local?gatePoint(gate,local.x,local.y,gateLocal(gate,funnel).z):funnel;
  const aim=runHeading(run.from,end);
  ship.yaw=aim.yaw;ship.pitch=aim.pitch;
  if(run.elapsed<gateChargeSweep){stamp(ship,ship.x,ship.y,ship.z,0);ship.vx=ship.vy=ship.vz=ship.speed=0;return false;}
  const t=Math.min(1,(run.elapsed-gateChargeSweep)/vortexSeconds),along=t*t;
  const at=run.parallel?{x:run.from.x+(end.x-run.from.x)*along,y:run.from.y+(end.y-run.from.y)*along,z:run.from.z+(end.z-run.from.z)*along}:runPoint(run.from,gate,along);
  stamp(ship,at.x,at.y,at.z,dt);
  return run.elapsed>=wardGateSeconds;
}
// Unavailable ships cannot advance and must not reserve the gate indefinitely.
const available=ship=>!ship.destroyed&&!ship.disabled&&!ship.crippled&&!(ship.hull<=0);
export const firstGateArrival=world=>!capitalWaiting(world)&&world.traffic.find(ship=>available(ship)&&ship.missionGateIncoming?.phase==='waiting');
export function wardGateActivity(world){
  const incoming=world.traffic?.find(entry=>available(entry)&&(entry.missionGateIncoming?.phase==='charge'||entry.missionGateIncoming?.phase==='emerge'));
  if(incoming){const a=incoming.missionGateIncoming;return gateActivity(a.phase==='charge'?'charging':'open',a.elapsed,-1,'arriving');}
  const ship=world.traffic?.find(entry=>entry.missionGateRun&&!entry.missionGateDone&&available(entry));
  if(!ship)return;
  const elapsed=ship.missionGateRun.elapsed;
  return elapsed<gateChargeSweep?gateActivity('charging',elapsed,-1,'departing'):gateActivity('open',elapsed-gateChargeSweep,-1,'departing');
}

// Route around the structure in gate coordinates before lining up on its inner side. The two side waypoints
// keep a ship starting behind the gate from cutting through the rails on its way to the staging point.
export function gateApproachGoal(ship,gate){
  const local=gateLocal(gate,ship),stage=missionStageDistance(ship),depth=stage+250,clearance=1200;
  let approach=ship.missionGateApproach;
  if(!approach){
    const r=Math.hypot(local.x,local.y),x=r>1?local.x/r:1,y=r>1?local.y/r:0;
    approach=ship.missionGateApproach={phase:local.z<=-stage||local.z<=gateClipZ&&r<100?'stage':'side',x:x*clearance,y:y*clearance};
  }
  let target;
  if(approach.phase==='side'){
    target=gatePoint(gate,approach.x,approach.y,local.z);
    if(Math.hypot(local.x-approach.x,local.y-approach.y)<100)approach.phase='front';
  }
  if(approach.phase==='front'){
    target=gatePoint(gate,approach.x,approach.y,-depth);
    if(local.z< -depth+100)approach.phase='stage';
  }
  if(approach.phase==='stage')target=gatePoint(gate,0,0,-stage);
  return target;
}

// Arrival beside the pilot: the ward emerges on the lane opposite the pilot's own, on the pilot's arrival clock, with the same easing.
export const oppositeSlot=slot=>{const ring=slot<6?0:6;return ring+((slot%6)+3)%6;};
// Stage held capital ships farthest first, so the following hulls do not
// have to pass through them. Small ships can share a row on separate lanes.
// A previous wave may still hold at its exit, so check actual positions too.
export function startGateArrival(world,ship){
  const radius=hullBound(shipBoxes(ship)),occupied=[];
  const margin=20,laneWidth=2*gateSlots[0][0];
  let depth=Math.max(missionStageDistance(ship),-gateClipZ+radius+margin),smallRow=0;
  for(const other of world.traffic){
    if(other===ship||other.destroyed||!other.missionEntity)continue;
    const otherRadius=hullBound(shipBoxes(other)),separation=radius+otherRadius+margin;
    if(other.inTransit){
      if(ship.missionHold&&!ship.missionPost&&available(other)&&other.missionGateIncoming?.phase==='waiting'&&separation>laneWidth){
        if(2*otherRadius+margin<=laneWidth)smallRow=Math.max(smallRow,separation);
        else depth+=separation;
      }
      continue;
    }
    const point=gateLocal(world.gate,other);
    occupied.push({...point,margin:separation});
  }
  depth+=smallRow;
  for(let row=0;row<=occupied.length;row++){
    let next=depth;
    for(const [slot,[x,y]] of gateSlots.entries()){
      const blocker=occupied.find(p=>Math.hypot(p.x-x,p.y-y,p.z+depth)<p.margin);
      if(!blocker){
        ship.missionGateArrive={elapsed:0,slot,trail:gateExitDistance-depth};
        return;
      }
      next=Math.max(next,-blocker.z+blocker.margin+1);
    }
    depth=next;
  }
}
export function wardArrivalPose(gate,slot,elapsed,trail=0,fromFunnel=false){
  const [x,y]=gateSlots[slot],e=Math.min(vortexSeconds,Math.max(0,elapsed)),t=e/vortexSeconds;
  const first=2*gateExitDistance/vortexSeconds-gateExitSpeed;
  const along=t>=1?gateExitDistance:first*e+(gateExitSpeed-first)*e*e/(2*vortexSeconds);
  const pose=arrivalPose(gate,x,y,along/gateExitDistance);
  // Scripted arrivals start at the same throat, even for farther exit rows.
  // Escorted wards already have a fixed trail relative to the pilot.
  const behind=gateDir(gate,0,0,fromFunnel?trail*along/gateExitDistance:trail);
  return {x:pose.x+behind.x,y:pose.y+behind.y,z:pose.z+behind.z,yaw:pose.yaw,pitch:pose.pitch};
}
export function stepWardArrival(ship,gate,dt){
  const arrive=ship.missionGateArrive;
  arrive.elapsed=Math.min(vortexSeconds,arrive.elapsed+Math.max(0,dt));
  const pose=wardArrivalPose(gate,arrive.slot,arrive.elapsed,arrive.trail,!!ship.missionGateIncoming);
  ship.yaw=pose.yaw;ship.pitch=pose.pitch;
  stamp(ship,pose.x,pose.y,pose.z,dt);
  return arrive.elapsed>=vortexSeconds;
}
