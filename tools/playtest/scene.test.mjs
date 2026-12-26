import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {benchmarkFit} from '../../packages/sim/mission-combat-flight.mjs';
import {newRegion,order,place,prepare} from '../../packages/sim/mission-autoplay-support.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';
import {reachOf} from './mechanics.mjs';
import {createRecorder} from './recorder.mjs';
import {berthBefore,cutToScene,sayGiven,sceneOver,walkUpTo,wayTo} from './scene.mjs';
import {onlySteps} from '../review/scene-review.mjs';

const mission=id=>missionDefinitions.find(row=>row.id===id);
/** A pilot in port with the offer, walked up to a step. */
function walked(id,step,to){
  const region=newRegion(),definition=mission(id),home=region.get('epsilon'),way=wayTo(definition,step);addPilot(home,'p','Pilot',benchmarkFit(5).loadout);const pilot=home.pilots.get('p');pilot.legalId='seat:p';
  prepare(region,definition,pilot);place(region,pilot,'epsilon',{portId:'station'});
  const went=walkUpTo({region,pilotId:'p',definition,way,to:to??berthBefore(definition,way)});assert.equal(went.error,undefined);
  const run=()=>region.missionGraph.runs.at(-1);return {region,definition,way,went,run,pilot:()=>locate(region,'p').pilots.get('p'),group:name=>findMissionEntities(region,run(),name)};
}

test('every step of every mission has a way to it, from a berth',()=>{
  for(const definition of missionDefinitions)for(const id of reachOf(definition).all){
    const way=wayTo(definition,id);assert.ok(way,definition.id+'/'+id);assert.equal(way.nodes[0],definition.start);assert.equal(way.nodes.at(-1),id);assert.ok(way.nodes.includes(berthBefore(definition,way)));
  }
  assert.equal(wayTo(mission('ch5-movements'),'nowhere'),null);
});
test('a step behind a gossip case: the case is found in the condition, solved, and named',()=>{
  const {way,run,region,pilot,went}=walked('ch5-movements','service');
  assert.deepEqual(way.given.map(sayGiven),['the gossip case “it-isnt-them” is solved']);assert.deepEqual(went.seen,['raids','passage','denied']);
  assert.equal(run().node,'denied');assert.ok(pilot().docked);assert.ok(run().cargo.doctors,'the passengers are aboard');
  assert.ok(order(region,pilot(),{action:'choose',choiceId:'rivet'},run()));assert.equal(run().node,'service');
});
test('a step that needs nothing sets nothing, and a way that loses no step comes first',()=>{
  const definition=mission('ch5-movements'),lift=wayTo(definition,'lift');assert.deepEqual([lift.given,lift.letFail],[[],[]]);assert.equal(berthBefore(definition,lift),'pod');
  assert.deepEqual(wayTo(definition,'taken').letFail,['lift']);assert.deepEqual(wayTo(definition,'deskTold').given,[{flag:'ch5.flask',equals:'told'}]);
});
test('ships that earlier steps brought are there',()=>{
  const veil=walked('ch5-veil','run');assert.equal(veil.run().node,'stair');assert.equal(veil.group('column').length,3);assert.equal(veil.group('escorts').length,4);
  const lift=walked('ch5-movements','lift','lift');assert.equal(lift.run().node,'lift');for(const name of ['guard-fleet','holdout-1','holdout-2','families'])assert.ok(lift.group(name).length,name);
});
test('a scene ends with its last step, and what came after is cut off',()=>{
  const steps=[{at:.2,node:'a',status:'active',ended:'done'},{at:10,node:'b',status:'active',ended:'done'},{at:30.4,node:'c',status:'active',ended:'open'}],radio=[{at:.2,text:'an old line'},{at:5,text:'x'},{at:31,text:'y'}];
  assert.equal(sceneOver(steps.slice(0,2),2),false);assert.equal(sceneOver(steps,2),true);
  const cut=cutToScene({steps,radio,seconds:33,status:'unfinished'},{step:'a',count:2,heard:'an old line'});
  assert.deepEqual([cut.steps.length,cut.seconds,cut.status,cut.radio.map(row=>row.text)],[2,30.4,'scene over',['x']]);
  assert.equal(cutToScene({steps:[{...steps[0],ended:'failed'},steps[1]],radio,seconds:33,status:'unfinished'},{step:'a',count:1}).status,'scene lost');
  assert.equal(cutToScene({steps:steps.slice(0,1),radio,seconds:33,status:'success'},{step:'a',count:1}).status,'success','the mission itself ended');
});
test('a recording that begins in the middle opens with the seconds before, and with the keys that are down',()=>{
  const folder=mkdtempSync(join(tmpdir(),'b5-recorder-'));
  try{
    const recorder=createRecorder(folder,{lead:6});recorder.joined('p',0);recorder.message(1,'state',{n:1});recorder.cut(2);
    recorder.act(3,'down','KeyW');recorder.act(3,'down','KeyB');recorder.act(4,'up','KeyB');recorder.act(4,'click',[0,'Go']);
    for(let time=4;time<=20;time++)recorder.message(time,'state',{n:time});
    assert.equal(recorder.begin(20,50_000),6);recorder.message(21,'state',{n:21});recorder.close(8,{title:'t'});
    const rows=JSON.parse(readFileSync(join(folder,'0.json'),'utf8')),info=JSON.parse(readFileSync(join(folder,'info.json'),'utf8'));
    assert.deepEqual(rows.slice(0,3),[[0,'state',{n:13}],[0,'act',['down','KeyW']],[0,'state',{n:14}]]);assert.deepEqual(rows.find(row=>row[2].n===21),[7,'state',{n:21}]);
    assert.ok(!rows.some(row=>row[2]?.[0]==='click'));assert.deepEqual([info.clock,info.seconds],[44_000,8]);
  }finally{rmSync(folder,{recursive:true,force:true});}
});
test('the rules speak only of the steps that were flown',()=>{
  const definition={nodes:{a:{title:'A'},b:{title:'B'}}},rule={id:'x',chances:2,blocks:[{step:'a',saw:'1'},{step:'b',saw:'2'}],notes:['“A”: n','“B”: n'],rows:[{id:'a'},{id:'b'}]};
  assert.deepEqual(onlySteps([rule],['a'],definition),[{id:'x',chances:1,blocks:[{step:'a',saw:'1'}],notes:['“A”: n'],rows:[{id:'a'}]}]);
});
