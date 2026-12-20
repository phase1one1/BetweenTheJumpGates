import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {stationBodies,inBabylonDockApproach,arrivalStandOff} from './station-bodies.mjs';
import {compoundSweep,localContactPoint} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {gateMouthScale} from './jump-timing.mjs';
import {planetAltitude,planetBody} from './planet-flight.mjs';

const courier=shipBoxes({hullId:'meridian'});
function contact(body,from,to=from) {
  return compoundSweep(from,to,courier,body,body,body.boxes);
}

test('a courier clears the active gate aperture and hits an offset rail on the same flight',()=>{
  const gate=stationBodies(createWorld('new_harbor')).find(b=>b.id==='gate');
  const run=(offset)=>contact(gate,{x:gate.x+offset,y:gate.y+offset,z:gate.z-125},
    {x:gate.x+offset,y:gate.y+offset,z:gate.z+125});
  assert.equal(run(0),null);
  assert.ok(run(gateMouthScale*46/Math.sqrt(2)));
});

test('the marked Babylon 5 bow approach reaches the berth clear of the solid bow face',()=>{
  const world=createWorld(),site=world.sites.find(s=>s.id==='station');
  const station=stationBodies(world).find(s=>s.id==='station');
  const at=z=>({x:site.x+Math.sin(station.yaw)*z,y:site.y,z:site.z+Math.cos(station.yaw)*z,yaw:station.yaw+Math.PI});
  assert.ok(inBabylonDockApproach(at(-arrivalStandOff+110),site));
  assert.equal(contact(station,at(150),at(110)),null);
  assert.equal(contact(station,at(600),at(0)),null,'the berth itself is open space');
  const freight=shipBoxes({hullId:'cargo'});
  const enter=(x,end)=>compoundSweep({...at(110),x:site.x+x},{...at(end),x:site.x+x},freight,station,station,station.boxes);
  // Docking is a request within range; the bow has no bore, so the hub stops a freighter that keeps going.
  assert.equal(enter(0,-arrivalStandOff+40),null);
  assert.ok(enter(0,-arrivalStandOff-10),'the hub stops the freighter');
  assert.ok(enter(61,-arrivalStandOff-60),'the face stops it off axis');
});

test('the closed Babylon 5 bow face is solid from hub to rim, and the drum dome stops what passes the sphere',()=>{
  const world=createWorld(),site=world.sites.find(s=>s.id==='station');
  const station=stationBodies(world).find(s=>s.id==='station');
  const at=(x,y,z)=>({x:site.x+x,y:site.y+y,z:site.z+z,yaw:station.yaw+Math.PI});
  // The canon command sphere (r 7.2 x 12 m) carries a gear rim of r 6.2: its face is solid out to the rim.
  for(const [x,y] of [[0,20],[60,0],[0,-66],[-60,30]])
    assert.ok(contact(station,at(x,y,110),at(x,y,-arrivalStandOff-150)),'face at '+x+','+y);
  // Off the sphere, the drum's front dome stops a ship before it reaches the drum.
  for(const [x,y] of [[96,0],[0,-110],[-100,40]])
    assert.ok(contact(station,at(x,y,110),at(x,y,-640)),'dome at '+x+','+y);
  // The prongs stand well clear of the arrival axis.
  assert.equal(contact(station,at(0,60,600),at(0,60,0)),null);
});

test('wingmates staged at Babylon 5 leave the Kilo freight departure lane clear',()=>{
  const world=createWorld(), [station,,kilo]=world.sites;
  addPilot(world,'owner','Courier');
  const [dx,dy,dz]=station.departure;
  const d=(station.radius+21)/Math.hypot(dx,dy,dz);
  const start={x:station.x+d*dx,y:station.y+d*dy,z:station.z+d*dz};
  start.yaw=Math.atan2(kilo.x-start.x,kilo.z-start.z);
  start.pitch=Math.atan2(kilo.y-start.y,Math.hypot(kilo.x-start.x,kilo.z-start.z));
  const end={...start,x:kilo.x,y:kilo.y,z:kilo.z};
  for (let i=1;i<8;i++) {
    addPilot(world,String(i),'Wing');
    const wing=world.pilots.get(String(i));
    assert.equal(compoundSweep(start,end,courier,wing,wing,shipBoxes(wing)),null);
  }
});

test('two fighters released on the same tick start clear of each other',()=>{
  const world=createWorld();
  for(const id of ['lead','wing']) {
    addPilot(world,id,id,'kestrel-interceptor');
    Object.assign(world.pilots.get(id),{docked:true,portId:'station',launchLane:0});
    setInput(world,id,{seq:1,interact:true});
  }
  tick(world,1/30);
  const [lead,wing]=world.pilots.values();
  assert.ok(!lead.docked && !wing.docked);
  assert.ok(Math.abs(lead.x-wing.x)>=24);
  tick(world,1/30);
  assert.equal(lead.lastCollision,undefined);
  assert.equal(wing.lastCollision,undefined);
});

test('Kilo follows the Epsilon III surface and its overhead landing lane clears the buildings',()=>{
  const world=createWorld('epsilon'),site=world.sites.find(s=>s.id==='surface');
  const kilo=stationBodies(world).find(b=>b.id===site.id);
  assert.ok(Math.abs(planetAltitude(kilo))<1e-8);
  const [east,groundHeight,north]=localContactPoint(kilo,site);
  assert.ok(Math.abs(east)+Math.abs(north)<1e-8);
  assert.ok(groundHeight>planetBody.clearance,'the landing marker is outside orbital protection');
  const approach={
    x:site.x+(site.x-kilo.x)*site.radius/groundHeight,
    y:site.y+(site.y-kilo.y)*site.radius/groundHeight,
    z:site.z+(site.z-kilo.z)*site.radius/groundHeight,
  };
  assert.equal(contact(kilo,approach,site),null,'the courier reaches the marker clear of the buildings');
});

test('every planet landing site is the Kilo weather station on the planet surface, with a clear overhead lane',()=>{
  for(const system of ['new_harbor','meridian_spur']){
    const world=createWorld(system),pad=world.sites.find(s=>s.surface);
    assert.ok(pad,system);
    const body=stationBodies(world).find(b=>b.id===pad.id);
    assert.ok(Math.abs(planetAltitude(body))<1e-8,system);
    assert.equal(body.boxes,stationBodies(createWorld('epsilon')).find(b=>b.id==='surface').boxes);
    assert.equal(contact(body,pad),null,system);
  }
});
