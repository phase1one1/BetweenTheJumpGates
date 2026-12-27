import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions,testMissionPredicate} from './mission-graph.mjs';
import {lossPending} from './mission-objective-failure.mjs';

test('a failed defence follows the cinematic but clears on a fresh playable objective',()=>{
  const definition=id=>missionDefinitions.find(d=>d.id===id);
  const history=[{node:'homeward',completed:{outcome:'failure'}},{node:'sanctuaryDock'}];
  const run={definitionSnapshot:definition('ch2-twilight'),history,stage:'active',node:'sanctuaryDock'};
  assert.equal(lossPending(run),true);
  history.push({node:'sanctuaryBattle'});run.node='sanctuaryBattle';
  assert.equal(lossPending(run),false);
  // A place to be in that asks for nothing (noHold) is still a scene, so the loss stays.
  const held={definitionSnapshot:definition('ch4-into-the-fire'),history:[{node:'screen',completed:{outcome:'failure'}},{node:'challenge'}],stage:'active',node:'challenge'};
  assert.ok(held.definitionSnapshot.nodes.challenge.objective.position);
  assert.equal(held.definitionSnapshot.nodes.challenge.objective.noHold,true);
  assert.equal(lossPending(held),true);
});

test('the escort marker must point to one reachable gate destination',()=>{
  const definitions=structuredClone(missionDefinitions);
  const nodes=definitions.find(d=>d.id==='ch1-mind-war').nodes;
  const transit=nodes.crossing.enter.find(e=>e.type==='transit');
  delete transit.returnPortId;
  transit.systemId='sol';
  assert.throws(()=>validateMissionDefinitions(definitions),/adjacent system/);
  transit.systemId='wayfarer';
  // The branch below reads this flag, so the mission has to declare it.
  definitions.find(d=>d.id==='ch1-mind-war').resources.reads.push('flag:ch1.ionaRegistered');
  nodes.depart.branches=[{when:{flag:'ch1.ionaRegistered',equals:true},next:'arrive'}];
  assert.throws(()=>validateMissionDefinitions(definitions),/disagree on whether to transit/);
});

test('defense credit is limited to eligible waves and a friendly ward',()=>{
  const definitions=structuredClone(missionDefinitions);
  const goal=definitions.find(m=>m.id==='side-proxima').nodes.blockade.objective;
  Object.assign(goal,{creditGroups:['loyal-reinforcements'],protectGroup:'alpha',drawFireCredit:1});
  const check=()=>validateMissionDefinitions(definitions);
  check();
  for(const [key,bad] of [['creditGroups',['alpha']],['creditGroups',['loyal-reinforcements','loyal-reinforcements']],
    ['protectGroup','loyal-reinforcements'],['drawFireCredit',Infinity],['drawFireCredit',goal.minDamage+1]]){
    const value=goal[key];
    goal[key]=bad;
    assert.throws(check,/creditGroups|local hostile|protectGroup|drawFireCredit/);
    goal[key]=value;
  }
});

function sample(){
  const definitions=structuredClone(missionDefinitions);
  const nodes=id=>definitions.find(d=>d.id===id).nodes;
  const hold=nodes('side-pier').standoff;
  const comms=Object.values(nodes('side-pier')).find(node=>node.objective.type==='choice');
  Object.assign(comms,{failWhen:{standing:{faction:'earth',min:90}},onFailure:'failure',failureBranches:[{cause:'condition',next:'failure'}]});
  Object.assign(hold.objective,{systemId:'new_harbor',position:[200,100,0],radius:300});
  hold.onFailure='failure';
  hold.timeout=100;
  hold.failureBranches=[{cause:'timeout',next:'missed'}];
  nodes('side-pier').missed={title:'Missed the vote',text:'The hearing has ended.',objective:{type:'wait',seconds:1},onSuccess:'failure'};
  const ferry=nodes('ch1-mind-war').crossing.enter.find(e=>e.type==='transit');
  ferry.returnPortId='wayfarer-port';
  const battle=nodes('ch3-shadow-dancing').coverCivilians;
  const order={type:'release',groups:['civilian-screen'],depart:true,recoverGroup:'evac-screen'};
  battle.enter.push(order);
  const exit={group:'civilian-screen',kind:'carrier',target:'evac-screen',min:2};
  battle.failureBranches=[{when:{groupExited:exit},next:battle.onFailure}];
  return {hold,ferry,order,exit,check:()=>validateMissionDefinitions(definitions)};
}

test('a hold, destination berth and carrier recovery validate on actual campaign paths',()=>sample().check());

test('invalid authoring fails before ships launch, including unreachable failure branches',()=>{
  for(const [edit,pattern] of [
    [s=>delete s.hold.objective.radius,/position hold/],
    [s=>s.hold.failureBranches[0].next='standoff',/cycles/],
    [s=>s.hold.failureBranches[0].next='typo',/dangling/],
    [s=>s.hold.failureBranches[0].cause='condition',/cause/],
    [s=>s.ferry.returnPortId='harbor',/berth/],
    [s=>s.order.recoverGroup='civilian-screen',/recoverGroup/],
    [s=>s.order.recoverGroup='sorel-interceptors',/recoverGroup/],
    [s=>s.exit.kind='cleanup',/groupExited/],
    [s=>s.exit.min=0,/groupExited/],
    [s=>s.exit.target='nowhere',/carrier/]
  ]){
    const s=sample();edit(s);assert.throws(s.check,pattern);
  }
});

test('exit receipts count only the right leg, destination and current ships, excluding legacy and blocked departures',()=>{
  const receipt=target=>({departed:true,exit:{kind:'dock',target}});
  const outcomes={a:receipt('station'),b:receipt('other'),c:{departed:true},d:{departed:true,exit:{kind:'cleanup'}},old:receipt('station')};
  const run={groups:{wing:{ids:['a','b','c','d'],outcomes}}};
  const check=min=>testMissionPredicate({groupExited:{group:'wing',kind:'dock',target:'station',min}},{},run);
  assert.equal(check(1),true);assert.equal(check(2),false);
  outcomes.b=receipt('station');assert.equal(check(2),true);
  assert.equal(testMissionPredicate({groupDeparted:'wing'},{},run),true);
});
