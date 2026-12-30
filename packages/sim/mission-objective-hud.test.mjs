// The flight HUD's view of a node's objective: time-limit countdown, checklist lines and the objective verb on target ships.
// A stored definition (2.1 as runs begun before the decoy still have it, node convoy), real entry points (missionOrder, advanceMissionSystem, missionSystemView, trafficSnapshot).
import stored from './fixtures/geometry-stored-definition.json' with {type:'json'};// 2.1 as runs begun before 2026-12-24 have it
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {shownClock} from './mission-objective-lines.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {accountConsequences} from './consequences.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';

const id='ch2-geometry',current=stored;
// The definition as stored in runs begun before clockFrom existed.
const old=structuredClone(current);old.version=current.version-1;delete old.nodes.convoy.clockFrom;
const withDefinition=definition=>missionDefinitions.map(row=>row.id===id?definition:row);

// A run staged at the letter choice (as a live run is), the pilot docked at New Harbor; `takeLetter` enters convoy through the real order.
function setup(definition){
  const definitions=withDefinition(definition);
  const region=createRegion(),epsilon=region.get('epsilon'),harbor=region.get('new_harbor');attachMissionRewardAdapter(region);region.missionOnline=new Set();
  addPilot(epsilon,'pilot-0','Pilot 0');const pilot=epsilon.pilots.get('pilot-0');pilot.legalId='seat-0';
  Object.assign(pilot,{docked:true,portId:current.contact.portId,x:0,y:0,z:0,speed:0});region.missionOnline.add(pilot.legalId);
  (accountConsequences(pilot.account).access.epsilon??=[]).push('red');
  const state=initializeMissionSystem(region,definitions);
  state.year=2259;state.resolved=definitions.filter(row=>row.id!==id).map(row=>row.id);state.completed=[...(current.requirements.completed??[])];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state.worldRevision},definitions),String(region.missionGraph?.notice??state.notice));
  const run=state.runs.at(-1);
  run.node='letter';run.history=['request','edda','letter'].map((node,at)=>({node,at}));
  const place=(world,fields)=>{epsilon.pilots.delete(pilot.id);harbor.pilots.delete(pilot.id);world.pilots.set(pilot.id,pilot);Object.assign(pilot,fields);};
  place(harbor,{docked:true,portId:'harbor'});
  const c={definitions,region,state,pilot,run,epsilon,place};
  assert.ok(order(c,{action:'choose',choiceId:'takeLetter'}),state.notice);
  assert.equal(run.node,'convoy');
  return c;
}
const order=(c,extra)=>missionOrder(c.region,c.pilot,{runId:c.run.id,runRevision:c.run.revision,...extra},c.definitions);
const view=c=>missionSystemView(c.region,c.pilot,c.definitions).active;
const tick=(c,seconds)=>{for(let i=0;i<seconds;i++)advanceMissionSystem(c.region,1,c.definitions);};
const scout=c=>findMissionEntities(c.region,c.run,'scout')[0];
// The ambushers are marked as targets once the pilot has reached the transport.
const meetMages=c=>{const {x,y,z}=findMissionEntities(c.region,c.run,'mages')[0];c.place(c.epsilon,{docked:false,portId:undefined,x:x+300,y,z});tick(c,2);};

test('geometry convoy: the clock waits for arrival at Epsilon, then counts down from the limit',()=>{
  const c=setup(current);
  tick(c,40);
  let row=view(c);
  assert.equal(row.timeLeft,420);assert.equal(row.timerHeld,true,'held while the pilot is still at New Harbor');
  c.place(c.epsilon,{docked:false,portId:undefined,x:0,y:0,z:0});
  tick(c,30);row=view(c);
  assert.equal(row.timerHeld,undefined);assert.ok(row.timeLeft<=391&&row.timeLeft>=388,'counting from arrival: '+row.timeLeft);
  assert.equal(c.run.stage,'active');
});

test('geometry convoy: both escorts stay active when the scout is disabled',()=>{
  const c=setup(current);
  meetMages(c);
  let row=view(c);
  assert.deepEqual(row.objectives.map(item=>item.line),['Escort the Mage transport to the jumpgate',"Disable the Broker’s scout — don't destroy it",'Escort Elric’s ship to the jumpgate']);
  assert.deepEqual(row.objectives.map(item=>item.status),['active','active','active']);
  const ship=scout(c),mark=()=>trafficSnapshot(c.epsilon).find(entry=>entry.id===ship.id);
  assert.equal(mark().missionRole,'target');assert.equal(mark().missionAction,'Disable');
  assert.equal(trafficSnapshot(c.epsilon).find(entry=>entry.name==='Mage transport').missionAction,undefined,'a protected ship carries no objective verb');
  Object.assign(ship,{disabled:true,hull:ship.maxHull*.1});tick(c,1);
  row=view(c);assert.deepEqual(row.objectives.map(item=>item.status),['active','complete','active']);
  assert.equal(mark().disabled,true);assert.equal(mark().missionAction,'Disable');
});

test('a run stored on the old definition (no clockFrom) counts from node entry, and retryStep re-enters with countdown, checklist and tags',()=>{
  const c=setup(old);
  assert.equal(c.run.definitionSnapshot.nodes.convoy.clockFrom,undefined);
  tick(c,45);
  let row=view(c);assert.equal(row.timeLeft,375);assert.equal(row.timerHeld,undefined,'old runs keep the old clock, no arrival wait');
  // Fail the escort: the transport is lost.
  for(const ship of findMissionEntities(c.region,c.run,'mages')){ship.hull=0;ship.destroyed=true;}
  tick(c,1);
  assert.equal(c.run.node,'lost');
  const retry=view(c).actions.find(action=>action.action==='retryStep');
  assert.ok(retry&&retry.label.includes(old.nodes.convoy.title),'retry offered from the convoy step');
  assert.ok(order(c,{action:'retryStep'}),c.state.notice);
  assert.equal(c.run.node,'convoy');assert.equal(c.run.elapsed,0);
  tick(c,10);row=view(c);
  assert.equal(row.timeLeft,410,'the countdown restarts at re-entry');
  assert.equal(row.objectives.length,3);
  assert.match(row.objectives[0].line,/^Escort the Mage transport/);assert.match(row.objectives[1].line,/^Disable the Broker’s scout/);
  assert.match(row.objectives[2].line,/^Escort Elric’s ship/);
  const ship=scout(c);
  assert.ok(ship&&!ship.destroyed,'the scout respawned');
  meetMages(c);
  assert.equal(trafficSnapshot(c.epsilon).find(entry=>entry.id===ship.id).missionAction,'Disable');
});

test('clockFrom is validated: only arrival, only with a timeout',()=>{
  const bad=structuredClone(current);bad.nodes.convoy.clockFrom='start';
  assert.throws(()=>initializeMissionSystem(createRegion(),withDefinition(bad)),/clockFrom/);
  const bare=structuredClone(current);delete bare.nodes.convoy.timeout;
  assert.throws(()=>initializeMissionSystem(createRegion(),withDefinition(bare)),/clockFrom/);
});

test('a named clock says what it counts to: 4.1’s lift, and 4.2’s hold in two parts',()=>{
  const nodes=id=>missionDefinitions.find(d=>d.id===id).nodes;
  const {warn,warnSilent}=nodes('ch4-apotheosis'),at=(node,elapsed)=>shownClock(node,{elapsed,clockStart:0});
  for(const node of [warn,warnSilent]){assert.equal(at(node,0).timeLeft,node.clock.seconds);assert.equal(at(node,node.clock.seconds-1).timeLeft,1,'the transports lift as it runs out');assert.equal(node.objective.objectives?.at(-1).seconds??node.objective.seconds,node.clock.seconds);}
  const {screen}=nodes('ch4-into-the-fire');
  assert.deepEqual(at(screen,90),{clockLabel:'Hold for',timeLeft:60},'“one minute” is said at 90 s');
  assert.deepEqual(at(screen,160),{clockLabel:'Stop the leaders in',timeLeft:screen.timeout-160},'then the time left to finish');
  for(const clock of [{seconds:0,label:'x'},{seconds:10},{seconds:10,label:''}]){
    const bad=structuredClone(missionDefinitions.filter(d=>d.id==='ch4-apotheosis'));bad[0].nodes.warn.clock=clock;assert.throws(()=>validateMissionDefinitions(bad),/clock/);
  }
});
