import test from 'node:test';
import assert from 'node:assert/strict';
import {createMusicPlayer} from './music/music-player.js';
import {createMusicDirector,musicView} from './music/music-director.mjs';
import {createEncounterTracker} from './music/encounters.mjs';
import {musicKitFiles} from './music-kit-files.js';
import {titleSamples} from './music/title-score.mjs';
import {createKit,pickSample} from './music/sample-kit.mjs';
import {compileCue} from './music/score.mjs';
import {cues} from './music/cues/index.mjs';
import {buildMissionResult} from '../../packages/sim/mission-result.mjs';
import {chapterFourMissions} from '../../content/missions/chapter4.mjs';
import {chapterFiveMissions} from '../../content/missions/chapter5.mjs';
import {enqueueShipBlast} from '../../packages/sim/ship-blast.mjs';
import {impactSnapshot} from '../../packages/sim/flight-combat.mjs';

test('all seven calls use the recorded orchestra and the menu requests only its own notes',()=>{
  for(const key of ['title','ancient','reveal','loss','rupture','homecoming','coda']){
    const kit=createKit(),all=musicKitFiles.samples;
    const samples=key==='title'?titleSamples(all):all;
    if(key==='title')assert.ok(samples.length<all.length/5);
    for(const sample of samples)(kit.instruments[sample.inst]??=[]).push(sample);
    const {events,secondsPerBeat}=compileCue(cues['stinger.'+key]);
    for(const e of events)assert.ok(pickSample(kit,e.inst,e.midi,e.vel,e.dur*secondsPerBeat),key+' '+e.inst+' '+e.midi);
  }
});

const origin={x:0,y:0,z:0};
const pilot={...origin,id:'p'};
const snapshot=(extra={})=>({tick:100,systemId:'sol',pilots:[pilot],...extra});
test('actual chapter four and five campaign settlements play unique endings on success only',()=>{
  for(const [id,definitions,expected] of [['ch4-endgame',chapterFourMissions,'homecoming'],['ch5-fall',chapterFiveMissions,'coda']]){
    const definition=definitions.find(d=>d.id===id);
    const view=(runId,stage)=>{
      const run={id:runId,definitionId:definition.id,stage,title:definition.title,history:[]};
      const missionResult=buildMissionResult({run,definition});
      return musicView(snapshot({pilots:[{...pilot,account:{missionResult}}]}),pilot.id);
    };
    const director=createMusicDirector();
    assert.equal(director.update(view('old','success'),0).stinger,undefined);
    assert.equal(director.update(view('fail','failure'),2).stinger,'failed');
    assert.equal(director.update(view('active','success'),20).stinger,expected);
    assert.equal(director.update(view('active','success'),50).stinger,undefined);
  }
});
test('reveal uses the live authored shot once, yields to an outcome and keeps the critical bed',()=>{
  const event=chapterFourMissions.flatMap(m=>Object.values(m.nodes)).flatMap(n=>n.events??[]).find(e=>e.id==='hybrid-reveal');
  const view=musicView(snapshot(),pilot.id,{live:true,id:'run:line:beat:'+event.id,cue:event.beat.cue});
  const d=createMusicDirector();
  d.update(musicView(snapshot(),pilot.id),0);
  const shot=d.update(view,1);
  assert.equal(shot.cue,'critical');
  assert.equal(shot.stinger,'reveal');
  assert.equal(d.update({...view,result:{runId:'r',outcome:'failure'}},2).stinger,'failed');
  assert.equal(d.update(view,20).stinger,undefined);
});
test('first nearby ancient on either contact list plays once per pilot and respects travel',()=>{
  const encounter=createEncounterTracker();
  const ship={...origin,id:'a',hullId:'shadow-vessel'};
  const observe=(extra,p=pilot)=>encounter.observe(snapshot(extra),p);
  assert.equal(observe({targets:[{...ship,x:9999}]}),undefined);
  assert.equal(observe({traffic:[ship]},{...pilot,docked:true}),undefined);
  assert.equal(observe({traffic:[ship]}),'ancient');
  encounter.accepted('ancient');
  assert.equal(observe({targets:[ship]}),undefined);
  assert.equal(observe({targets:[ship],systemId:'proxima'}),undefined);
  assert.equal(observe({targets:[ship]},{...pilot,id:'p2'}),'ancient');
});
test('the live player remembers a protected ship through its reactor warning and rejects old, distant and repeated blasts',()=>{
  const calls=[];
  let now=0;
  const player=createMusicPlayer({state:'running'},{},{now:()=>now,kitFiles:null,engineFactory:()=>({
    play(){},setExploration(){},stinger:id=>calls.push(id),dispose(){},
  })});
  const ship={id:'ship',hullId:'omega',missionRole:'protect',...origin};
  const world={tick:100,impacts:[],serial:0,pilots:new Map()};
  const event=enqueueShipBlast(world,ship,null);
  assert.equal(event.blastClass,'capital');
  const frame=(extra={})=>player.update(snapshot(extra),pilot.id);
  const blast=(tick,extra={})=>frame({tick,impacts:[{...impactSnapshot(world,event),...extra}]});
  frame({traffic:[ship]});
  blast(101);
  event.detonated=true;
  now=3;blast(event.detonateTick);
  now=3.1;blast(event.detonateTick+3);
  now=16;blast(event.detonateTick+5);
  blast(event.detonateTick+400);
  blast(600,{id:2,detonateTick:600,x:10000});
  assert.deepEqual(calls,['stinger.loss']);
  blast(601,{id:3,detonateTick:601,targetId:'foe'});
  assert.deepEqual(calls,['stinger.loss','stinger.rupture']);
  player.dispose();
});
