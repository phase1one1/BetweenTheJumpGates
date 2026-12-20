import test from 'node:test';
import assert from 'node:assert/strict';
import {planetBody as b,planetAltitude,protectOrbit} from './planet-flight.mjs';
import {createWorld,addPilot,setInput,tick} from './flight.mjs';

test('head-on transit enters a stable orbit, including at the pole',()=>{
  for(const axis of ['x','y']){
    const p={x:b.x,y:b.y,z:b.z,vx:0,vy:0,vz:0};
    p[axis]+=b.radius+300;p['v'+axis]=-5200;
    function step(dt){const start={...p};for(const k of ['x','y','z'])p[k]+=dt*p['v'+k];protectOrbit(p,start,dt);}
    step(1);
    for(let i=0;i<600;i++){step(1/30);assert.ok(p.orbitHold);assert.ok(Math.abs(planetAltitude(p)-b.clearance)<1e-6);}
    const r=b.radius+b.clearance;
    for(const k of ['x','y','z'])p['v'+k]=50*(p[k]-b[k])/r;
    step(.1);assert.equal(p.orbitHold,false);assert.ok(planetAltitude(p)>b.clearance+4);
  }
});
test('stationary pilot restored inside the globe is safely recovered',()=>{
  const p={x:b.x,y:b.y,z:b.z,vx:0,vy:0,vz:0};
  protectOrbit(p,{...p},1/30);
  assert.equal(planetAltitude(p),b.clearance);
});
test('an undocked pilot restored in formerly open version 7 space reaches orbit unharmed on the next flight tick',()=>{
  const world=createWorld('epsilon');
  addPilot(world,'returning','Returning');
  const pilot=world.pilots.get('returning');
  Object.assign(pilot,{x:-2000,y:-1700,z:6700,vx:0,vy:0,vz:0,docked:false});
  const before=[pilot.hull,pilot.armor,pilot.shield];
  assert.ok(Math.hypot(pilot.x+4500,pilot.y+1300,pilot.z-4500)>1900+78);
  assert.ok(planetAltitude(pilot)<0);
  tick(world,1/30);
  assert.ok(Math.abs(planetAltitude(pilot)-b.clearance)<1e-6);
  assert.deepEqual([pilot.hull,pilot.armor,pilot.shield],before);
});
for(const system of ['epsilon','new_harbor','meridian_spur'])test(system+' surface landing and launch',()=>{
  const world=createWorld(system);
  addPilot(world,'pilot','Pilot');
  const p=world.pilots.get('pilot'),site=world.sites.find(s=>s.surface);
  // Approach from the protected orbit directly above the pad.
  for(const k of ['x','y','z'])p[k]=b[k]+(site[k]-b[k])*(b.radius+b.clearance)/(planetAltitude(site)+b.radius);
  setInput(world,'pilot',{seq:1,interact:true});tick(world,1/30);
  assert.equal(p.portId,site.id);assert.ok(p.docked);
  setInput(world,'pilot',{seq:2});tick(world,1/30);
  setInput(world,'pilot',{seq:3,interact:true});tick(world,1/30);
  assert.equal(p.docked,false);assert.ok(planetAltitude(p)>b.clearance);
});
