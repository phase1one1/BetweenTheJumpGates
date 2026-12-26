import assert from 'node:assert/strict';
import test from 'node:test';
import {callDue,callGapSeconds} from './call-variety.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {advanceFrontierEncounters,noteGateArrival,releaseFrontierEncounter} from './frontier-encounters.mjs';
import {gatePoint} from './gate-frame.mjs';
import {localRouteLanes} from './route-clashes.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {worldRegions} from './world-region.mjs';

// Systems that share one clock, as in a region.
function systems(...ids){
  const region=new Map(),time={now:0};
  region.missionGraph={year:2258,flags:{},resolved:[]};
  region.clock=()=>time.now;
  for(const id of ids){
    const world=seedSimRandom(createWorld(id),1);
    stampWorldWar(world,2258,{},false);
    worldRegions.set(world,region);
    region.set(id,world);
  }
  return {region,time};
}
function pilotIn(world,id){
  addPilot(world,id,id);
  return Object.assign(world.pilots.get(id),{docked:false,portId:undefined});
}
function midLane(world,pilot){
  const [lane]=localRouteLanes(world),{port,length,dx,dy,dz,yaw}=lane;
  Object.assign(pilot,{x:port.x+dx*length/2,y:port.y+dy*length/2,z:port.z+dz*length/2,yaw});
}
// A crossing whose first roll lands in the route calls, then `then` for every other draw.
function cross(world,{...pilot},roll=.1,then=.4){
  // A copy with the same account makes a new passage, as after a jump.
  world.pilots.set(pilot.id,pilot);
  midLane(world,pilot);
  let draws=0;
  advanceFrontierEncounters(world,1,moveAlertTraffic,()=>draws++===0?roll:then);
  const event=world.frontierEncounter;
  releaseFrontierEncounter(world);
  world.raiders=[];
  world.frontierClock=0;
  world.pilots.delete(pilot.id);
  return event??undefined;
}

test('a call in one system keeps the next one quiet until the gap has passed',()=>{
  const {region,time}=systems('brakir','zhabar'),[brakir,zhabar]=region.values();
  const pilot=pilotIn(brakir,'one');
  assert.equal(cross(brakir,pilot)?.type,'distress');
  time.now=(callGapSeconds-1)*1000;
  assert.equal(cross(zhabar,pilot),undefined,'the gap follows the pilot to another system');
  time.now=callGapSeconds*1000;
  assert.equal(cross(brakir,pilot)?.type,'distress');
});

test('a raid on the pilot does not wait for the gap and does not use it up',()=>{
  const {region,time}=systems('brakir','zhabar'),[brakir,zhabar]=region.values();
  const pilot=pilotIn(brakir,'one');
  assert.ok(cross(brakir,pilot));
  time.now=60000;
  assert.equal(cross(zhabar,pilot,.01,.01)?.type,'raid');
  time.now=callGapSeconds*1000;
  assert.ok(callDue(brakir,pilot));
});

test('one pilot’s call neither silences nor doubles another’s',()=>{
  const {region}=systems('brakir','zhabar'),[brakir,zhabar]=region.values();
  const one=pilotIn(brakir,'one'),two=pilotIn(zhabar,'two');
  assert.ok(cross(brakir,one));
  assert.ok(cross(zhabar,two),'a pilot elsewhere still hears a first call');

  const shared=systems('epsilon'),[world]=shared.region.values(),heard=pilotIn(world,'heard'),fresh=pilotIn(world,'fresh');
  const pass=()=>{
    let draws=0;
    for(const pilot of [heard,fresh]){
      noteGateArrival(world,pilot);
      Object.assign(pilot,gatePoint(world.gate,0,120,-950));
    }
    advanceFrontierEncounters(world,1,moveAlertTraffic,()=>draws++===0?.2:.07);
    const event=world.frontierEncounter;
    releaseFrontierEncounter(world);
    world.raiders=[];
    world.frontierClock=0;
    return event??undefined;
  };
  fresh.docked=true;
  assert.ok(pass());
  assert.ok(!callDue(world,heard)&&callDue(world,fresh));
  fresh.docked=false;
  assert.ok(pass(),'the wingmate who is due gets the shared passage');
  assert.ok(!callDue(world,fresh),'and both have now heard it');
  assert.equal(pass(),undefined);
});

test('a pilot hears every story a system has before any comes back, and no kind twice running',()=>{
  const {region,time}=systems('brakir'),[world]=region.values(),pilot=pilotIn(world,'one');
  const told=[],kinds=[];
  for(let i=0;i<7;i++){
    time.now+=callGapSeconds*1000;
    const event=cross(world,pilot);
    if(!event)continue;
    told.push(event.theme?.id??event.mode??'attack');
    kinds.push(event.mode??'attack');
  }
  assert.ok(told.length>=5,told.join());
  assert.equal(new Set(told).size,told.length,told.join());
  assert.ok(new Set(kinds).size>=3,kinds.join());
});
