// Retry a failed story step: a run sitting at the node entered right after a failed node may re-enter that node (action retryStep).
// Shaped like a live run: Coming of Shadows, escort failed, run at transportLost. Driven through the real missionOrder entry point.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {accountConsequences} from './consequences.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';

const id='ch2-coming-of-shadows',target=missionDefinitions.find(item=>item.id===id);
function setup(){
  const region=createRegion(),world=region.get(target.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  addPilot(world,'pilot-0','Pilot 0');const pilot=world.pilots.get('pilot-0');pilot.legalId='seat-0';
  Object.assign(pilot,{docked:true,portId:target.contact.portId,x:0,y:0,z:0,speed:0});region.missionOnline.add(pilot.legalId);
  (accountConsequences(pilot.account).access.epsilon??=[]).push('blue');
  const state=initializeMissionSystem(region,missionDefinitions);
  state.year=2259;state.resolved=missionDefinitions.filter(row=>row.id!==id).map(row=>row.id);state.completed=[...(target.requirements.completed??[])];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:id,offerRevision:state.worldRevision},missionDefinitions),String(region.missionGraph?.notice??state.notice));
  return {region,state,pilot,run:state.runs.at(-1)};
}
const order=(c,extra)=>missionOrder(c.region,c.pilot,{runId:c.run.id,runRevision:c.run.revision,...extra},missionDefinitions);
const actions=c=>{const row=missionSystemView(c.region,c.pilot,missionDefinitions).active;return row?.actions??[];};

test('retryStep: after a failed escort the run can fly the step again; failure stays reachable',()=>{
  const c=setup();
  // Stage the run at the berths choice as the live run was (war, legs, platform), then play on through the real orders.
  c.run.node='berths';c.run.history=['war','leg1','leg2','platform','berths'].map((node,at)=>({node,at}));
  assert.ok(!actions(c).some(a=>a.action==='retryStep'),'nothing to retry yet');
  assert.ok(order(c,{action:'choose',choiceId:'list'}),c.state.notice);
  assert.equal(c.run.node,'escort');
  for(const ship of findMissionEntities(c.region,c.run,'relief')){ship.hull=0;ship.destroyed=true;}
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(c.run.node,'transportLost');
  const nodes=c.run.history.filter(e=>e.node);assert.equal(nodes.at(-2).completed?.outcome,'failure');
  const retry=actions(c).find(a=>a.action==='retryStep');
  assert.ok(retry,'retry offered');assert.match(retry.label,/^Try again from /);assert.ok(retry.label.includes(target.nodes.escort.title));
  assert.ok(actions(c).some(a=>a.action==='choose'),'failure choice still offered');
  const oldIds=findMissionEntities(c.region,c.run,'relief').map(ship=>ship.id);
  c.run.elapsed=300;
  assert.ok(order(c,{action:'retryStep'}),c.state.notice);
  assert.equal(c.run.node,'escort');assert.equal(c.run.stage,'active');assert.equal(c.run.elapsed,0);
  const relief=findMissionEntities(c.region,c.run,'relief'),raiders=findMissionEntities(c.region,c.run,'raiders');
  assert.ok(relief.length&&relief.every(ship=>!ship.destroyed&&ship.hull>0),'Ka’Dar respawned');
  assert.equal(c.region.get('narn').traffic.filter(ship=>oldIds.includes(ship.id)).length,relief.length,'the wreck was replaced, not duplicated');
  assert.ok(raiders.length&&raiders.every(ship=>!ship.destroyed),'raiders respawned');
  assert.equal(c.run.history.filter(e=>e.node).at(-1).node,'escort');
  assert.ok(!actions(c).some(a=>a.action==='retryStep'),'no retry while the step is being flown');
  // Fail again: the failure ending is still reachable.
  for(const ship of findMissionEntities(c.region,c.run,'relief')){ship.hull=0;ship.destroyed=true;}
  advanceMissionSystem(c.region,.05,missionDefinitions);
  assert.equal(c.run.node,'transportLost');
  assert.ok(order(c,{action:'choose',choiceId:'names'}),c.state.notice);
  assert.equal(c.run.stage,'failure');assert.ok(c.state.resolved.includes(id));
});

test('retryStep: refused for a run that is not at a failed step',()=>{
  const c=setup();
  assert.equal(order(c,{action:'retryStep'}),false);
});
