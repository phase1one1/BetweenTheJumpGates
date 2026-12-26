// Raiders that take a payoff (or a bounty team that is called off) fly to the gate and leave through it; an inbound bounty team
// arrives through it. This file holds the gate activity for both, and the per-tick movement of the departing ships.
import {gateActivity,gateApproachDistance,gateChargeSweep,transitEase,vortexSeconds} from './jump-timing.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {fleetGateBusy} from './faction-fleet.mjs';
import {faceEscortTarget} from './combat-math.mjs';
import {holdingRadius,holdingDepth} from './gate-lane.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {wardGateActivity} from './ward-gate.mjs';
import {capitalWaiting} from './mission-gate-queue.mjs';
import {gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';
import {noteCivilianEscortDeparture} from './civilian-escort.mjs';

const fleetWithdrawers=world=>(world.fleetWaves ?? []).flatMap(wave=>wave.members.filter(craft=>craft.withdrawal));
const queues=new WeakMap();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Reserve the nearest clear berth on the holding ring. Keeping that berth until the ship leaves prevents a
// stationary formation from continually picking the same bearing. Crowded rings expand away from the throat.
function reserveBerth(gate,ship,queue){
 const radius=hullBound(shipBoxes(ship)),here=gateLocal(gate,ship),angle=Math.atan2(here.y,here.x),margin=35;
 for(let ring=holdingRadius+radius; ;ring+=holdingRadius){
  for(let i=0;i<12;i++){
   const sector=Math.ceil(i/2)*(i%2?1:-1),bearing=angle+sector*Math.PI/6;
   const spot={...gatePoint(gate,Math.cos(bearing)*ring,Math.sin(bearing)*ring,-holdingDepth),radius};
   if([...queue.values()].every(other=>distance(other,spot)>=other.radius+radius+margin))return spot;
  }
 }
}

export function withdrawalGateActivity(world) {
 const arriving=world.raiders?.find(s=>s.bountyContract && s.inTransit && !s.missionVortex && !s.disabled && !s.withdrawal);
 if(arriving)return arriving.bountyArrival<gateChargeSweep ? gateActivity('charging',arriving.bountyArrival,-1,'arriving')
   : gateActivity('open',arriving.bountyArrival-gateChargeSweep,-1,'arriving');
 const inGate=t=>t.withdrawal==='transit' && t.hull>0 && !t.disabled;
 const raider=world.targets.find(inGate) ?? world.raiders?.find(inGate) ?? world.ambientTraffic?.find(inGate) ?? world.traffic?.find(inGate) ?? fleetWithdrawers(world).find(inGate);
 // A mission ward running into the gate with the pilot (ward-gate.mjs) shows the same departing vortex.
 if(!raider)return wardGateActivity(world);
 return raider.gateTime<gateChargeSweep ? gateActivity('charging',raider.gateTime,-1,'departing')
  : gateActivity('open',raider.gateTime-gateChargeSweep,-1,'departing');
}

export function moveWithdrawingRaiders(world,dt) {
 const gate=world.gate;
 const withdrawing=[...new Set([...world.targets,...world.raiders ?? [],...world.ambientTraffic ?? [],...world.traffic ?? [],...fleetWithdrawers(world)])].filter(ship=>ship.withdrawal && !ship.departed);
 if(!withdrawing.length){queues.delete(world);return;}
 const ships=withdrawing.filter(ship=>(ship.withdrawal==='approach' || ship.withdrawal==='transit') &&
  !ship.disabled && !ship.destroyed && !(ship.hull<=0) && ship.hp!==0);
 let queue=queues.get(world);
 if(!queue){queue=new Map();queues.set(world,queue);}
 const approaching=new Set(ships.filter(ship=>ship.withdrawal==='approach'));
 for(const ship of queue.keys())if(!approaching.has(ship))queue.delete(ship);
 for(const ship of approaching)if(!queue.has(ship))queue.set(ship,reserveBerth(gate,ship,queue));
 const cleared=world.fleetGateBlocked || fleetGateBusy(world) || withdrawalGateActivity(world) || capitalWaiting(world) ? null : queue.keys().next().value;
 for(const r of ships) {
  const front=gatePoint(gate,r.gateOffset ?? 0,0,-gateApproachDistance);
  if(r.withdrawal==='approach'){
   const goal=r===cleared?front:queue.get(r);
   const remaining=distance(goal,r),step=Math.min(remaining,85*shipSpeedScale*dt);
   const start={x:r.x,y:r.y,z:r.z};
   if(remaining>0){
    faceEscortTarget(r,goal);
    r.x+=(goal.x-r.x)*step/remaining;r.y+=(goal.y-r.y)*step/remaining;r.z+=(goal.z-r.z)*step/remaining;
   }
   if(dt>0){r.vx=(r.x-start.x)/dt;r.vy=(r.y-start.y)/dt;r.vz=(r.z-start.z)/dt;}
   if(r!==cleared || step<remaining)continue;
   r.withdrawal='transit';r.gateTime=0;r.yaw=gateYaw(gate,0);r.pitch=0;
  }else{
   r.gateTime+=dt;
   Object.assign(r,gatePoint(gate,r.gateOffset ?? 0,0,-gateApproachDistance*(1-transitEase((r.gateTime-gateChargeSweep)/vortexSeconds))));
   if(r.gateTime>=gateChargeSweep+vortexSeconds){
    r.withdrawal='escaped';
    noteCivilianEscortDeparture(world,r);
   }
  }
 }
 if(world.targets.some(r=>r.withdrawal==='escaped'))world.targets=world.targets.filter(r=>r.withdrawal!=='escaped');
 if(world.raiders?.some(r=>r.withdrawal==='escaped'))world.raiders=world.raiders.filter(r=>r.withdrawal!=='escaped');
 if(world.ambientTraffic?.some(r=>r.withdrawal==='escaped'))world.ambientTraffic=world.ambientTraffic.filter(r=>r.withdrawal!=='escaped');
 if(world.traffic?.some(r=>r.withdrawal==='escaped'))world.traffic=world.traffic.filter(r=>r.withdrawal!=='escaped');
 for(const craft of fleetWithdrawers(world))if(craft.withdrawal==='escaped'){craft.destroyed=true;craft.hull=0;craft.departed=true;}
}
