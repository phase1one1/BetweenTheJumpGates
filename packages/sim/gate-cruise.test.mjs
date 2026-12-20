import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion,requestJump,tickRegion} from './regional.mjs';
import {setInput} from './flight.mjs';
import {stagingHelm} from './gate-staging.mjs';
import {gateDir,gatePoint,gateYaw} from './gate-frame.mjs';

test('real fitted ships use full cruise on a long clear gate approach',()=>{
  for(const hull of ['meridian-courier','caravan-hauler']) {
    const region=createRegion(),world=region.get('epsilon');joinRegion(region,'ship','ship',hull);
    const p=world.pilots.get('ship'),g=world.gate;
    Object.assign(p,{...gatePoint(g,0,0,-16000),yaw:gateYaw(g,0),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0});
    requestJump(world,'ship',{destination:'new_harbor'});
    let peak=0;
    for(let i=0;i<30*20;i++){setInput(world,'ship',{seq:i+1});tickRegion(region,1/30);peak=Math.max(peak,p.speed/p.speedLimit);}
    assert.ok(peak>.98,hull+' reached '+peak+' of fitted speed');
    assert.ok(p.gateStage && !p.jump,hull+' remains on the approach');
    assert.equal(p.lastCollision??null,null,hull+' has no contact on the clear leg');
  }
});

test('the helm brakes rather than overshooting a nearby staging point',()=>{
  const p={x:0,y:0,z:-200,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:300,speedLimit:390,ratedAcceleration:60};
  assert.equal(stagingHelm(p,{x:0,y:0,z:0}).brake,true);
});

test('real fitted ships cruise and stop on a clear 1.6 km gate approach ',()=>{
  for(const hull of ['meridian-courier','caravan-hauler']) {
    const region=createRegion(),world=region.get('epsilon');joinRegion(region,'ship','ship',hull);
    const p=world.pilots.get('ship'),g=world.gate;
    // The clear lane inward of a gate is 1.5 km now (the station stands beyond it), so the ship starts already at cruise (97% of its limit).
    setInput(world,'ship',{seq:0});tickRegion(region,1/30);// the fitted speed limit settles on the first tick
    const v=gateDir(g,0,0,p.speedLimit*.97);
    Object.assign(p,{...gatePoint(g,-500,0,-1500),yaw:gateYaw(g,0),pitch:0,roll:0,vx:v.x,vy:v.y,vz:v.z,speed:p.speedLimit*.97});
    requestJump(world,'ship',{destination:'new_harbor'});
    let i=0,cruiseTicks=0,lastCruise=Infinity;
    while(p.gateStage && !p.jump && i<1800) {
      setInput(world,'ship',{seq:++i});tickRegion(region,1/30);
      if(p.speed>=p.speedLimit*.65){cruiseTicks++;lastCruise=Math.hypot(p.x-p.gateStage.target.x,p.y-p.gateStage.target.y,p.z-p.gateStage.target.z);}
      assert.equal(p.lastCollision??null,null,hull+' has no contact');
    }
    assert.ok(p.jump,hull+' staged');
    assert.ok(cruiseTicks>=10,hull+' held at least 95% fitted speed');
    assert.ok(lastCruise<750,hull+' maintained cruise into the approach');
  }
});
