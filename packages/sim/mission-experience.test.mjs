import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {at,definition,rig,ships,spawn} from './fleet-battle-fixture.mjs';
import {announceMissionHail,hailVisibleMs} from './mission-hail-post.mjs';
import {missionSystemView} from './mission-system.mjs';
import {createExperienceTracker,missingMissionMarker} from './mission-experience.mjs';

test('Holding the Pier needs a marker even if the projection drops the hold position',()=>{
  const standoff=missionDefinitions.find(d=>d.id==='side-pier').nodes.standoff;
  const def=definition({...standoff,stays:undefined,onSuccess:'success'});
  const {region,p,run}=rig(3,def);
  const {active}=missionSystemView(region,p,[def],{run,raw:true});
  const objective=run.definitionSnapshot.nodes[run.node].objective;
  assert.equal(active.objectiveType,'wait');
  assert.ok(active.position);
  assert.equal(missingMissionMarker(active,objective),false);
  assert.equal(missingMissionMarker({...active,position:undefined},objective),true);
  assert.equal(missingMissionMarker(null,objective),true);
  const tracker=createExperienceTracker({definitions:[def]});
  tracker.sample(region,.1);
  assert.equal(tracker.report()[0].nodes[0].unmarked,false);
});

test('an engine hail replacing an expired hail breaks silence even at the same queue length',()=>{
  const def=definition({title:'Traffic',text:'Hold for instructions.',objective:{type:'wait',seconds:120},onSuccess:'success'});
  const {region,p,run}=rig(3,def);
  const tracker=createExperienceTracker({definitions:[def]});
  const post=(id,now)=>announceMissionHail(run,id,'Traffic',id,'sol',[p],now);
  post('first',0);
  tracker.sample(region,.1);
  tracker.sample(region,25);
  post('reminder',hailVisibleMs+1);
  assert.equal(run.hailEvents.length,1);
  tracker.sample(region,.1);
  tracker.sample(region,12);
  run.hailEvents=[];
  tracker.sample(region,15);
  assert.equal(tracker.report()[0].nodes[0].deadAirSeconds,27);
});

test('a repelled boarding team breaks silence, cancelled channels do not',()=>{
  const intercept=missionDefinitions.find(d=>d.id==='ch3-ship-of-tears').nodes.intercept;
  const {group}=intercept.objective;
  const courier=intercept.enter.find(e=>e.group===group).ships[0];
  const def=definition({title:intercept.title,text:intercept.text,timeout:intercept.timeout,objective:intercept.objective,enter:[spawn(group,at(0,0,0),[{...courier,disabled:true}],{hostile:true})],onSuccess:'success',onFailure:'failure'});
  const {region,run}=rig(3,def),[ship]=ships(region,run,group);
  const tracker=createExperienceTracker({definitions:[def]});
  tracker.sample(region,.1);
  tracker.sample(region,20);
  Object.assign(ship,{boardingAttempts:1,boardingState:'repelled'});
  tracker.sample(region,.1);
  ship.boardingState='boarding';
  tracker.sample(region,14);
  ship.boardingState='disabled';
  tracker.sample(region,14);
  assert.equal(tracker.report()[0].nodes[0].deadAirSeconds,28);
});

test('waits without a station to hold and dialogue need no waypoint',()=>{
  assert.equal(missingMissionMarker({objectiveType:'wait'},{type:'wait',seconds:5}),false);
  assert.equal(missingMissionMarker({objectiveType:'choice'},{type:'choice'}),false);
});

test('a ward holding short until a named hostile dies is not stalled while that hostile is there',()=>{
  const route={destination:at(0,0,4000),speed:40,independent:true,gateDeparture:true,gateWaitForDestroyed:'boss',gateHoldPosition:at(0,0,2000)};
  const def=definition({title:'Short of the gate',text:'Hold.',objective:{type:'escort',group:'ward',systemId:'sol',destination:at(0,0,4000),radius:250,minSurvivors:1},onSuccess:'success',
    enter:[spawn('ward',at(0,0,0),[{hullId:'gquan',name:'Ward',role:'passenger-ferry'}],{hostile:false,route}),spawn('boss',at(0,0,9000),[{hullId:'octurion',name:'Boss',role:'attacker'}],{hostile:true,hold:true})]});
  const {region,p,run}=rig(3,def),[ward]=ships(region,run,'ward'),[boss]=ships(region,run,'boss');
  Object.assign(p,{docked:false,portId:null});
  region.get('sol').pilots.set(p.id,p);region.get('epsilon').pilots.delete(p.id);
  Object.assign(ward,{missionJoined:true,speed:0,status:'Holding for hostile destruction'});
  const stall=()=>{const tracker=createExperienceTracker({definitions:[def]});for(let i=0;i<30;i++)tracker.sample(region,1);return tracker.report()[0].nodes[0].worstStall;};
  assert.equal(stall(),0);
  ward.status='Mission convoy under way';
  assert.equal(stall(),30,'standing still for no stated reason still counts');
  ward.status='Holding for hostile destruction';boss.destroyed=true;boss.hull=0;
  assert.equal(stall(),30,'and so does a hold with nothing left to wait for');
});
