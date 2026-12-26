import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';

const scene=defs=>defs.find(d=>d.id==='ch3-shadow-dancing').nodes;
// Morden's table as plain talk: the refusal costs one more line of conversation and leads to the same place.
function definitions(){
  const defs=structuredClone(missionDefinitions),nodes=scene(defs),plain=(choice,next)=>({id:choice.id,label:choice.label,consequence:choice.consequence,next});
  const [listen,refuse]=nodes.morden.choices;
  nodes.morden.choices=[plain(listen,'mordenTake'),plain(refuse,'mordenRefusal')];
  nodes.mordenRefusal.choices=[plain(nodes.mordenRefusal.choices[0],'mordenTake')];
  delete nodes.gorashDock;delete nodes.otherCourier;return defs;
}

test('effect-free replies may rejoin directly or through one effect-free reply',()=>{
  const defs=definitions(),nodes=scene(defs);
  assert.doesNotThrow(()=>validateMissionDefinitions(defs));
  nodes.sorelScene.choices.push({...nodes.sorelScene.choices[0],id:'launch-too'});// directly; Morden's refusal above goes through a reply
  assert.doesNotThrow(()=>validateMissionDefinitions(defs));
});

test('outcome forks and follow-ups with effects still require opposite pull',()=>{
  for(const change of [nodes=>{nodes.morden.choices[1].next='sorel';},
    nodes=>{nodes.morden.choices[1].effects=[{type:'flag',key:'test.branch',value:true}];},
    nodes=>{nodes.mordenRefusal.choices[0].effects=[{type:'flag',key:'test.branch',value:true}];},
    nodes=>{nodes.mordenRefusal.enter=[{type:'flag',key:'test.branch',value:true}];},
    nodes=>{nodes.mordenRefusal.at={systemId:'gorash',portId:'gorash-port'};},
    nodes=>{nodes.morden.choices[1].remembers='canon_morden';}]){
    const defs=definitions();change(scene(defs));
    assert.throws(()=>validateMissionDefinitions(defs),/needs pull order or ambition/);
  }
});
