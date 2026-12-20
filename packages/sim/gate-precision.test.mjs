import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,regionalState,requestJump,tickRegion} from './regional.mjs';
import {gateDir,gateLocal,gatePoint,gateYaw} from './gate-frame.mjs';
import {gateOfStage,stagingHelm,stagingWaypoint} from './gate-staging.mjs';
import {setInput} from './flight.mjs';
import {seedSimRandom} from './sim-random.mjs';

const dt=1/30;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

function stageFrom({start,velocity=[0,0,0],hull='kestrel-interceptor',rotation,heading=0,assist=false}) {
  const region=createRegion(),world=region.get('epsilon'),gate=world.gate;
  seedSimRandom(region,33);
  if(rotation!==undefined)gate.yaw=rotation;
  joinRegion(region,'ship','Pilot',hull);
  const pilot=world.pilots.get('ship'),v=gateDir(gate,...velocity);
  Object.assign(pilot,{...gatePoint(gate,...start),yaw:gateYaw(gate,heading),pitch:0,roll:0,
    vx:v.x,vy:v.y,vz:v.z,speed:Math.hypot(...velocity),flightAssist:assist});
  requestJump(world,'ship',{destination:'new_harbor'});
  assert.ok(pilot.gateStage);
  return {region,world,gate,pilot,assist};
}

function fly(env) {
  const {region,world,gate,pilot,assist}=env;
  let ticks=0,distance=0,angle=0,closestAxis=0,brake=false,reverse=false,strafe=false,lift=false;
  const start=gateLocal(gate,pilot),collision=pilot.lastCollision;
  while(ticks<30*20 && pilot.gateStage && !pilot.jump) {
    const {x,y,z}=pilot;
    setInput(world,'ship',{seq:++ticks,flightAssist:assist});
    tickRegion(region,dt);
    distance+=Math.hypot(pilot.x-x,pilot.y-y,pilot.z-z);
    angle=Math.max(angle,Math.abs(wrap(pilot.yaw-gate.yaw)),Math.abs(pilot.pitch));
    closestAxis=Math.max(closestAxis,gateLocal(gate,pilot).z-start.z);
    const helm=pilot.gateHelm;
    brake||=!!helm?.brake;
    reverse||=helm?.thrust<-.1;
    strafe||=Math.abs(helm?.strafe)>.1;
    lift||=Math.abs(helm?.lift)>.1;
    assert.equal(pilot.lastCollision,collision,'the staging pass did not contact another hull or the gate');
  }
  assert.ok(pilot.jump,'the ship staged at its assigned slot');
  assert.equal(pilot.flightAssist,assist);
  return {seconds:ticks*dt,distance,angle,closestAxis,brake,reverse,strafe,lift};
}

test('near the gate a facing Kestrel reverses past the rails and stages without a turn-around',t=>{
  for(const [label,start,velocity] of [
    ['port',[-500,0,0],[0,0,0]],
    ['port moving out',[-500,0,0],[0,0,100]],
    ['wide port',[-700,0,0],[0,0,0]],
    ['starboard',[500,0,0],[0,0,0]],
  ]) {
    const run=fly(stageFrom({start,velocity}));
    t.diagnostic(label+' '+JSON.stringify(run));
    assert.ok(run.distance<1100&&run.seconds<10,label+' used the short reverse-and-strafe route');
    assert.ok(run.angle<.25,label+' kept the nose along the gate');
    assert.ok(run.reverse&&run.strafe,label+' used reverse and lateral thrusters');
    assert.ok(run.closestAxis<80,label+' stayed out of the outward bypass');
  }
});

test('the straight-back approach mirrors above and below a rotated gate and scales with the fitted hull',t=>{
  for(const [hull,start] of [
    ['meridian-courier',[0,500,0]],
    ['frontier-hauler',[0,-500,0]],
    ['sun-hawk-warship',[-500,0,0]],
    ['caravan-hauler',[500,0,0]],
  ]) {
    const run=fly(stageFrom({hull,start,rotation:-.85,assist:true}));
    t.diagnostic(hull+' '+JSON.stringify(run));
    assert.ok(run.seconds<13&&run.distance<1100,hull+' took the close approach');
    assert.ok(run.angle<.25&&run.reverse,hull+' backed out facing the gate');
    assert.ok(start[1]?run.lift:run.strafe,hull+' translated across the gate mouth');
  }
});

test('precision staging brakes early if lateral momentum would carry the ship into the rails',()=>{
  const env=stageFrom({start:[-500,0,0],velocity:[240,0,0]});
  const run=fly(env);
  assert.ok(run.brake,'the helm can stop a drift before starting its retreat');
  assert.ok(run.angle<.25&&run.distance<1150,'corrected the drift without taking the wide bypass');
});

test('a ship facing up to ninety degrees off the gate turns as it reverses without circling',t=>{
  for(const heading of [Math.PI/4,-Math.PI/2]) {
    const run=fly(stageFrom({start:[-500,0,0],heading}));
    t.diagnostic(JSON.stringify({heading,...run}));
    assert.ok(run.distance<1100&&run.seconds<10,'staged via the close path');
    assert.ok(run.angle<=Math.abs(heading)+.05&&run.closestAxis<80,'turned onto the gate axis without overswing');
  }
});

test('precision staging uses the published rotated frame and falls back when the short retreat is blocked',()=>{
  const {region,gate,pilot}=stageFrom({start:[-500,0,0],rotation:-.85});
  for(let i=0;i<10;i++)tickRegion(region,dt);
  const published=regionalState(region,'ship').pilots.find(p=>p.id==='ship');
  const stage=published.gateStage;
  assert.equal(stage.gatePath.precision,true);
  const replay=stagingHelm(published,stage.target,gateOfStage(stage),{...stage});
  const truth=stagingHelm(pilot,pilot.gateStage.target,gate,{...pilot.gateStage});
  for(const key of ['turn','look','roll','thrust','strafe','lift'])assert.ok(Math.abs(replay[key]-truth[key])<1e-6,key+' matches the room');
  assert.equal(replay.brake,truth.brake);
  const waypoint=gateLocal(gate,stagingWaypoint(pilot,stage.target,gate,{...stage}));
  assert.ok(Math.abs(waypoint.x+500)<1&&Math.abs(waypoint.y)<1&&waypoint.z<-350,'the public waypoint shows the same straight-back leg');

  const obstacle=gatePoint(gate,-500,0,-180);
  const blocked={...stage,obstacles:[[obstacle.x,obstacle.y,obstacle.z,100,1]]};
  const detour=stagingHelm(pilot,stage.target,gate,blocked);
  assert.equal(detour.autoAssist,true,'a blocked reverse corridor uses the established avoidance approach');
  assert.equal(blocked.gatePath.precision,undefined);
  assert.equal(stage.gatePath.precision,true,'replanning a copy leaves the published plan intact');
  blocked.obstacles=[];
  const resumed=stagingHelm(pilot,stage.target,gate,blocked);
  assert.equal(blocked.gatePath.precision,true,'clearing the corridor restores the short route');
  assert.ok(resumed.thrust<0);
});
