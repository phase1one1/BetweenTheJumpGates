import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick,snapshot} from '../../packages/sim/flight.mjs';
import {createFlightMotion} from '../../apps/client/flight-motion.mjs';
import {createFlightController} from '../../apps/client/flight-controller.mjs';

test('bank changes the strafe and lift frame while pure roll preserves the forward vector',()=>{
  const world=createWorld();
  addPilot(world,'pilot','Pilot');
  const ship=world.pilots.get('pilot');
  setInput(world,'pilot',{seq:0,roll:1});
  tick(world,1/30);
  assert.ok(ship.roll>0);
  assert.equal(ship.yaw,0); assert.equal(ship.pitch,0);
  ship.roll=Math.PI/2;ship.rollVelocity=0;
  setInput(world,'pilot',{seq:1,strafe:1});
  tick(world,1/30);
  assert.ok(ship.vy<0); assert.ok(Math.abs(ship.vx)<1e-9);
  const motion=createFlightMotion();
  motion.ingest(snapshot(world),'pilot',0);
  motion.input({seq:2,roll:1,turn:0,look:0,thrust:0,strafe:0,lift:0},2);
  assert.ok(motion.frame(16).local.roll>ship.roll);
});

test('controller maps deadzones and twist and demands neutral after focus loss',()=>{
  const ctl=createFlightController();
  const pad={index:0,connected:true,mapping:'standard',axes:[.05,-.06,0,0],buttons:[]};
  ctl.poll([pad]);
  assert.equal(ctl.current.turn,0);
  pad.buttons[5]={pressed:true,value:1}; pad.axes[0]=.8; ctl.poll([pad]);
  assert.equal(ctl.current.roll,1); assert.ok(ctl.current.turn>0);
  ctl.clear(); ctl.poll([pad]); assert.equal(ctl.current.roll,0);
  pad.axes[0]=0; pad.buttons=[]; ctl.poll([pad]); pad.mapping='';pad.axes[2]=-.7;ctl.poll([pad]);
  assert.ok(ctl.current.roll<0); ctl.poll([]);assert.equal(ctl.current.roll,0);
});
