import test from 'node:test';
import assert from 'node:assert/strict';
import {definitions} from '../../packages/sim/mission-autoplay-support.mjs';
import {localEscapeLeg,nodeKind,playStoryboardRun} from './storyboard/run.mjs';

const mission=id=>definitions.find(d=>d.id===id);
const tragedy=mission('ch5-tragedy'),{chase,run}=tragedy.nodes;
// The chase has two ways out; a change is made to both.
const changed=fields=>({...chase.objective,objectives:chase.objective.objectives.map(goal=>({...goal,...fields}))});

test('the storyboard runs for the marker only during a timed local escape',()=>{
  assert.equal(localEscapeLeg(chase),true);
  assert.equal(nodeKind(chase),'fight','the pursuit must be flown');
  for(const node of [run,mission('ranger-long-watch').nodes.hold,mission('ch5-ragged-edge').nodes.raid,
    {...chase,timeout:undefined},{...chase,onFailure:undefined},{...chase,objective:changed({mustAvoidDetection:true})},
    {...chase,enter:chase.enter.map(spawn=>({...spawn,awake:false}))},
    {...chase,objective:changed({systemId:'epsilon'})}]){
    assert.equal(localEscapeLeg(node),false);
  }
});

test('the Cutter pursuit cannot reuse a completed leg or teleport when the flight budget runs out',()=>{
  const def={...tragedy,start:'chase'};
  const result=playStoryboardRun(def,{definitions:definitions.map(d=>d.id===def.id?def:d),
    reuseLegs:new Map([['chase','previous path']]),maxFlownSeconds:0});
  assert.match(result.error,/flown-time budget used at chase/);
  assert.equal(result.outcome,'active');
  assert.ok(!result.nodes.some(n=>n.fallback||n.reused||n.teleported));
});

test('a pilot under local pursuit steers to the marker and reports a short flight honestly',()=>{
  // Reverse the local course so this short check can undock in the pursuit system.
  const port={systemId:'wayfarer',portId:'wayfarer-port'};
  const def={...tragedy,start:'chase',contact:{...tragedy.contact,...port},offer:{...tragedy.offer,...port},
    nodes:{...tragedy.nodes,chase:{...chase,objective:changed({position:run.objective.position})}}};
  const inputs=[];
  const result=playStoryboardRun(def,{definitions:definitions.map(d=>d.id===def.id?def:d),maxFlownSeconds:1,
    trace:({pilot})=>inputs.push({...pilot.input})});
  assert.match(result.error,/chase still active/);
  assert.ok(result.nodes[0].hostiles>0);
  assert.ok(inputs.some(cmd=>cmd.thrust>0&&Math.abs(cmd.strafe)>0));
  assert.ok(inputs.every(cmd=>!cmd.fire));
  assert.ok(!result.nodes[0].teleported&&!result.nodes[0].fallback);
});
