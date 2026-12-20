// The gate frame (gate-facing work, owner 2026-12-05). A turned gate is a fixture here (the real systems all still face +z): both gates of a
// two-system region are moved and turned, and the funnel, staging, the transit, the exit and an NPC's withdrawal must follow the new axis.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {createWorld} from './flight.mjs';
import {gateDir,gateFrame,gateLocal,gateLocalDir,gateLocalYaw,gatePoint,gateYaw,intoGateFrame,outOfGateFrame} from './gate-frame.mjs';
import {gateFunnelPoint,arrivalPose} from './gate-run.mjs';
import {slotPosition,gateOfStage,stagingHelm} from './gate-staging.mjs';
import {gateApproachDistance,gateExitDistance,gateFunnelDepth,gateRailStretch,gateSlots,vortexSeconds} from './jump-timing.mjs';
import {inThroat,holdingSpot} from './gate-lane.mjs';
import {gateEntrance} from './jump-timing.mjs';
import {moveWithdrawingRaiders} from './gate-withdrawal.mjs';
import {placeAtSlot} from './gate-test-support.mjs';

const step=1/30,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const near=(a,b,eps,message)=>assert.ok(Math.abs(a-b)<=eps,message+': '+a+' vs '+b);
const TURNS={epsilon:{x:3500,y:0,z:-800,yaw:2.2},new_harbor:{x:-3000,y:100,z:1500,yaw:-1.1}};

function turnedRegion(ids=['ship']) {
  const region=createRegion();
  for(const [id,pose] of Object.entries(TURNS))Object.assign(region.get(id).gate,pose);
  for(const id of ids)joinRegion(region,id,id);
  return {region,source:region.get('epsilon'),target:region.get('new_harbor')};
}

test('the frame converts poses both ways and an unturned gate is today\'s +z gate',()=>{
  const plain={x:10,y:20,z:30};
  assert.deepEqual(gatePoint(plain,1,2,-3),{x:11,y:22,z:27});
  assert.equal(gateYaw(plain,Math.PI),Math.PI);
  assert.deepEqual(gateFrame(plain).forward,[0,0,1]);
  const gate={x:100,y:-5,z:400,yaw:1.1},ahead=gatePoint(gate,0,0,500),side=gatePoint(gate,40,7,0);
  near(Math.hypot(ahead.x-gate.x,ahead.z-gate.z),500,1e-9,'a point along the axis keeps its distance');
  assert.ok(Math.abs(Math.atan2(ahead.x-gate.x,ahead.z-gate.z)-1.1)<1e-9,'and lies where the gate faces');
  const local=gateLocal(gate,side);
  near(local.x,40,1e-9,'right of the axis');near(local.y,7,1e-9,'up');near(local.z,0,1e-9,'along');
  near(wrap(gateLocalYaw(gate,gateYaw(gate,.4))-.4),0,1e-12,'yaw round trip');
  const pose={x:130,y:3,z:-50,vx:5,vy:0,vz:-9,yaw:.3},back=outOfGateFrame(gate,intoGateFrame(gate,pose));
  for(const key of ['x','y','z','vx','vy','vz'])near(back[key],pose[key],1e-9,key+' survives the aligned frame');
  near(wrap(back.yaw-pose.yaw),0,1e-12,'yaw survives the aligned frame');
  const d=gateDir(gate,0,0,1);near(Math.hypot(d.x,d.z),1,1e-12,'a direction keeps its length');
});

test('the funnel, the staging slots and the lane follow a turned gate\'s axis',()=>{
  const {source}=turnedRegion([]),gate=source.gate;
  const funnel=gateLocal(gate,gateFunnelPoint(gate));
  near(funnel.x,0,1e-6,'the funnel point is on the axis');near(funnel.z,gateFunnelDepth*gateRailStretch,1e-6,'at the funnel depth');
  for(const slot of [0,3,8]) {
    const spot=gateLocal(gate,slotPosition(gate,slot));
    near(spot.z,-gateApproachDistance,1e-6,'slot '+slot+' is short of the gate on its inner side');
    near(spot.x,gateSlots[slot][0],1e-6,'slot '+slot+' across');near(spot.y,gateSlots[slot][1],1e-6,'slot '+slot+' up');
  }
  const stage={slot:5,target:slotPosition(gate,5),gateYaw:gate.yaw},found=gateOfStage(stage);
  near(found.x,gate.x,1e-6,'a published stage gives the gate back (x)');near(found.z,gate.z,1e-6,'(z)');near(found.yaw,gate.yaw,1e-12,'(yaw)');
  const entrance=gateLocal(gate,gateEntrance(gate));near(entrance.z,-59*gateRailStretch,1e-6,'the entrance is down the axis');
  const exit=gateLocal(gate,arrivalPose(gate,40,10,1));near(exit.z,-gateExitDistance,1e-6,'an arrival ends down the axis');near(exit.x,40,1e-6,'in its lane');
  const throatShip=gatePoint(gate,100,0,-200),off=gatePoint(gate,900,0,-200);
  assert.ok(inThroat({gate},throatShip)&&!inThroat({gate},off),'the throat is along the gate axis');
  const spot=gateLocal(gate,holdingSpot({gate},{id:'x',...gatePoint(gate,0,300,-300)}));assert.ok(spot.z<0&&Math.hypot(spot.x,spot.y)>0,'the holding ring is on the inner side');
  // The helm's stick input does not depend on the frame: the same situation flown in a turned frame and in the plain one agrees.
  const plain={x:gate.x,y:gate.y,z:gate.z},rel={x:150,y:20,z:-1500,yaw:.4,pitch:0,roll:0,vx:0,vy:0,vz:30,speed:30,speedLimit:200,ratedAcceleration:60};
  const asTurned={...gatePoint(gate,rel.x,rel.y,rel.z),yaw:gateYaw(gate,rel.yaw),pitch:0,roll:0,...(({x,y,z})=>({vx:x,vy:y,vz:z}))(gateDir(gate,0,0,30)),speed:30,speedLimit:200,ratedAcceleration:60};
  const flat={...rel,x:plain.x+rel.x,y:plain.y+rel.y,z:plain.z+rel.z};
  const a=stagingHelm(asTurned,slotPosition(gate,2),gate,{slot:2,target:slotPosition(gate,2)}),b=stagingHelm(flat,slotPosition(plain,2),plain,{slot:2,target:slotPosition(plain,2)});
  for(const key of ['thrust','strafe','lift','turn','look'])near(a[key],b[key],1e-6,'helm '+key+' matches');
});

test('a pilot flies to a turned gate, jumps, and emerges from the far gate\'s mouth heading inward; an NPC withdraws through the same frame',()=>{
  const {region,source,target}=turnedRegion(),ship=source.pilots.get('ship');
  // Staging: from the side of the system, the autopilot flies to its slot on the inner side of the axis and squares up to it.
  Object.assign(ship,{...gatePoint(source.gate,900,150,-2200),yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
  requestJump(source,'ship',{destination:'new_harbor'});
  assert.ok(ship.gateStage?.gateYaw===source.gate.yaw,'the stage carries the gate\'s facing');
  const slot=ship.gateStage.target;
  let seconds=0,crossing=[],lastZ=-Infinity;
  for(;ship.gateStage&&!ship.jump&&seconds<150;seconds+=step)tickRegion(region,step);
  assert.ok(ship.jump,'staged and began the jump within 150 s ('+seconds.toFixed(0)+' s)');
  assert.ok(Math.hypot(ship.x-slot.x,ship.y-slot.y,ship.z-slot.z)<=14.5,'the jump began on the slot');
  near(wrap(ship.jump.from.yaw-source.gate.yaw),0,.08,'facing along the gate axis');
  // Transit: the run goes into the funnel along the turned axis (local z climbs, lateral offset only closes).
  for(let i=0;i<30*10&&ship.jump?.phase!=='hyperspace'&&source.pilots.has('ship')&&ship.jump?.phase!=='arriving';i++) {
    tickRegion(region,step);
    if(ship.jump?.phase==='crossing'&&source.pilots.has('ship')){const l=gateLocal(source.gate,ship);assert.ok(l.z>=lastZ-1e-6,'local z only climbs while crossing');lastZ=l.z;crossing.push(l);}
  }
  assert.ok(crossing.length>10,'the crossing was seen ('+crossing.length+' ticks)');
  assert.ok(crossing.at(-1).z>crossing[0].z+200,'and ran well down the axis');
  // Emergence at the far gate: in its lane, moving inward (against its forward axis), facing the way it moves.
  for(let i=0;i<30*40&&!target.pilots.has('ship');i++)tickRegion(region,step);
  assert.ok(target.pilots.has('ship'),'the ship came out of the far gate');
  const seen=[];
  for(let i=0;i<30*4&&ship.jump;i++){tickRegion(region,step);const l=gateLocal(target.gate,ship),v=gateLocalDir(target.gate,ship.vx,ship.vy,ship.vz);seen.push({l,v});}
  const first=seen.find(s=>s.l.z<0)??seen[0];
  assert.ok(seen.some(s=>s.l.z<-100),'it travelled down the far gate\'s inner side ('+seen.map(s=>Math.round(s.l.z)).slice(0,5)+')');
  assert.ok(seen.every(s=>Math.hypot(s.l.x,s.l.y)<130),'inside its lane across the mouth');
  assert.ok(seen.every(s=>s.v.z<=1),'never moving outward');
  assert.ok(first);
  near(wrap(ship.yaw-gateYaw(target.gate,Math.PI)),0,.2,'facing inward when it is released');

  // An NPC leaving by the same gate approaches the staging point, turns onto the axis and runs through it.
  const world=createWorld('epsilon');Object.assign(world.gate,TURNS.epsilon);
  const raider={id:'npc',name:'Leaver',kind:'escort',hullId:'starfury',...gatePoint(world.gate,300,60,-2400),yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0,hull:40,maxHull:40,withdrawal:'approach',gateOffset:0};
  world.traffic=[raider];world.targets=[];world.raiders=[];world.ambientTraffic=[];
  let transitAt=null,last=-Infinity;
  for(let i=0;i<30*600&&raider.withdrawal!=='escaped'&&world.traffic.includes(raider);i++) {
    moveWithdrawingRaiders(world,step);
    const l=gateLocal(world.gate,raider);
    if(raider.withdrawal==='transit'){transitAt??=l;assert.ok(l.z>=last-1e-6,'the NPC only advances along the axis in transit');last=l.z;assert.ok(Math.hypot(l.x,l.y)<1,'on the axis');}
  }
  assert.ok(transitAt,'the NPC reached the staging point and entered the run');
  near(transitAt.z,-gateApproachDistance,1e-6,'at the staging distance on the inner side');
  assert.ok(!world.traffic.includes(raider)||raider.withdrawal==='escaped','and left');
});

