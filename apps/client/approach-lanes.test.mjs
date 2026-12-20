import assert from 'node:assert/strict';
import test from 'node:test';
import { approachLane } from './approach-lanes.js';

test('active pilots approach opposite sides in the order they already occupy',()=>{
  const station={id:'station',kind:'port',radius:72,x:0,y:0,z:-110,departure:[0,.35,1]};
  const course={...station,y:48};
  const left={id:'last',x:-8,y:5,z:20};
  const right={id:'first',x:0,y:12,z:40};
  const members=[right,left,{id:'docked',x:50,z:0,docked:true}];
  const leftLane=approachLane(left,course,station,members);
  const rightLane=approachLane(right,course,station,members);
  assert.ok(leftLane.x<left.x && rightLane.x>right.x);
  for (const lane of [leftLane,rightLane]) {
    assert.equal(lane.y,48);
    assert.ok(Math.hypot(lane.x-station.x,lane.y-station.y,lane.z-station.z)<station.radius);
  }
  assert.deepEqual(members.map(member=>member.id),['first','last','docked']);
});

test('solo navigation and combat targeting preserve the original aim point',()=>{
  const pilot={id:'one',x:4,y:0,z:20};
  const ally={id:'two',x:-4,y:0,z:15};
  const gate={kind:'gate',radius:95,x:0,y:0,z:0};
  const raider={id:'raider',radius:150,x:0,y:0,z:0};
  assert.equal(approachLane(pilot,gate,gate,[pilot,{...ally,jump:{remaining:3}}]),gate);
  assert.equal(approachLane(pilot,gate,gate,[pilot,{...ally,z:2000}]),gate);
  assert.equal(approachLane(pilot,raider,raider,[pilot,ally]),raider);
});

test('regular surveys get approach lanes while the convoy retains its exact formation points',()=>{
  const pilot={id:'one',x:4,y:0,z:20};
  const ally={id:'two',x:-4,y:0,z:15};
  const reading={id:'narn-reading',kind:'signal',radius:80,x:0,y:0,z:0};
  const muster={...reading,id:'convoy-muster',radius:75};
  const relay={...muster,id:'corridor-relay'};
  assert.ok(approachLane(pilot,reading,reading,[pilot,ally]).x>0);
  assert.equal(approachLane(pilot,muster,muster,[pilot,ally]),muster);
  assert.equal(approachLane(pilot,relay,relay,[pilot,ally]),relay);
});

test('a close pair on a common approach steers apart before returning to the terminal lanes',()=>{
  const lead={id:'lead',x:-12,y:0,z:0,vx:0,vy:0,vz:20};
  const wing={id:'wing',x:12,y:0,z:0,vx:0,vy:0,vz:20};
  const escort={id:'escort-lane',kind:'escort',radius:110,x:0,y:0,z:800};
  const pilots=[lead,wing];
  assert.ok(approachLane(lead,escort,escort,pilots).x<-60);
  assert.ok(approachLane(wing,escort,escort,pilots).x>60);
});

test('a solo gate arrival can approach the near side of the centered clearance sphere',()=>{
  const port={kind:'port',id:'harbor',x:0,y:0,z:540,radius:84,departure:[0,0,-1]};
  for(const side of [-1,1]){
    const p={id:'ship',x:side*10,y:0,z:1500};
    const center={...port,z:722};
    assert.equal(approachLane(p,center,port,[p]),center);
  }
});

test('a mining wing separates across the radial approach to an outer belt asteroid',()=>{
  const rock={id:'survey',kind:'asteroid',x:6600,y:0,z:0,radius:100};
  const lead={id:'lead',x:6100,y:0,z:-25,vx:110,vy:0,vz:0};
  const wing={id:'wing',x:6050,y:0,z:25,vx:110,vy:0,vz:0};
  const lanes=[lead,wing].map(p=>approachLane(p,rock,rock,[lead,wing]));
  assert.ok(lanes[0].z<0 && lanes[1].z>0);
  assert.equal(lanes[0].x,rock.x);
  assert.equal(lanes[1].x,rock.x);
});
import {createWorld} from '../../packages/sim/flight.mjs';
import {stationBodies} from '../../packages/sim/station-bodies.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {compoundSweep} from '../../packages/sim/compound-sweep.mjs';

test('actual Harbor front-berth departure detours around the hull toward an authored mission field',()=>{
 const world=createWorld('new_harbor'),port=world.sites.find(site=>site.id==='harbor');
 const mission={id:'operation-campaign-orders',kind:'mission',x:0,y:80,z:2500,radius:100};
 const pilot={id:'solo',hullId:'meridian',x:0,y:0,z:201,yaw:0,pitch:0,roll:0};
 const first=approachLane(pilot,mission,mission,[pilot],world.sites);
 assert.equal(first.x,port.x+280);assert.equal(first.z,pilot.z);assert.equal(first.y,pilot.y);
 const outer={...pilot,x:280};
 const second=approachLane(outer,mission,mission,[outer],world.sites);assert.equal(second.z,port.z+450);
 const behind={...outer,z:1000};assert.equal(approachLane(behind,mission,mission,[behind],world.sites),mission);
 // This tests the guide's three-segment geometry; actual key-driven steering is
 // separately replayed by the saved campaign browser pilot.
 for(const [from,to] of [[pilot,first],[outer,second],[behind,mission]])for(const body of stationBodies(world).filter(body=>body.id==='harbor')){
  assert.equal(compoundSweep(from,{...from,...to},shipBoxes(from),body,body,body.boxes),null);
 }
});

test('Harbor departure clearance also survives courier, disabled-prize and tiny-target navigation',()=>{
 const world=createWorld('new_harbor'),port=world.sites.find(site=>site.id==='harbor');
 const pilot={id:'follower',hullId:'meridian',x:0,y:0,z:201,yaw:0,pitch:0,roll:0};
 const destinations=[
  {id:'courier',kind:'courier',radius:45},
  {id:'prize',kind:'freighter',radius:210,disabled:true,boardable:true},
  {id:'small',kind:'signal',radius:15},
 ];
 for(const entry of destinations){
  const target={...entry,x:1300,y:100,z:1700},first=approachLane(pilot,target,target,[pilot],world.sites);
  assert.equal(first.x,280);assert.equal(first.z,pilot.z);
  for(const body of stationBodies(world).filter(body=>body.id==='harbor'))assert.equal(compoundSweep(pilot,{...pilot,...first},shipBoxes(pilot),body,body,body.boxes),null);
  const clear={...pilot,x:400,z:1050};assert.strictEqual(approachLane(clear,target,target,[clear],world.sites),target);
  assert.equal(target.radius,entry.radius);assert.equal(target.kind,entry.kind);
 }
});
