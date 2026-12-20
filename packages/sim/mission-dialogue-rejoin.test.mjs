import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

const definitions=()=>structuredClone(missionDefinitions);
const scene=defs=>defs.find(d=>d.id==='ch3-shadow-dancing').nodes;

test('effect-free replies may rejoin directly or through one effect-free reply',()=>{
  const defs=definitions(),nodes=scene(defs);
  assert.doesNotThrow(()=>validateMissionDefinitions(defs));
  nodes.morden.choices[1].next='mordenTake';
  delete nodes.mordenRefusal;
  assert.doesNotThrow(()=>validateMissionDefinitions(defs));
});

test('outcome forks and follow-ups with effects still require opposite pull',()=>{
  for(const change of [nodes=>{nodes.morden.choices[1].next='sorel';},
    nodes=>{nodes.morden.choices[1].effects=[{type:'flag',key:'test.branch',value:true}];},
    nodes=>{nodes.mordenRefusal.choices[0].effects=[{type:'flag',key:'test.branch',value:true}];},
    nodes=>{nodes.mordenRefusal.enter=[{type:'flag',key:'test.branch',value:true}];},
    nodes=>{nodes.mordenRefusal.at={systemId:'gorash',portId:'gorash-port'};},
    nodes=>{nodes.morden.choices[1].when={flag:'test.branch',equals:true};},
    nodes=>{nodes.morden.choices[1].remembers='canon_morden';}]){
    const defs=definitions();change(scene(defs));
    assert.throws(()=>validateMissionDefinitions(defs),/needs pull order or ambition/);
  }
});
