import assert from 'node:assert/strict';
import test from 'node:test';
import {projectFrom,VIEW} from './browser.mjs';
import {addPilot,createWorld,setInput,tick} from '../../packages/sim/flight.mjs';

// The picture and the controls must agree: a pilot who pushes the stick toward a mark brings it to the middle, however the ship is banked.
test('steering toward a mark brings it to the middle of the screen, also with the ship banked',()=>{
  for(const roll of [0,.8,1.6,-1.6,3])for(const [x,y,z] of [[300,40,400],[-250,300,350],[-60,-400,300],[200,-150,-400]]){
    const world=createWorld();addPilot(world,'p','Pilot');const pilot=world.pilots.get('p'),away={x:20000,y:20000,z:20000};
    Object.assign(pilot,{...away,yaw:.4,pitch:.3,roll,vx:0,vy:0,vz:0,docked:false});
    const mark={x:away.x+x,y:away.y+y,z:away.z+z},off=()=>{
      const dx=mark.x-pilot.x,dy=mark.y-pilot.y,dz=mark.z-pilot.z,nose=[Math.sin(pilot.yaw)*Math.cos(pilot.pitch),Math.sin(pilot.pitch),Math.cos(pilot.yaw)*Math.cos(pilot.pitch)];
      return Math.acos((dx*nose[0]+dy*nose[1]+dz*nose[2])/Math.hypot(dx,dy,dz))*180/Math.PI;};
    const before=off();
    for(let i=0;i<150;i++){
      const at=projectFrom(pilot,mark),dx=at.x-VIEW.width/2,dy=at.y-VIEW.height/2,size=Math.max(200,Math.hypot(dx,dy));
      setInput(world,'p',{seq:i+1,turn:dx/size,look:-dy/size});tick(world,1/30);
    }
    assert.ok(off()<6,`bank ${roll}, mark ${[x,y,z]}: from ${before.toFixed(0)}° to ${off().toFixed(0)}° off the nose`);
  }
});
