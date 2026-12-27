import {bareMission} from './bare-mission.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {rig,ships} from './fleet-battle-fixture.mjs';
import {advanceMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';

function battle(){
  // Start at the actual opening engagement, preserving its ships across the node boundary.
  const def=structuredClone(missionDefinitions.find(d=>d.id==='ch4-darkness-light'));
  def.requirements={};def.start='line';bareMission(def);
  delete def.nodes.taken;delete def.nodes.muster;delete def.nodes.leg;
  const {region,p,run}=rig(1,def);
  const step=()=>advanceMissionSystem(region,.05,[def]);
  const lose=group=>{for(const ship of ships(region,run,group)){ship.hull=0;ship.destroyed=true;}};
  const retry=()=>missionOrder(region,p,{action:'retryStep',runId:run.id,runRevision:run.revision},[def]);
  const offered=()=>missionSystemView(region,p,[def]).active.actions.some(a=>a.action==='retryStep');
  step();run.elapsed=10;step();
  const resolve=()=>{
    const home=region.get('epsilon');
    region.get('sol').pilots.delete(p.id);home.pilots.set(p.id,p);
    Object.assign(p,{docked:true,portId:'station'});
    return missionOrder(region,p,{action:'choose',choiceId:'run',runId:run.id,runRevision:run.revision},[def]);
  };
  // A rejected command restores a snapshot and invalidates the original run reference.
  return {step,lose,retry,offered,run,resolve,stage:()=>region.missionGraph.runs.at(-1).stage};
}

test('losing the carried fleet during cover cannot be remedied by retrying cover',()=>{
  const {step,lose,retry,offered,run,resolve,stage}=battle();
  lose('hybrids');step();
  assert.equal(run.node,'cover');
  lose('fleet');step();
  assert.equal(run.node,'broken');
  assert.equal(offered(),false);
  assert.equal(retry(),false,'a stale retry command cannot re-enter a lost battle');
  assert.equal(resolve(),true);
  assert.equal(stage(),'failure');
});

test('a failed opening fleet battle can still retry its own spawns',()=>{
  const {step,lose,retry,offered,run}=battle();
  lose('fleet');step();
  assert.equal(run.node,'broken');
  assert.equal(offered(),true);
  assert.equal(retry(),true);
  step();
  assert.equal(run.node,'line');
});

test('a carried fleet above the failure floor can retry cover after a timeout',()=>{
  const {step,lose,retry,offered,run}=battle();
  lose('hybrids');step();
  assert.equal(run.node,'cover');
  run.elapsed=run.definitionSnapshot.nodes.cover.timeout;
  step();
  assert.equal(run.node,'broken');
  assert.equal(offered(),true);
  assert.equal(retry(),true);
  step();
  assert.equal(run.node,'cover');
});
