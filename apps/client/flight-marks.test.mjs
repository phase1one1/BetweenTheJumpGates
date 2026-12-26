import test from 'node:test';
import assert from 'node:assert/strict';
import {battleMark,operationSite,flightMarks} from './flight-marks.mjs';

const port={id:'dock',kind:'port',surface:true,name:'Dock',x:0,y:0,z:0,radius:100};
const gate={id:'gate',kind:'gate',name:'Gate',x:9000,y:0,z:0,radius:200};
const pilot={x:0,y:0,z:0};
const view=(state={},rest={})=>flightMarks({state:{sites:[port,gate],targets:[],traffic:[],pilots:[],routes:[{destination:'narn',name:'Narn'}],...state},
  systemId:'here',pilot,sites:[port,gate],...rest});
const cue={id:'battle-1',x:5000,y:0,z:0,members:[]};

test('with nothing to do, the bearing line points at the first charted site',()=>{
  const marks=view();
  assert.equal(marks.destination.id,'dock');
  assert.equal(marks.missionTarget,undefined);
  assert.equal(marks.toBattle,false);
});

test('the mission target owns the bearing until the pilot plots another waypoint',()=>{
  const state={targets:[{id:'raider',name:'Raider',x:1,y:2,z:3}]},focus={systemId:'here',entityId:'raider'};
  assert.equal(view(state,{focus}).destination.id,'raider');
  const plotted=view(state,{focus,plotted:gate});
  assert.equal(plotted.destination.id,'gate');
  assert.equal(plotted.missionTarget.objectiveLabel,'Raider');
});

test('an objective in another system is marked at the gate that leads there',()=>{
  const marks=view({}, {focus:{systemId:'narn'},hop:'narn'});
  assert.equal(marks.missionTarget.id,'gate');
  assert.equal(marks.missionTarget.objectiveLabel,'Gate to Narn');
});

test('an intercept owns the bearing; a followed battle gives way to a mission or a plotted waypoint',()=>{
  const focus={systemId:'here',siteId:'gate'},tracked={battleCue:{...cue,tracked:true}};
  const flying=flightMarks({state:{sites:[port],routes:[]},systemId:'here',pilot:{...pilot,interceptStage:{target:cue}},sites:[port],plotted:port});
  assert.equal(flying.toBattle,true);
  assert.equal(flying.destination.x,cue.x);
  assert.equal(view(tracked).toBattle,true);
  assert.equal(view(tracked,{focus}).toBattle,false);
  assert.equal(view(tracked,{plotted:gate}).toBattle,false);
  assert.equal(view({battleCue:cue}).toBattle,false,'a passing report never takes the bearing');
});

test('a battle marker has no time limit during an intercept or while the battle is followed',()=>{
  assert.equal(battleMark({battleCue:cue},'here',pilot).followed,false);
  assert.equal(battleMark({battleCue:{...cue,tracked:true}},'here',pilot).followed,true);
  const own=battleMark({},'here',{interceptStage:{target:{x:1,y:2,z:3}}});
  assert.equal(own.followed,true);
  assert.equal(own.cue.id,'intercept:here');
});

test('a step at a bare position in this system is a place of its own',()=>{
  const step={runId:'r1',systemId:'here',position:[1,2,3],title:'Mission',navigationLabel:'Rendezvous'};
  assert.deepEqual(operationSite(step,'here'),{id:'operation-r1',name:'Rendezvous',x:1,y:2,z:3,radius:100,kind:'mission'});
  assert.equal(operationSite(step,'elsewhere'),undefined);
  assert.equal(operationSite({...step,targetId:'ship'},'here'),undefined);
  assert.equal(operationSite(undefined,'here'),undefined);
});
