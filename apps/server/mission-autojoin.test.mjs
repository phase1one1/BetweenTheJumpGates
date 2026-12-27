// Everyone joins missions automatically (owner 2026-12-05): a real story mission (2.1 ch2-geometry) through the real mission engine.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {missionNavigationObjective} from '../../packages/sim/mission-navigation.mjs';
import {missionGuidance} from '../../apps/client/mission-guidance.mjs';

const MISSION='ch2-geometry';
function rig(){
  const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
  const handlers={};
  const engine=attachMissionEngine({region,onMessage(name,fn){handlers[name]=fn;}},missionDefinitions);
  const seats={};
  for(const [id,key] of [['a','seat-a'],['b','seat-b']]){
    addPilot(world,id,'Pilot '+id);const pilot=world.pilots.get(id);pilot.legalId=key;Object.assign(pilot,{docked:true,portId:'station'});seats[id]=pilot;
  }
  region.missionOnline=new Set(['seat-a']);
  prepare(region,missionDefinitions.find(d=>d.id===MISSION),seats.a);
  const send=(id,order)=>handlers.missionOrder({sessionId:id},order);
  const view=id=>{const snapshot={systemId:'epsilon'};engine.project(seats[id],snapshot);return snapshot;};
  const run=()=>region.missionGraph.runs.find(r=>r.definitionId===MISSION);
  const accept=()=>{send('a',{action:'accept',missionId:MISSION,offerRevision:region.missionGraph.worldRevision});assert.ok(run(),region.missionGraph.notice);};
  return {region,engine,seats,send,view,run,accept};
}
// The first call comes a moment after launch.
const flyUntilHailed=r=>{for(let i=0;i<150&&!(i&&r.view('a').missionHails.length);i++)r.engine.tick(0.1);};
const keysOf=run=>run.members.map(m=>m.id).sort();

test('the friend presses nothing: the accept gives him the objective, guidance and the next hail',()=>{
  const r=rig();r.region.missionOnline.add('seat-b');r.engine.admit(r.seats.b);
  r.accept();
  assert.deepEqual(keysOf(r.run()),['seat-a','seat-b']);
  assert.equal(r.region.missionGraph.tracked['seat-b'],r.run().id);
  Object.assign(r.seats.a,{docked:false,portId:null});Object.assign(r.seats.b,{docked:false,portId:null});
  r.send('a',{action:'choose',choiceId:'accept',runId:r.run().id,runRevision:r.run().revision});
  flyUntilHailed(r);
  const snapshot=r.view('b'),active=snapshot.missionSystem.active;
  assert.equal(active?.runId,r.run().id,'non-accepting pilot gets the active mission');
  assert.equal(active.joined,true);
  assert.ok(missionNavigationObjective(active),'navigate to objective has a target');
  assert.match(missionGuidance(active,r.seats.b),/helping pilot/);
  assert.ok(snapshot.missionHails.length>0,'the next hail reaches him');
  assert.deepEqual(snapshot.missionHails.map(h=>h.id),r.view('a').missionHails.map(h=>h.id));
});

test('a pilot who connects after the accept is added; one tracking another run keeps that choice',()=>{
  const r=rig();r.accept();
  assert.deepEqual(keysOf(r.run()),['seat-a'],'offline seat is not added');
  r.seats.b.account.missionCargo=undefined;
  r.region.missionGraph.tracked['seat-b']='some-other-run';r.region.missionGraph.runs.push({id:'some-other-run',stage:'active',members:[],policyVersion:2,definitionSnapshot:{kind:'arc'}});
  r.region.missionOnline.add('seat-b');r.engine.admit(r.seats.b);
  assert.deepEqual(keysOf(r.run()),['seat-a','seat-b']);
  assert.equal(r.region.missionGraph.tracked['seat-b'],'some-other-run','an explicit choice to track another run is respected');
});

test('leaving stops guidance and hails, survives reconnecting, and joining again restores it',()=>{
  const r=rig();r.region.missionOnline.add('seat-b');r.engine.admit(r.seats.b);r.accept();
  Object.assign(r.seats.a,{docked:false,portId:null});Object.assign(r.seats.b,{docked:false,portId:null});
  r.send('a',{action:'choose',choiceId:'accept',runId:r.run().id,runRevision:r.run().revision});
  flyUntilHailed(r);const before=r.run().revision;
  r.send('b',{action:'leave',runId:r.run().id,runRevision:before});
  assert.deepEqual(keysOf(r.run()),['seat-a']);
  assert.equal(r.region.missionGraph.tracked['seat-b'],undefined);
  assert.equal(r.view('b').missionSystem.active,null,'no navigation objective after leaving');
  assert.deepEqual(r.view('b').missionHails,[],'a hail already sent no longer reaches him');
  assert.ok(r.view('a').missionHails.length>0,'the owner still hears it');
  const row=r.view('b').missionSystem.activeRuns.find(x=>x.runId===r.run().id);
  assert.equal(row.joined,false);assert.ok(row.actions.some(a=>a.action==='helpAndTrack'&&a.label==='Join mission'));
  assert.doesNotMatch(missionGuidance(row,r.seats.b),/helping pilot can/);
  // reconnect: not re-added
  r.region.missionOnline.delete('seat-b');r.region.missionOnline.add('seat-b');r.engine.admit(r.seats.b);
  assert.deepEqual(keysOf(r.run()),['seat-a'],'reconnecting does not re-add a pilot who left');
  // join again
  r.send('b',{action:'helpAndTrack',runId:r.run().id,runRevision:r.run().revision});
  assert.deepEqual(keysOf(r.run()),['seat-a','seat-b']);
  assert.equal(r.view('b').missionSystem.active?.runId,r.run().id);
  assert.ok(!r.run().optOut.includes('seat-b'));
});

test('the accepting pilot disconnecting does not stop the run for the friend',()=>{
  const r=rig();r.region.missionOnline.add('seat-b');r.engine.admit(r.seats.b);r.accept();
  r.region.missionOnline.delete('seat-a');
  assert.equal(r.run().stage,'active');
  assert.equal(r.view('b').missionSystem.active?.runId,r.run().id);
  assert.deepEqual(keysOf(r.run()),['seat-a','seat-b']);
});

test('generated contracts stay personal',()=>{
  const r=rig();r.region.missionOnline.add('seat-b');
  const graph=r.region.missionGraph;
  graph.runs.push({id:'c1',stage:'active',policyVersion:2,members:[],definitionSnapshot:{kind:'contract'}});
  r.engine.admit(r.seats.b);
  assert.deepEqual(graph.runs.find(x=>x.id==='c1').members,[]);
});
