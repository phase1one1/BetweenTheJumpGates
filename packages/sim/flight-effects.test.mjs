import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,setInput,snapshot,stepPilotMotion} from './flight.mjs';
import {advanceShots,fireMount,launchFrame} from './flight-combat.mjs';
import {describeLoadout} from './flight-content.mjs';

const dt=1/30;

test('thrust feedback follows admitted impulse and power and fades at rest or while coasting',()=>{
  const world=createWorld();
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  const drive=(seq,input)=>{
    setInput(world,pilot.id,{...input,seq});
    stepPilotMotion(pilot,dt);
    return snapshot(world).pilots[0].longitudinalThrust;
  };
  const balanced=drive(0,{thrust:1});
  assert.ok(balanced>0);
  assert.equal(drive(1,{}),0);
  assert.ok(pilot.speed>0);
  assert.ok(drive(2,{brake:true})<0);
  assert.equal(drive(3,{brake:true}),0);
  assert.ok(drive(4,{thrust:-.5})<0);
  let steps=0;while(Math.abs(pilot.longitudinalThrust)>1e-9 && steps<300){stepPilotMotion(pilot,dt);steps++;}
  assert.ok(steps<300,'reverse reaches its governed speed');
  assert.equal(drive(5,{thrust:-.5}),0);
  const engine=drive(6,{power:'engines',thrust:1});
  assert.ok(engine>balanced);
  pilot.jump={remaining:1};
  assert.equal(snapshot(world).pilots[0].longitudinalThrust,0);
});

test('drive plumes stay lit at the governor until thrust is released',()=>{
  const world=createWorld();
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  const report=()=>snapshot(world).pilots[0];
  setInput(world,pilot.id,{seq:0,thrust:1});
  for(let i=0;i<900;i++)stepPilotMotion(pilot,dt);
  assert.ok(Math.abs(report().longitudinalThrust)<1e-6,'admitted thrust is effectively zero at the governor');
  assert.ok(report().drivePlume>.25);
  setInput(world,pilot.id,{seq:1});
  stepPilotMotion(pilot,dt);
  assert.equal(report().drivePlume,0);
  setInput(world,pilot.id,{seq:2,brake:true});
  stepPilotMotion(pilot,dt);
  assert.ok(report().drivePlume<0);
  pilot.disabled=true;
  assert.equal(report().drivePlume,0);
  assert.equal(report().longitudinalThrust,0);
  assert.deepEqual(report().maneuver,[0,0,0,0,0]);
  pilot.disabled=false;
  pilot.docked=true;
  assert.equal(report().drivePlume,0);
});

test('maneuver signals follow lateral impulse, arresting slip, and achieved rotation',()=>{
  const world=createWorld();
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  const maneuver=(seq,input)=>{
    setInput(world,pilot.id,{...input,seq});
    stepPilotMotion(pilot,dt);
    return snapshot(world).pilots[0].maneuver;
  };
  const [side,lift]=maneuver(0,{strafe:1,lift:1});
  assert.ok(side>.4 && lift>.4);
  const [arrestSide,arrestLift]=maneuver(1,{});
  assert.ok(arrestSide<0 && arrestLift<0);
  const [driftSide,driftLift,pitch,yaw,roll]=maneuver(2,{flightAssist:false,turn:1,look:1,roll:1});
  assert.ok(Math.abs(driftSide)+Math.abs(driftLift)<1e-8);
  assert.ok(pitch<0 && yaw>0 && roll<0);
  Object.assign(pilot,{pitch:1.45,roll:0});
  assert.ok(maneuver(3,{look:1})[2]<0);
  pilot.docked=true;
  assert.deepEqual(snapshot(world).pilots[0].maneuver,[0,0,0,0,0]);
});

test('bilateral weapon effects preserve launch socket and independent projectile travel',()=>{
  const world=createWorld();
  addPilot(world,'pilot','Pilot','gantry-standard');
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:125,y:80,z:-60,yaw:.71,pitch:.3,roll:-.7});
  const fit=describeLoadout(pilot.loadoutId);
  fireMount(world,pilot,'primary',dt);
  fireMount(world,pilot,'secondary',dt);
  const [beam,projectile]=snapshot(world).shots;
  assert.equal(beam.primitive,'beam');
  assert.deepEqual(beam.muzzle,fit.primary.offset);
  assert.equal(beam.sourceHullId,'gantry');
  const position=shot=>[shot.x,shot.y,shot.z];
  assert.deepEqual(position(beam),position(launchFrame(pilot,fit.primary.offset)));
  assert.deepEqual(position(projectile),position(launchFrame(pilot,fit.secondary.offset)));
  const direction=world.shots[1].direction;
  const speed=world.shots[1].speed;
  Object.assign(pilot,{x:180,y:-30,z:-90,yaw:-.83});
  advanceShots(world,dt);
  const [transmitted,travelled]=snapshot(world).shots;
  assert.deepEqual(position(transmitted),position(beam));
  assert.deepEqual(position(travelled),position(projectile).map((v,i)=>v+position(direction)[i]*(speed*dt)));
});

test('pitch follows the ship through both poles and reverses without banking',()=>{
  for(const direction of [-1,1]){
    const world=createWorld();
    addPilot(world,'pilot','Pilot');
    const p=world.pilots.get('pilot');
    const heading=.38;
    Object.assign(p,{yaw:heading,pitch:0,roll:0});
    // The pitch limit scales with fitted mass (a full slug magazine weighs more), so read it from the ship.
    const arc=seconds=>p.pitchLimit*(seconds<.22 ? seconds*seconds/(2*.22) : seconds-.11);
    for(let i=0;i<800;i++){
      const look=i<400?direction:-direction;
      setInput(world,p.id,{seq:i,look});
      stepPilotMotion(p,dt);
      const angle=direction*(arc(Math.min(i+1,400)*dt)-arc(Math.max(0,i+1-400)*dt));
      const horizontal=Math.cos(p.pitch);
      assert.ok(Math.hypot(horizontal*Math.sin(p.yaw)-Math.cos(angle)*Math.sin(heading),
        Math.sin(p.pitch)-Math.sin(angle),horizontal*Math.cos(p.yaw)-Math.cos(angle)*Math.cos(heading))<1e-8);
    }
  }
});
