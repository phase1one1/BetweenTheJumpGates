import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';
import {stagingHelm,avoidanceGoal} from './gate-staging.mjs';
import {shipLookahead,shipMargin,stagingObstacles,trackShips} from './gate-avoidance.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {hullBound} from './compound-sweep.mjs';
import {approachDepth,inThroat} from './gate-lane.mjs';

const step=1/30;

function setup(start,{assist=true,yaw=0,velocity=[0,0,0]}={}) {
  const region=createRegion(),source=region.get('epsilon'),gate=source.gate;
  joinRegion(region,'ship','ship');
  const ship=source.pilots.get('ship');
  Object.assign(ship,{x:gate.x+start[0],y:gate.y+start[1],z:gate.z+start[2],yaw,pitch:0,roll:0,
    vx:velocity[0],vy:velocity[1],vz:velocity[2],speed:Math.hypot(...velocity)});
  setInput(source,'ship',{seq:1,flightAssist:assist});
  return {region,source,gate,ship};
}

// A scripted route craft like the station's tenders: flies from `from` to `to` in 11 s, then stays there.
function route(source,id,from,to,hullId='cargo') {
  const [fx,fy,fz]=from,[tx,ty,tz]=to;
  const craft={id,name:'Traffic '+id,kind:'freighter',hullId,x:fx,y:fy,z:fz,from:{x:fx,y:fy,z:fz},to:{x:tx,y:ty,z:tz},progress:0,
    yaw:Math.atan2(tx-fx,tz-fz),pitch:0,status:'En route',arrivalStatus:'Docked'};
  source.traffic.push(craft);
  return craft;
}
const at=(gate,x,y,z)=>[gate.x+x,gate.y+y,gate.z+z];

// Fly the staging; report the closest hull-sphere approach and any contact.
function fly(env,{seconds=60,assist=true,oldControl=false}={}) {
  const {region,source,gate,ship}=env;
  let seq=2,time=0,last=-1,closest=Infinity,yaw=ship.yaw,unwrapped=yaw,extreme=yaw,direction=0,reversals=0,maxYaw=0;
  const contactNames=[];
  const since=source.tick;
  requestJump(source,'ship',{destination:'new_harbor'});
  assert.ok(ship.gateStage,'staging began');
  while(time<seconds && ship.gateStage && !ship.jump) {
    setInput(source,'ship',{seq:seq++,flightAssist:assist});
    if(oldControl)ship.tradeHelm=stagingHelm(ship,ship.gateStage.target,gate);
    tickRegion(region,step);time+=step;
    const change=Math.atan2(Math.sin(ship.yaw-yaw),Math.cos(ship.yaw-yaw));yaw=ship.yaw;unwrapped+=change;
    maxYaw=Math.max(maxYaw,Math.abs(change));
    if(direction>=0 && unwrapped>extreme)extreme=unwrapped;
    else if(direction>=0 && extreme-unwrapped>.06){if(direction>0)reversals++;direction=-1;extreme=unwrapped;}
    if(direction<=0 && unwrapped<extreme)extreme=unwrapped;
    else if(direction<=0 && unwrapped-extreme>.06){if(direction<0)reversals++;direction=1;extreme=unwrapped;}
    if(ship.lastCollision && ship.lastCollision.tick>since && ship.lastCollision.tick!==last){contactNames.push(ship.lastCollision.name);last=ship.lastCollision.tick;}
    for(const craft of source.traffic) {
      const gap=Math.hypot(craft.x-ship.x,craft.y-ship.y,craft.z-ship.z)-hullBound(shipBoxes(craft))-hullBound(shipBoxes(ship));
      closest=Math.min(closest,gap);
    }
  }
  return {time,contacts:contactNames.length,contactNames,closest,jumped:!!ship.jump,reversals,maxYaw};
}

// Where the pilot is `seconds` into an undisturbed staging from `start`, so a crosser can be timed to meet it.
function meetingPoint(start,seconds,options) {
  const {region,source,ship}=setup(start,options);
  requestJump(source,'ship',{destination:'new_harbor'});
  const stage=ship.gateStage;
  for(let i=0;i<seconds/step;i++){
    setInput(source,'ship',{seq:2+i,flightAssist:options?.assist ?? true});
    if(options?.oldControl)ship.tradeHelm=stagingHelm(ship,stage.target,source.gate);
    tickRegion(region,step);
  }
  return {x:ship.x,y:ship.y,z:ship.z};
}
// A freighter on a 2400 m route that meets the pilot's undisturbed path at `seconds`.
function crossingRoute(start,seconds,options) {
  const meet=meetingPoint(start,seconds,options),length=2400,shift=length*seconds/11;
  return [[meet.x-shift,meet.y,meet.z],[meet.x-shift+length,meet.y,meet.z]];
}
function intercept(source,start,seconds,options,id='crosser',hullId='cargo') {
  return route(source,id,...crossingRoute(start,seconds,options),hullId);
}

test('the old helm hits a crossing freighter that both assist settings avoid',t=>{
  const start=[0,0,-1800],crossing=crossingRoute(start,3,{oldControl:true});
  const control=setup(start),freighter=route(control.source,'crosser',...crossing);
  assert.ok(freighter.z<control.gate.z-approachDepth,'the crossing is outside the area where the gate yields traffic');
  const unprotected=fly(control,{seconds:6,oldControl:true});
  t.diagnostic(JSON.stringify({oldControl:true,...unprotected}));
  assert.ok(unprotected.contactNames.includes(freighter.name),'the old helm struck the scripted freighter');

  for(const assist of [true,false]){
    const env=setup(start,{assist});
    route(env.source,'crosser',...crossing);
    const run=fly(env,{assist});
    t.diagnostic(JSON.stringify({assist,...run}));
    assert.equal(run.contacts,0,'assist '+assist+': no hull contact');
    assert.ok(run.closest>0,'assist '+assist+': positive hull clearance');
    assert.ok(run.jumped,'assist '+assist+': pilot still staged and jumped');
  }
});

test('a crowded gate mouth: crossing, parked and departing traffic never touches the staging pilot',t=>{
  for(const assist of [true,false]) {
    const env=setup([0,0,-2200],{assist,velocity:[150,0,0]}),{source,gate}=env;
    intercept(source,[0,0,-2200],5,{assist,velocity:[150,0,0]},'a');
    intercept(source,[0,0,-2200],8,{assist,velocity:[150,0,0]},'a2','bulk-freighter');
    route(source,'b',at(gate,700,-60,-700),at(gate,-750,-60,-420),'bulk-freighter');
    route(source,'c',at(gate,200,90,-1900),at(gate,160,90,-1000));
    route(source,'parked',at(gate,-420,0,-600),at(gate,-420,0,-600),'cargo');
    const run=fly(env,{assist,seconds:75});
    t.diagnostic(JSON.stringify({assist,...run}));
    assert.equal(run.contacts,0,'assist '+assist+': no hull contact');
    assert.ok(run.closest>0,'assist '+assist+': stayed clear of every hull ('+run.closest.toFixed(0)+' m)');
    assert.ok(run.jumped,'assist '+assist+': staged and jumped ('+run.time.toFixed(1)+' s)');
  }
});

test('a ship parked on the slot yields and the pilot stages without contact',t=>{
  const {region,source,gate,ship}=setup([0,0,-1500]);
  requestJump(source,'ship',{destination:'new_harbor'});
  const slot=ship.gateStage.target;
  const blocker=route(source,'blocker',[slot.x+10,slot.y,slot.z+10],[slot.x+10,slot.y,slot.z+10],'cargo');
  const radius=hullBound(shipBoxes(blocker)),combined=radius+hullBound(shipBoxes(ship));
  assert.ok(Math.hypot(blocker.x-slot.x,blocker.y-slot.y,blocker.z-slot.z)<combined);
  assert.ok(inThroat(source,blocker));
  const since=source.tick;
  let ticks=0,clearAt,closest=Infinity;
  for(;ticks<30*40&&ship.gateStage&&!ship.jump;ticks++){
    setInput(source,'ship',{seq:2+ticks});
    tickRegion(region,step);
    if(blocker.gateYielded&&!inThroat(source,blocker)&&!ship.jump)clearAt??=(ticks+1)*step;
    closest=Math.min(closest,Math.hypot(blocker.x-ship.x,blocker.y-ship.y,blocker.z-ship.z)-combined);
    assert.ok(!(ship.lastCollision && ship.lastCollision.tick>since),'no contact at tick '+ticks);
  }
  const offset=Math.hypot(blocker.x-gate.x,blocker.y-gate.y);
  t.diagnostic(JSON.stringify({closest,clearAt,offset,seconds:ticks*step,yieldTicks:blocker.gateYielded}));
  assert.ok(clearAt>0,'the blocker yielded out of the throat before the pilot committed');
  assert.ok(source.traffic.includes(blocker)&&!inThroat(source,blocker),'the blocker is still present beside the lane');
  assert.ok(closest>0,'the pilot kept clear of the blocker');
  assert.ok(ship.jump,'the pilot jumped through the cleared slot');
  assert.ok(ticks*step-clearAt<10,'the pilot resumed promptly after the slot cleared');
});

test('moving ships publish a sphere now and look-ahead spheres along their velocity; sitting ships one',()=>{
  const env=setup([0,0,-1500]),{source,gate,ship}=env;
  const crosser=route(source,'m',at(gate,-300,0,-1300),at(gate,500,0,-1300));
  const parked=route(source,'p',at(gate,300,0,-1400),at(gate,300,0,-1400),'cargo');
  parked.progress=1;
  const stage={};
  trackShips(source,ship,stage,step);
  crosser.x+=30*step;           // 30 m/s along +x
  trackShips(source,ship,stage,step);
  const spheres=stagingObstacles(source,ship,0,stage).filter(sphere=>sphere.length===6);
  const mine=spheres.filter(([,,z])=>Math.abs(z-crosser.z)<1),others=spheres.filter(([,,z])=>Math.abs(z-parked.z)<1);
  assert.equal(mine.length,3,'a moving ship: now, half and full look-ahead');
  assert.equal(others.length,1,'a sitting ship: one sphere');
  const sorted=[...mine].sort((a,b)=>a[0]-b[0]);
  assert.ok(Math.abs((sorted[2][0]-sorted[0][0])-30*shipLookahead)<3,'the look-ahead spans speed x '+shipLookahead+' s');
  assert.ok(sorted[0][3]>=hullBound(shipBoxes(crosser))+shipMargin,'radius is the hull bound plus the margin');
  assert.deepEqual(stagingObstacles(source,ship,0,stage),stagingObstacles(source,ship,0,stage),'deterministic');
});

test('avoidanceGoal: a ship sphere around the goal makes the helm stand off at its edge; static ones still ignore it',()=>{
  const pilot={x:0,y:0,z:0},goal={x:0,y:0,z:1000};
  const standoff=avoidanceGoal(pilot,goal,[[0,0,1010,80,1]]);
  assert.ok(standoff.hold && standoff.avoiding);
  assert.ok(Math.abs(Math.hypot(standoff.x,standoff.y,standoff.z-1010)-90)<1e-6,'10 m outside the sphere');
  assert.equal(avoidanceGoal(pilot,goal,[[0,0,1010,80]]),goal,'static sphere around the goal is ignored');
});
