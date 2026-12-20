import{test}from'node:test';
import assert from'node:assert/strict';
import{createWorld,addPilot,tick,setInput,withinSiteRange}from'./flight.mjs';
import{stationBodies}from'./station-bodies.mjs';
import{planetAltitude}from'./planet-flight.mjs';
import{compoundSweep}from'./compound-sweep.mjs';
import{shipBoxes}from'./ship-boxes.mjs';
import{gateLocal}from'./gate-frame.mjs';

test('Epsilon practice targets occupy a clear off-axis range outside station and planet solids',()=>{
 const world=createWorld();assert.equal(world.targets.length,3);
 for(const target of world.targets){
  {const at=gateLocal(world.gate,target);assert.ok(Math.hypot(at.x,at.y)>1000,target.id+" is off the gate lane");}
  assert.ok(planetAltitude(target)>3000);
  for(const body of stationBodies(world))assert.equal(compoundSweep(target,target,shipBoxes(target),body,body,body.boxes),null,target.id+' intersects '+body.id);
 }
 assert.deepEqual(world.targets.map(target=>[target.id,target.hp,target.maxHp,target.radius]),[['drone-1',66,66,21],['drone-2',72,72,20],['drone-3',84,84,22]]);
});

test('ordinary axial arrival crosses the former drone blockade and docks without training collision damage',()=>{
 const world=createWorld();addPilot(world,'approach','Approach');const pilot=world.pilots.get('approach'),station=world.sites.find(site=>site.id==='station');Object.assign(pilot,{x:0,y:0,z:world.gate.z-445,yaw:Math.PI,pitch:0,roll:0});
 const health=[pilot.shield,pilot.armor,pilot.hull];let seq=0;
 for(let i=0;i<500&&!withinSiteRange(pilot,station);i++){setInput(world,pilot.id,{seq:seq++,thrust:1});tick(world,.05);}
 assert.ok(withinSiteRange(pilot,station),'The ordinary approach must cross the old z300 obstruction.');assert.ok(pilot.z<201);assert.doesNotMatch(pilot.lastCollision?.name??'',/Jammer Drone/);
 for(let i=0;i<150&&pilot.speed>10;i++){setInput(world,pilot.id,{seq:seq++,brake:true});tick(world,.05);}
 setInput(world,pilot.id,{seq:seq++,brake:true,interact:true});tick(world,.05);assert.equal(pilot.docked,true);assert.equal(pilot.portId,'station');assert.deepEqual([pilot.shield,pilot.armor,pilot.hull],health);
});
