// The case `who-writes` (content/systems/word/cases/who-writes.mjs) and what it does in side-pier and 3.1, through the real catalogue,
// orders and spawns. A pilot who never touched the case gets exactly the mission as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import whoWrites from '../../content/systems/word/cases/who-writes.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';
import {addFittedPilot} from './benchmark-loadouts.mjs';
import {applyAccessChanges} from './consequences.mjs';
import {peekWord} from './word-state.mjs';
import {wordTick} from './venue-word-settle.mjs';
import {whereIs} from './venue-word-where.mjs';

const CASE='who-writes',chapters12=['ch1-firing-line','ch1-mind-war','ch1-chrysalis','ch2-geometry','ch2-coming-of-shadows','ch2-twilight'];
const RIGHT=['pia-costa','part-on-the-bench'];
function world(){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set();
  const epsilon=region.get('epsilon');addFittedPilot(epsilon,'p0','Pilot 0');const pilot=epsilon.pilots.get('p0');pilot.legalId='seat-0';
  Object.assign(pilot,{docked:true,portId:'station',speed:0});region.missionOnline.add(pilot.legalId);
  applyAccessChanges(pilot.account,[{kind:'access',stationId:'epsilon',zone:'blue',grant:true}]);
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2259;state.resolved=chapters12.slice(0,5);
  const c={region,state,pilot};
  c.move=(systemId,{portId,position=[0,0,0]}={})=>{for(const w of region.values())w.pilots.delete(pilot.id);region.get(systemId).pilots.set(pilot.id,pilot);
    const site=portId&&region.get(systemId).sites.find(s=>s.id===portId);Object.assign(pilot,site?{docked:true,portId,x:site.x,y:site.y,z:site.z}:{docked:false,portId:null,x:position[0],y:position[1],z:position[2]},{speed:0});return c;};
  c.order=fields=>missionOrder(region,pilot,fields,missionDefinitions);
  c.view=()=>missionSystemView(region,pilot,missionDefinitions);
  c.at=name=>{const at=whereIs(name);return c.move(at.systemId,{portId:at.portId});};
  c.hear=(...ids)=>{for(const id of ids){const clue=whoWrites.clues.find(row=>row.id===id);c.at(clue.from);assert.equal(c.order({action:'wordHear',piece:id}),true,id+': '+state.notice);}return c;};
  c.answer=picks=>{c.at('Joss Harrow');return c.order({action:'wordAnswer',case:CASE,picks,to:'Joss Harrow'});};
  c.leave=()=>{pilot.docked=false;wordTick(region,.1);pilot.docked=true;return c;};
  // 2260, chapter 3 open.
  c.later=(flags={})=>{state.year=2260;state.resolved=[...chapters12];Object.assign(state.flags,flags);return c;};
  c.accept=(id,portId,systemId)=>{c.move(systemId,{portId});assert.ok(c.order({action:'accept',missionId:id,offerRevision:state.worldRevision}),state.notice);return state.runs.at(-1);};
  c.choose=(run,choiceId)=>assert.ok(c.order({action:'choose',runId:run.id,runRevision:run.revision,choiceId}),state.notice);
  return c;
}
const all=whoWrites.clues.map(clue=>clue.id);

test('three clues clear two of the three and only Dina’s contradicts the third; right, late, and each wrong name has its own reply',()=>{
  const right=world().hear(...all);assert.equal(right.answer(RIGHT),true);
  assert.equal(peekWord(right.pilot.account).cases[CASE].solved,'right');
  const short=world().hear('three-keys','soup-at-two');assert.equal(short.answer(RIGHT),false,'two clues are not enough');
  for(const [picks,reply] of [[['len-tarrow','soup-at-two'],/harbour office till supper/],[['rufus-hale','ten-past-two'],/ticket to Procyon/],[['pia-costa','three-keys'],/doesn’t prove it/]]){
    const c=world().hear(...all);assert.equal(c.answer(picks),true,picks[0]);
    assert.match(c.view().venue.word.answers[0].result.text,reply,picks[0]);
    c.leave();assert.equal(c.answer(RIGHT),true);assert.equal(peekWord(c.pilot.account).cases[CASE].solved,'late');
  }
});

const states={quiet:c=>c.hear(...all).answer(RIGHT),known:c=>{c.hear(...all);c.answer(['rufus-hale','ten-past-two']);},neither:()=>{}};
function pier(state,fork){
  const c=world();states[state](c);c.later({});
  const run=c.accept('side-pier','harbor','new_harbor');c.choose(run,fork);
  const heard=new Set(),listen=()=>{for(const hail of run.hailEvents??[])heard.add(hail.text);};
  return {c,run,listen,said:()=>[...heard].join(' | ')};
}

test('Holding the Pier, petition: a quiet pilot finds Plain Count drawn off by Barge Nine; a known one is named; nobody else sees a change',()=>{
  for(const state of Object.keys(states)){
    const {c,run,said,listen}=pier(state,'petition');assert.equal(run.node,'petition',state);
    const enter=run.definitionSnapshot.nodes.petition.enter;
    c.move('wayfarer',{position:[enter[0].position[0],enter[0].position[1]+5000,enter[0].position[2]]});
    for(let t=0;t<90;t++){advanceMissionSystem(c.region,.2,missionDefinitions);tickRegion(c.region,.2);listen();}
    const [cutter]=findMissionEntities(c.region,run,'names-cutter'),barge=findMissionEntities(c.region,run,'barge-nine');
    assert.equal(barge.length,state==='quiet'?1:0,state);
    const [x,y,z]=enter[0].position,moved=Math.hypot(cutter.x-x,cutter.y-y,cutter.z-z);
    assert.equal(moved>500,state==='quiet',state+' moved '+moved);
    assert.equal(/paid by the week/.test(said()),state==='quiet',state);
    assert.equal(/from last year/.test(said()),state==='known',state);
    assert.equal(/We’ll have that\./.test(said()),state==='neither',state);
  }
});

test('Holding the Pier, the standoff and the vote: the cutter’s second line and the voices follow the case',()=>{
  for(const state of Object.keys(states)){
    const {c,run,said,listen}=pier(state,'hold');
    const mouth=run.definitionSnapshot.nodes.mouth.objective;c.move('new_harbor',{position:mouth.position});advanceMissionSystem(c.region,.2,missionDefinitions);
    assert.equal(run.node,'standoff');
    for(let t=0;t<61;t++){advanceMissionSystem(c.region,1,missionDefinitions);listen();}
    assert.equal(/not on our sheet/.test(said()),state==='quiet',state);
    assert.equal(/had your name since last year/.test(said()),state==='known',state);
    assert.equal(run.node,'vote');c.move('new_harbor',{portId:'harbor'});
    const voices=c.view().active.voices??[],text=JSON.stringify(voices);
    assert.equal(/tug on the left/.test(text),state==='quiet',state+' '+text);
  }
});

test('the annex voices: Joss thanks the pilot who found her, warns the one who guessed, and says nothing to the rest',()=>{
  for(const [state,pattern] of [['quiet',/That’s your doing, that is/],['known',/That’s your doing, that is|never did find out/],['neither',null]]){
    const c=world();states[state](c);c.later({});c.accept('side-pier','harbor','new_harbor');
    const text=JSON.stringify(c.view().active.voices??[]);
    assert.equal(/That’s your doing, that is/.test(text),state==='quiet',state);
    assert.equal(/never did find out/.test(text),state==='known',state);
    assert.equal(pattern===null&&text!=='[]',false);
  }
});

test('3.1: Vigil looks up a quiet pilot for six seconds of flight, names a known one, and the held pier keeps its ten',()=>{
  for(const [state,flags,held] of [['neither',{},0],['known',{},0],['quiet',{},6],['quiet',{'side.pier':'held'},10],['neither',{'side.pier':'held'},10]]){
    const c=world();states[state](c);c.later({...flags,'ch1.ruskHidden':true});
    const run=c.accept('ch3-severed-dreams','station','epsilon');c.choose(run,'cover');
    const text=JSON.stringify(c.view().active.voices??[]),tag=state+' '+held;
    assert.equal(/not on our sheet/.test(text),state==='quiet'&&!flags['side.pier'],tag);
    assert.equal(/on a list from New Harbor/.test(text),state==='known',tag);
    c.choose(run,'disable');
    const [vigil]=findMissionEntities(c.region,run,'vigil-cutter'),[shuttle]=findMissionEntities(c.region,run,'clinic-shuttle');
    const step=()=>advanceMissionSystem(c.region,.25,missionDefinitions);
    step();assert.equal(vigil.missionHold,held>0,tag);
    if(held){
      c.move('epsilon',{position:[shuttle.x,shuttle.y+400,shuttle.z]});
      for(let i=0;i<held*4-2;i++){step();assert.ok(vigil.missionHold,tag+' at '+i/4);}
      for(let i=0;i<3;i++)step();assert.equal(vigil.missionHold,false,tag);
    }
  }
});

test('a docker at the ramp says what the lists held about the pilot',()=>{
  for(const state of Object.keys(states)){
    const c=world();states[state](c);c.later({});
    const run=c.accept('ch3-severed-dreams','station','epsilon');run.node='deported';c.move('epsilon',{portId:'station'});
    const text=JSON.stringify(c.view().active.voices??[]);
    assert.equal(/‘withdrawn’/.test(text),state==='quiet',state);
    assert.equal(/in the furnace/.test(text),state==='known',state);
  }
});
