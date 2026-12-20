import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities,ESCORT_RANGE,escortWardLine} from './mission-scenarios.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {createExperienceTracker} from './mission-experience.mjs';
import {shipSpeedScale} from './ship-speed.mjs';

// Escort ward rule (owner bug 2026-11-28): wait for the escort, then fly the route; half speed with the wing far, stopped with no wing flying.
const DT=1/30;
function fixture(pilotZ){
  const region=createRegion(),world=region.get('epsilon');world.traffic=[];world.ambientTraffic=[];world.targets=[];
  addPilot(world,'p','Participant');const pilot=world.pilots.get('p');Object.assign(pilot,{x:0,y:6000,z:pilotZ,docked:false});
  const run={id:'ward-fixture',stage:'active',title:'Ward',members:[{id:'p'}],groups:{},receipts:[],elapsed:0};
  applyMissionEffect(region,{},run,{type:'spawn',group:'ward',systemId:'epsilon',position:[0,6000,0],ships:[{hullId:'cargo',name:'Ferry Quiet Ash'}],hostile:false,route:{destination:[0,6000,20000],speed:60}},'ward');
  return {region,world,pilot,run,ward:findMissionEntities(region,run,'ward')[0]};
}
const step=(c,seconds)=>{for(let i=0;i<seconds/DT;i++)moveMissionEntities(c.region,c.run,DT);};
const moved=(c,seconds)=>{const z=c.ward.z;step(c,seconds);return c.ward.z-z;};

test('a ward waits at its spawn until a wing pilot comes within the escort range',()=>{
  const c=fixture(ESCORT_RANGE+500);
  assert.equal(moved(c,10),0);assert.equal(c.ward.missionJoined??false,false);assert.match(c.ward.status,/Waiting for an escort/);
  c.pilot.z=ESCORT_RANGE-100;
  assert.ok(moved(c,5)>0,'it sets off once the pilot is in range');assert.equal(c.ward.missionJoined,true);
});

test('once joined it flies at full speed with the wing near, half speed far, and stops only with nobody flying',()=>{
  const c=fixture(1000);
  step(c,4);// warm-up: a ward speeds up and slows down at its hull's own acceleration (owner 2026-11-29), so the rates are measured once settled
  const full=moved(c,10);assert.ok(full>5*60*shipSpeedScale,'full route speed, measured '+full);assert.equal(c.ward.missionWardState,'near');
  c.pilot.z=c.ward.z+ESCORT_RANGE+3000;
  step(c,4);
  const half=moved(c,10);assert.ok(Math.abs(half/full-.5)<.05,'half speed with the wing far: '+half+' against '+full);assert.equal(c.ward.missionWardState,'alone');
  c.pilot.docked=true;assert.equal(moved(c,10),0,'stopped with the wing docked');assert.match(c.ward.status,/Waiting for the operation wing/);assert.equal(c.ward.missionWardState,'holding');
  c.pilot.docked=false;c.pilot.z=c.ward.z;assert.ok(moved(c,5)>0,'it resumes when the wing flies again');
  const world=c.world;c.region.get('new_harbor').pilots.set('p',c.pilot);world.pilots.delete('p');
  assert.equal(moved(c,10),0,'stopped with the wing in another system');
});

test('hostile and retiring ships keep their old rules',()=>{
  // Far means beyond a hostile's sensor range (owner 2026-11-29: contract hostiles wake at 3.6-4 km and chase), not just beyond the 2.5 km escort range.
  const c=fixture(12000);
  applyMissionEffect(c.region,{},c.run,{type:'spawn',group:'raiders',systemId:'epsilon',position:[0,6000,100],ships:[{hullId:'starfury',name:'Raider'}],hostile:true,route:{destination:[0,6000,9000],speed:50}},'raiders');
  const raider=findMissionEntities(c.region,c.run,'raiders')[0],z=raider.z;
  step(c,5);assert.equal(raider.z,z,'a hostile far from the wing still waits');
});

test('the ward hails once per state change, at least 20 s apart, and its progress line names it',()=>{
  const c=fixture(ESCORT_RANGE+500),texts=()=>missionHailsFor(c.region,c.pilot,Date.now()).map(hail=>hail.speaker+': '+hail.text);
  step(c,1);assert.equal(c.run.hailEvents.length,1,'waiting for an escort');
  assert.match(c.run.hailEvents[0].text,/holding until you are close/);
  c.pilot.z=1000;step(c,5);assert.equal(c.run.hailEvents.length,1,'the underway hail waits out the 20 s gap');
  step(c,16);assert.equal(c.run.hailEvents.length,2);assert.match(c.run.hailEvents[1].text,/Under way/);
  step(c,30);assert.equal(c.run.hailEvents.length,2,'no hail without a state change');
  assert.ok(texts().every(line=>line.startsWith('Ferry Quiet Ash')));
  const item={destination:[0,6000,20000]};
  assert.match(escortWardLine(c.ward,item,[c.pilot]),/^Ferry Quiet Ash underway · [\d.]+ km to go$/);
  const waiting=fixture(ESCORT_RANGE+500);assert.match(escortWardLine(waiting.ward,item,[waiting.pilot]),/^Ferry Quiet Ash is waiting for you · 3\.0 km$/);
});

test('a transit resets the join: the ward waits at the arrival gate for the pilot again',()=>{
  const c=fixture(1000);step(c,2);assert.equal(c.ward.missionJoined,true);
  c.run.groups.ward.ids.length&&applyMissionEffect(c.region,{},c.run,{type:'transit',group:'ward',systemId:'new_harbor',position:[0,6000,0],route:{destination:[0,6000,9000],speed:60}},'t1');
  assert.equal(c.ward.missionJoined,false);
});

test('the experience tracker flags a joined ward standing still while the wing flies, and no ward waiting to be approached',()=>{
  const c=fixture(1000);c.run.definitionId='fixture';
  c.region.missionGraph={runs:[c.run]};c.run.node='n';
  const tracker=createExperienceTracker({definitions:[]});
  step(c,2);// then the ward stops although it has joined and the wing is flying
  for(let i=0;i<30;i++){c.ward.speed=0;tracker.sample(c.region,1);}
  const node=tracker.report()[0].nodes[0];
  assert.ok(node.worstStall>=25,'stall measured: '+node.worstStall);
  const w=fixture(ESCORT_RANGE+500);w.region.missionGraph={runs:[w.run]};w.run.node='n';w.run.definitionId='fixture';
  const t2=createExperienceTracker({definitions:[]});
  for(let i=0;i<30;i++){step(w,1);t2.sample(w.region,1);}
  assert.equal(t2.report()[0].nodes[0].worstStall,0,'a ward waiting to be approached is not stalled');
  // A ward that has gone through the gate has left: it is not a ward standing still.
  const g=fixture(1000);g.run.definitionId='fixture';g.region.missionGraph={runs:[g.run]};g.run.node='n';
  const t3=createExperienceTracker({definitions:[]});step(g,2);g.ward.missionGateDone=true;
  for(let i=0;i<30;i++){g.ward.speed=0;t3.sample(g.region,1);}
  assert.equal(t3.report()[0].nodes[0].worstStall,0,'a ward that has jumped is not stalled');
});
