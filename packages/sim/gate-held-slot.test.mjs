// A ship that is not under way (a disabled raider, a wreck) parked on the staging slot the gate autopilot picked. The helm used to
// stand off from it "until it moves on" and never staged, so the jump button hung until the pilot took the helm. Now the stage takes
// the nearest free slot clear of it and the jump goes ahead.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';

test('gate staging: a disabled ship parked on the chosen slot does not stop the jump',()=>{
  const region=createRegion(),world=region.get('epsilon');
  joinRegion(region,'ship','ship');
  const ship=world.pilots.get('ship');
  Object.assign(ship,{x:0,y:519,z:133,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
  setInput(world,'ship',{seq:1});
  requestJump(world,'ship',{destination:'new_harbor'});
  const first=ship.gateStage.slot,blocked={...ship.gateStage.target};
  (world.targets??=[]).push({id:'wreck',name:'Disabled raider',hullId:'salt-jackal',...blocked,yaw:0,pitch:0,roll:0,hp:50,disabled:true,speed:0,vx:0,vy:0,vz:0});
  let slot=first;
  for(let i=0;i<60*30&&!ship.jump;i++){if(ship.gateStage)slot=ship.gateStage.slot;tickRegion(region,1/30);}
  assert.ok(ship.jump,'the gate charged within 60 s: '+ship.jumpMessage);
  assert.notEqual(slot,first,'the stage moved to another slot');
  assert.ok(Math.hypot(ship.jump.from.x-blocked.x,ship.jump.from.y-blocked.y,ship.jump.from.z-blocked.z)>40,'the ship staged away from the wreck');
});

test('gate staging: with the slot clear, the first slot is kept',()=>{
  const region=createRegion(),world=region.get('epsilon');
  joinRegion(region,'ship','ship');
  const ship=world.pilots.get('ship');
  Object.assign(ship,{x:0,y:519,z:133,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null});
  setInput(world,'ship',{seq:1});
  requestJump(world,'ship',{destination:'new_harbor'});
  const first=ship.gateStage.slot;
  for(let i=0;i<60*30&&!ship.jump;i++)tickRegion(region,1/30);
  assert.ok(ship.jump);
  assert.equal(ship.jump.slot,first);
});
