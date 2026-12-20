import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';
import {gateDir,gatePoint,gateYaw} from './gate-frame.mjs';

test('real fitted hulls clear rear, wide rear, side and tangent gate approaches',()=>{
  for(const [name,hull,start,velocity,limit] of [
    ['rear','sun-hawk-warship',[300,100,2500],[0,0,0],55],
    ['wide rear','sun-hawk-warship',[1500,100,2500],[0,0,0],65],
    ['side','sun-hawk-warship',[-3000,0,-300],[0,0,0],40],
    ['tangent','sun-hawk-warship',[-120,40,-1250],[0,0,309],20],
    ['rear Meridian','meridian-courier',[300,100,2500],[0,0,0],75],
    ['rear Frontier','frontier-hauler',[300,100,2500],[0,0,0],100],
  ]) {
    const region=createRegion(),world=region.get('epsilon'),g=world.gate;
    joinRegion(region,'ship','ship',hull);
    const p=world.pilots.get('ship');
    const v=gateDir(g,...velocity);// offsets and velocity are in the gate's own frame
    Object.assign(p,{...gatePoint(g,...start),yaw:gateYaw(g,name==='tangent'?0:.3),pitch:0,roll:0,
      vx:v.x,vy:v.y,vz:v.z,speed:Math.hypot(...velocity)});
    requestJump(world,'ship',{destination:'new_harbor'});
    let i=0,yaw=0,pitch=0,lastYaw=p.yaw,lastPitch=p.pitch,contacts=0,last=-1;
    const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
    while(p.gateStage && !p.jump && i<limit*30) {
      setInput(world,'ship',{seq:++i});tickRegion(region,1/30);
      yaw+=Math.abs(delta(p.yaw,lastYaw));pitch+=Math.abs(delta(p.pitch,lastPitch));lastYaw=p.yaw;lastPitch=p.pitch;
      if(p.lastCollision && p.lastCollision.tick!==last){contacts++;last=p.lastCollision.tick;}
    }
    assert.ok(p.jump,name+' staged within '+limit+' seconds');
    assert.equal(contacts,0,name+' had no contact');
    assert.ok(yaw<4*Math.PI,name+' yaw remained bounded');
    assert.ok(pitch<Math.PI*2,name+' pitch remained bounded');
  }
});

test('a fitted Meridian inside the front bore backs to its slot without touching a rail',()=>{
  const region=createRegion(),world=region.get('epsilon'),gate=world.gate;
  joinRegion(region,'ship','ship','meridian-courier');
  const p=world.pilots.get('ship');
  Object.assign(p,{...gatePoint(gate,36,-14,-200),yaw:gateYaw(gate,2.4),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
  requestJump(world,'ship',{destination:'new_harbor'});
  let i=0;
  while(p.gateStage && !p.jump && i<30*30){setInput(world,'ship',{seq:++i});tickRegion(region,1/30);assert.equal(p.lastCollision??null,null,'no hull contact');}
  assert.ok(p.jump,'reached the slot');
  assert.ok(i/30<20,'did not take a bypass around the gate');
});
