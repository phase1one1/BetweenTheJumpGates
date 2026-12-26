import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';

function fixture(){
  const defs=structuredClone(missionDefinitions);
  const node=defs.find(d=>d.id==='ch3-severed-dreams').nodes.secede;
  // Make room for the extra test orders within the per-node event budget.
  node.events=node.events.filter(event=>!['we-hold','wings-hold'].includes(event.id));
  const wing=node.enter.find(e=>e.group==='ef-furies');
  delete wing.arrival;
  wing.carrierGroup='ef-destroyer';
  const order={type:'launchWing',group:wing.group};
  node.events.push({id:'recall',after:18,trigger:{kind:'elapsed'},effects:[{type:'release',groups:[wing.group],depart:true}]},
    {id:'resortie',after:19,trigger:{kind:'elapsed'},when:{groupExited:{group:wing.group,kind:'carrier',target:wing.carrierGroup}},effects:[order]});
  return {wing,order,node,check:()=>validateMissionDefinitions(defs)};
}

test('the first 3.1 Omega can deploy a matched wing and order a second sortie',()=>{
  fixture().check();
  for(const edit of [
    ({wing})=>wing.ships[0].count=2,({wing})=>wing.ships[1].hullId='frazi',
    ({wing})=>wing.carrierGroup='b5-wing',({wing})=>wing.arrival='gate',
    ({order})=>order.group='b5-wing',({wing})=>wing.ships[0].disabled=true
  ]){
    const sample=fixture();edit(sample);
    assert.throws(sample.check,/carrier|launchWing/i);
  }
});

test('loss of the first launch does not clear a staggered wave',()=>{
  const group={ids:['a'],outcomes:{a:{destroyed:true,hull:0}},pendingLaunch:[1]};
  const check=()=>testMissionPredicate({groupDestroyed:'wing'},{},{groups:{wing:group}});
  assert.equal(check(),false);
  group.pendingLaunch=[];
  assert.equal(check(),true);
});
