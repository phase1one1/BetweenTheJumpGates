import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';
import {gateExitDistance,gateSlots,vortexSeconds} from './jump-timing.mjs';
import {arrivalPose,gateFunnelPoint} from './gate-run.mjs';
import {avoidanceGoal} from './gate-staging.mjs';
import {gateJumpSeconds} from './gate-pilot-transit.mjs';
import {placeAtSlot} from './gate-test-support.mjs';
import {gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';

const step=1/30;

// Counts real left-right reversals: a change of turning direction after the heading has moved more than `swing` rad.
export function zigzags(yaws,swing=.06) {
  let direction=0,extreme=yaws[0],count=0;
  for(const yaw of yaws) {
    if(direction>=0 && yaw>extreme)extreme=yaw;
    else if(direction>=0 && extreme-yaw>swing){if(direction>0)count++;direction=-1;extreme=yaw;}
    if(direction<=0 && yaw<extreme)extreme=yaw;
    else if(direction<=0 && yaw-extreme>swing){if(direction<0)count++;direction=1;extreme=yaw;}
  }
  return count;
}

test('the zigzag counter sees a swing and ignores a steady turn',()=>{
  assert.equal(zigzags([0,.2,.4,.6,.8,1]),0);
  assert.equal(zigzags([.9,.5,1.2,.5,1.1,.4]),4);
});

function flyApproach(start,{yaw=.3,seconds=150}={}) {
  const region=createRegion(),source=region.get('epsilon'),gate=source.gate;
  joinRegion(region,'ship','ship');
  const ship=source.pilots.get('ship');
  Object.assign(ship,{...gatePoint(gate,...start),yaw:gateYaw(gate,yaw),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
  setInput(source,'ship',{seq:1,flightAssist:true});
  requestJump(source,'ship',{destination:'new_harbor'});
  const yaws=[ship.yaw];
  let unwrapped=ship.yaw,previous=ship.yaw,seq=2,time=0;
  while(time<seconds && ship.gateStage && !ship.jump) {
    setInput(source,'ship',{seq:seq++,flightAssist:true});
    tickRegion(region,step);time+=step;
    unwrapped+=Math.atan2(Math.sin(ship.yaw-previous),Math.cos(ship.yaw-previous));previous=ship.yaw;
    yaws.push(unwrapped);
  }
  return {ship,yaws,time};
}

test('a long autopilot approach to the gate has no left-right reversals in its heading',()=>{
  // The first start skirts the planet's keep-out sphere, which used to flip the goal between the tangent point and a
  // turn-back-out point and swing the heading by about 0.6 rad several times; the others cross the traffic lane.
  const starts={farSkirtingPlanet:[0,0,-6000],farLeft:[-3000,200,-6000],farRight:[2500,-300,-5000],sideOn:[-4000,0,-500]};
  for(const [name,start] of Object.entries(starts)) {
    const {ship,yaws,time}=flyApproach(start);
    assert.ok(ship.jump,name+' reached the gate and began the jump ('+time.toFixed(1)+' s)');
    assert.equal(zigzags(yaws),0,name+' changed turning direction');
  }
});

test('the goal is continuous across the edge of a keep-out sphere',()=>{
  // Straddle the margin: the goal just outside and just inside must point in nearly the same direction.
  const sphere=[[0,0,1000,300]],goal={x:0,y:0,z:4000};
  const direction=pilot=>{const g=avoidanceGoal(pilot,goal,sphere),v=[g.x-pilot.x,g.y-pilot.y,g.z-pilot.z],n=Math.hypot(...v);return v.map(c=>c/n);};
  const inside=direction({x:299,y:0,z:1000}),edge=direction({x:301,y:0,z:1000});
  const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a[0]*b[0]+a[1]*b[1]+a[2]*b[2])));
  assert.ok(angle(inside,edge)<.25,'inside to outside moves the goal by '+angle(inside,edge).toFixed(2)+' rad');
});

// Sample the ship every tick from the first tick of the charge until it leaves the world.
function runIn(slot) {
  const region=createRegion(),source=region.get('epsilon'),gate=source.gate;
  joinRegion(region,'ship','ship');
  const ship=source.pilots.get('ship');
  setInput(source,'ship',{seq:1,flightAssist:true});
  requestJump(source,'ship',{destination:'new_harbor'});
  ship.gateStage.slot=slot;
  ship.gateStage.target=gatePoint(gate,gateSlots[slot][0],gateSlots[slot][1],-445);
  placeAtSlot(source,ship,slot);
  const samples=[];
  for(let i=0;i<(gateJumpSeconds+1)/step;i++) {
    tickRegion(region,step);
    if(!source.pilots.has('ship'))break;
    if(ship.jump)samples.push({x:ship.x,y:ship.y,z:ship.z,yaw:ship.yaw,pitch:ship.pitch,phase:ship.jump.phase});
  }
  assert.ok(!source.pilots.has('ship'),'departed the source system');
  return {samples,gate,from:ship.jump?.from};
}

const angleBetween=(a,b)=>Math.acos(Math.max(-1,Math.min(1,(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/Math.hypot(...a)/Math.hypot(...b))));
test('every staging slot runs in along a straight line at the funnel point, nose on it',()=>{
  for(let slot=0;slot<gateSlots.length;slot++) {
    const {samples,gate,from}=runIn(slot),funnel=gateFunnelPoint(gate);
    assert.ok(samples.length>10,'slot '+slot+' was flown');
    const crossing=samples.filter(s=>s.phase==='crossing');
    assert.ok(crossing.length>0);
    // The funnel point is on the gate axis, beyond the gate plane (where the client draws the dark throat).
    {const f=gateLocal(gate,funnel);assert.ok(Math.abs(f.x)<1e-6 && Math.abs(f.y)<1e-6 && f.z>0);}
    const last=crossing.at(-1);
    // Departure removes the ship before sampling. Allow one final tick of quadratic travel.
    const line=[funnel.x-from.x,funnel.y-from.y,funnel.z-from.z];
    const finalStep=Math.hypot(...line)*(1-(1-step/vortexSeconds)**2);
    assert.ok(Math.hypot(last.x-funnel.x,last.y-funnel.y,last.z-funnel.z)<=finalStep+1e-6,'slot '+slot+' reaches the funnel on departure');
    // Every ship on the run lies on the line from its slot to the funnel point and the nose points down it.
    for(const s of crossing) {
      const rel=[s.x-from.x,s.y-from.y,s.z-from.z];
      if(Math.hypot(...rel)>1)assert.ok(angleBetween(rel,line)<.002,'slot '+slot+' leaves the line to the funnel point');
      const nose=[Math.sin(s.yaw)*Math.cos(s.pitch),Math.sin(s.pitch),Math.cos(s.yaw)*Math.cos(s.pitch)];
      const toFunnel=[funnel.x-s.x,funnel.y-s.y,funnel.z-s.z];
      if(Math.hypot(...toFunnel)>5)assert.ok(angleBetween(nose,toFunnel)<.02,'slot '+slot+' nose is '+(angleBetween(nose,toFunnel)*57.3).toFixed(2)+' deg off the funnel point');
    }
  }
});

test('an arrival comes out of the funnel point and settles onto the lane heading',()=>{
  const gate={x:100,y:-20,z:5000},funnel=gateFunnelPoint(gate);
  for(const [x,y] of gateSlots) {
    const start=arrivalPose(gate,x,y,0),end=arrivalPose(gate,x,y,1);
    assert.ok(Math.hypot(start.x-funnel.x,start.y-funnel.y,start.z-funnel.z)<1e-6,'starts at the funnel point');
    assert.ok(Math.abs(end.x-gate.x-x)<1e-6 && Math.abs(end.y-gate.y-y)<1e-6 && Math.abs(end.z-(gate.z-gateExitDistance))<1e-6,'ends on its lane');
    assert.ok(Math.abs(end.yaw-Math.PI)<1e-9 && Math.abs(end.pitch)<1e-9,'leaves on the lane heading');
    const mid=arrivalPose(gate,x,y,.25),away=[mid.x-funnel.x,mid.y-funnel.y,mid.z-funnel.z];
    const nose=[Math.sin(mid.yaw)*Math.cos(mid.pitch),Math.sin(mid.pitch),Math.cos(mid.yaw)*Math.cos(mid.pitch)];
    assert.ok(angleBetween(nose,away)<.01,'flies out of the funnel nose first');
  }
});
