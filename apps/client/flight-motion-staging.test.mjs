import assert from 'node:assert/strict';
import test from 'node:test';
import {createRegion,joinRegion,plotCourse,regionalState,requestJump,tickRegion} from '../../packages/sim/regional.mjs';
import {addPilot,neighbors,setInput} from '../../packages/sim/flight.mjs';
import {createFlightMotion} from './flight-motion.mjs';
import {stagingHelm} from '../../packages/sim/gate-staging.mjs';

test('prediction uses Second Wind thrust with no keys and suppresses the automatic release hold',()=>{
  const region=createRegion();joinRegion(region,'ship','ship');
  const world=region.get('epsilon'),pilot=world.pilots.get('ship');
  Object.assign(pilot,{x:12000,y:1000,z:12000,yaw:0,pitch:0,overdrive:true});
  const snapshot=regionalState(region,'ship');
  const craft=snapshot.pilots.find(row=>row.id==='ship');
  craft.training={technique:{slot:'secondWind',rank:5,remaining:1,forcedOverdrive:true}};
  const wind=createFlightMotion();
  wind.ingest(snapshot,'ship',1000);
  assert.ok(wind.frame(1120).local.speed>craft.speed);
  wind.input({seq:craft.ackSeq+1,brake:true},1121);
  const braked=wind.frame(1200).local;
  assert.equal(braked.overdrive,false);
  assert.equal(braked.overdriveHold,0);
  const expired=createFlightMotion();
  expired.ingest({...snapshot,pilots:[{...craft,training:{technique:{...craft.training.technique,remaining:0}}}]},'ship',1000);
  const after=expired.frame(1120).local;
  assert.equal(after.overdrive,false);
  assert.equal(after.overdriveHold,0);
});

test('predicting a bypass phase transition does not mutate the snapshot',()=>{
  const gate={x:0,y:0,z:0},target={x:55,y:0,z:-445};
  const original={target,gatePath:{x:1,y:0,z:650,phase:0,direct:false},obstacles:[]};
  const copy={...original};
  stagingHelm({x:700,y:0,z:650,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0},target,gate,copy);
  assert.equal(copy.gatePath.phase,1);
  assert.equal(original.gatePath.phase,0);
});

// The local ship is predicted between snapshots. While the room's autopilot flies it, the prediction must
// fly the same helm, or the ship would rubber-band against the server.
test('client prediction follows the gate autopilot and drops it when the pilot steers',()=>{
  const region=createRegion();joinRegion(region,'ship','ship');
  const world=region.get('epsilon'),pilot=world.pilots.get('ship');
  Object.assign(pilot,{x:world.gate.x,y:world.gate.y,z:world.gate.z-1500,yaw:0});
  requestJump(world,'ship',{destination:'new_harbor'});
  for(let i=0;i<20;i++)tickRegion(region,1/30);
  const snapshot=regionalState(region,'ship');
  assert.ok(snapshot.pilots[0].gateStage.target);
  const motion=createFlightMotion();
  motion.ingest(snapshot,'ship',1000);
  const autopilot=motion.frame(1250).local;
  // Server truth, same elapsed time.
  for(let i=0;i<8;i++)tickRegion(region,1/30);
  const truth=region.get('epsilon').pilots.get('ship');
  assert.ok(Math.hypot(autopilot.x-truth.x,autopilot.y-truth.y,autopilot.z-truth.z)<4,'prediction tracks the server autopilot');

  const coasting=createFlightMotion();
  const steering={...snapshot,pilots:[{...snapshot.pilots[0]}]};
  coasting.ingest(steering,'ship',1000);
  coasting.input({seq:snapshot.pilots[0].ackSeq+1,turn:1},1005);
  const steered=coasting.frame(1250).local;
  assert.ok(Math.abs(steered.yaw-autopilot.yaw)>.05 || Math.hypot(steered.x-autopilot.x,steered.z-autopilot.z)>1,'steering input overrides the predicted autopilot');
});

// Drift mode: the pilot's setting is off and 250 m/s of sideways speed is built up. The room flies the helm
// assisted; the prediction must do the same, even with the drift key held, or it would coast past the slot.
test('client prediction of the autopilot in drift mode matches the room and keeps the pilot setting',()=>{
  const region=createRegion();joinRegion(region,'ship','ship');
  const world=region.get('epsilon'),pilot=world.pilots.get('ship');
  Object.assign(pilot,{x:world.gate.x,y:world.gate.y,z:world.gate.z-1800,yaw:0,vx:250,speed:250});
  setInput(world,'ship',{seq:1,flightAssist:false});
  requestJump(world,'ship',{destination:'new_harbor'});
  for(let i=0;i<40;i++){setInput(world,'ship',{seq:2+i,flightAssist:false});tickRegion(region,1/30);}
  const snapshot=regionalState(region,'ship');
  assert.equal(snapshot.pilots[0].flightAssist,false);
  const motion=createFlightMotion();
  motion.ingest(snapshot,'ship',1000);
  // The held drift key and the drift setting both ride on the local input; the helm overrides them.
  motion.input({seq:snapshot.pilots[0].ackSeq+1,flightAssist:false,drift:true},1005);
  // The initial prediction lead is one tick, so this frame and eight server ticks
  // both advance 8/30 seconds from the snapshot.
  const predicted=motion.frame(1000+7*1000/30).local;
  for(let i=0;i<8;i++){setInput(world,'ship',{seq:100+i,flightAssist:false});tickRegion(region,1/30);}
  assert.ok(Math.hypot(predicted.x-pilot.x,predicted.y-pilot.y,predicted.z-pilot.z)<1,'drift-mode prediction tracks the room at equal elapsed time');
  assert.equal(predicted.flightAssist,false,'the predicted pilot setting is untouched');
});

// The Proxima Freight Ring launches nose-away and the gate lies behind the hull. The prediction must swing round
// the station with the same published keep-out spheres, or it would fly through it while the room steers around.
test('client prediction steers round the station with the published keep-out spheres',()=>{
  const region=createRegion(),world=region.get('proxima');
  addPilot(world,'ship','ship');
  const pilot=world.pilots.get('ship');
  pilot.docked=true;pilot.portId='proxima-port';
  setInput(world,'ship',{seq:1,interact:true});tickRegion(region,1/30);setInput(world,'ship',{seq:2});
  plotCourse(world,'ship',{destination:neighbors.proxima[0]});
  for(let i=0;i<70;i++)tickRegion(region,1/30); // mid-swing: the ship passes the station spheres around tick 60-120 (past tick 130 they no longer matter)
  const snapshot=regionalState(region,'ship');
  const published=snapshot.pilots[0].gateStage;
  assert.ok(published.obstacles.length>=2);
  const motion=createFlightMotion();
  motion.ingest(snapshot,'ship',1000);
  // The prediction runs one tick (the initial lead) ahead of the snapshot it was built from, so frame(+8 ticks) is the room's state after 9
  // ticks. Compared at the same tick the gap is under a metre; compared a tick apart it is a full tick of flight (13 m at 390 m/s).
  const predicted=motion.frame(1000+8*1000/30).local;
  for(let i=0;i<9;i++)tickRegion(region,1/30);
  assert.ok(Math.hypot(predicted.x-pilot.x,predicted.y-pilot.y,predicted.z-pilot.z)<1,'prediction tracks the avoiding autopilot');
  // Without the spheres the same prediction takes the straight line and ends up somewhere else.
  const naive=createFlightMotion();
  naive.ingest({...snapshot,pilots:[{...snapshot.pilots[0],gateStage:{...published,obstacles:[]}}]},'ship',1000);
  const straight=naive.frame(1000+8*1000/30).local;
  assert.ok(Math.hypot(straight.x-predicted.x,straight.y-predicted.y,straight.z-predicted.z)>.5,'the keep-out spheres change the predicted flight');
});
