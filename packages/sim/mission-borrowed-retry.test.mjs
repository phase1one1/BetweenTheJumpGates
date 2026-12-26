// "Try again" on a step that is lost with a ship an earlier step brought in (5.3 `hunt`: Writ of Ash breaks up). The step can't spawn that ship
// again, so a retry used to fail in the same tick. Every such step in the real missions is lost, retried and must then be flyable.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {bareMission} from './bare-mission.mjs';
import {rig,ships} from './fleet-battle-fixture.mjs';
import {advanceMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {borrowedGroups} from './retry-reset.mjs';

const effectsOf=node=>[...node.enter??[],...(node.events??[]).flatMap(event=>event.effects??[])];
const lossGroups=node=>[...(node.failWhen?.any??[node.failWhen]).map(test=>test?.groupDestroyed),node.objective.type==='escort'&&node.objective.group].filter(Boolean);
const steps=missionDefinitions.filter(definition=>definition.kind!=='contract').flatMap(definition=>Object.entries(definition.nodes)
  .filter(([,node])=>node.onFailure).flatMap(([id,node])=>borrowedGroups(node).filter(group=>lossGroups(node).includes(group)).slice(0,1).map(group=>({definition,id,group}))));

function stand({definition,id,group}){
  const def=structuredClone(definition);def.requirements={};def.contact={...def.contact,systemId:'epsilon',portId:'station'};delete def.offer;bareMission(def);
  // Every ship of the mission that the step doesn't bring in itself, each group once: its orders may name any of them.
  const own=new Set(effectsOf(def.nodes[id]).filter(effect=>effect.type==='spawn').map(effect=>effect.group)),cast=new Map();
  for(const effect of Object.values(def.nodes).flatMap(effectsOf))if(effect.type==='spawn'&&!effect.join&&!own.has(effect.group)&&!cast.has(effect.group))cast.set(effect.group,effect);
  assert.ok(cast.has(group));
  const {region,p,run}=rig(1,def),live=()=>region.missionGraph.runs.find(row=>row.id===run.id),step=(ticks=1)=>{for(let i=0;i<ticks;i++)advanceMissionSystem(region,.05,[def]);};
  // The run is moved to a step that brings the ships in, then to the step under test: what lies between is not what this checks.
  const nodes=run.definitionSnapshot.nodes,wait=next=>({title:'Before',text:'Before.',objective:{type:'wait',seconds:.5},onSuccess:next});
  nodes.before={...wait(id),enter:[...cast.values()]};
  nodes[run.node]=wait('before');
  return {region,p,def,step,live,ships:()=>ships(region,live(),group),
    offered:()=>missionSystemView(region,p,[def]).active.actions.some(action=>action.action==='retryStep'),
    retry:()=>missionOrder(region,p,{action:'retryStep',runId:run.id,runRevision:live().revision},[def])};
}
const lose=rows=>{for(const ship of rows){ship.hull=0;ship.destroyed=true;}};

test('the real missions have steps that are lost with a borrowed ship',()=>{
  for(const [mission,id] of [['ch5-movements','hunt'],['ch3-severed-dreams','disable'],['side-cradles','home']])assert.ok(steps.some(step=>step.definition.id===mission&&step.id===id),mission+'/'+id);
});
for(const row of steps)test('a retry gives the ship back: '+row.definition.id+'/'+row.id,()=>{
  const c=stand(row);c.step(40);
  assert.equal(c.live().node,row.id);
  const before=c.ships().map(ship=>({id:ship.id,hull:ship.hull}));
  assert.ok(before.length);
  for(let round=0;round<2;round++){
    lose(c.ships());c.step();
    assert.notEqual(c.live().node,row.id,'the loss ends the step');
    if(c.live().stage!=='active'||!c.offered())return assert.equal(round,0);// this failure ends the mission, or is not one to retry
    assert.equal(c.retry(),true,c.region.missionGraph.notice);
    c.step(20);
    assert.equal(c.live().node,row.id,'the step goes on');
    const after=c.ships();
    assert.deepEqual(after.map(ship=>ship.id),before.map(ship=>ship.id),'the same ships, each once');
    assert.ok(after.every(ship=>!ship.destroyed&&ship.hull>0));
  }
});
test('a run from an older save, with no copy of the ships, is not offered a retry that fails at once',()=>{
  const c=stand(steps.find(step=>step.definition.id==='ch5-movements'&&step.id==='hunt'));c.step(40);
  lose(c.ships());c.step();assert.equal(c.offered(),true);
  delete c.live().retryShips;
  assert.equal(c.offered(),false);
});
test('the copy goes when the run moves on',()=>{
  const c=stand(steps.find(step=>step.definition.id==='ch5-movements'&&step.id==='hunt'));c.step(40);
  assert.ok(c.live().retryShips);
  JSON.parse(JSON.stringify(c.live().retryShips));
  for(const ship of c.ships()){ship.hull=1;ship.disabled=true;}
  c.step(2);assert.notEqual(c.live().node,'hunt');
  assert.equal(c.live().retryShips,undefined);
});
