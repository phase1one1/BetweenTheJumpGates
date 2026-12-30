import test from 'node:test';
import {BREAK} from './shatter-plan.mjs';
import assert from 'node:assert/strict';
import {createMusicDirector,hostilesInSensorRange,musicTags,musicView,scanWatching,threatIntensity} from './music/music-director.mjs';
import {cues,quietCueFor} from './music/cues/index.mjs';
import {missionMusicTags} from '../../packages/sim/mission-graph.mjs';
import {buildMissionResult} from '../../packages/sim/mission-result.mjs';
import {chapterThreeMissions} from '../../content/missions/chapter3.mjs';
import {chapterFourMissions} from '../../content/missions/chapter4.mjs';
import {createMissionBeatQueue} from './mission-beat-queue.mjs';

const pilot=(extra={})=>({id:'p1',x:0,y:0,z:0,docked:false,jump:null,...extra});
const raider=(id,extra={})=>({id,name:'Raider '+id,aggressor:'p1',armed:true,hull:50,...extra});
// The mission view the server sends (mission-system.mjs missionSystemView .active): the node's music tag, its clock.
const mission=(music,extra={})=>({missionSystem:{active:{music,joined:true,status:'active',systemId:'sol',...extra}}});
const snap=({targets=[],traffic=[],shots=[],me={},systemProfile={culture:'earth'},missionMusic,systemId='sol'}={})=>({pilots:[pilot(me)],targets,traffic,shots,systemProfile,systemId,...(missionMusic&&mission(missionMusic))});
const quiet={present:true,docked:false,hyper:false,culture:'earth',threats:0,missileLock:false};
const pick=r=>[r.cue,r.intensity];

test('Babylon 5 signatures require a local, continuous crossing of that berth',()=>{
  const flight=musicView(snap({systemId:'epsilon'}),'p1');
  const dock=musicView(snap({systemId:'epsilon',me:{docked:true,portId:'station'}}),'p1');
  const d=createMusicDirector();
  assert.equal(d.update(dock,0).stinger,undefined);
  assert.equal(d.update(flight,1).stinger,'launch');
  assert.equal(d.update(flight,2).stinger,undefined);
  assert.equal(d.update(dock,3).stinger,'berth');
  assert.equal(d.update(dock,4).stinger,undefined);
  assert.equal(d.update(flight,5).stinger,undefined,'suppress repeated launch calls');
  assert.equal(d.update(dock,15).stinger,'berth');
  for(const other of [{...dock,portId:'surface'},{...dock,systemId:'sol'},
    {...dock,pilotId:'p2'},{present:false},{...dock,recovering:true}]){
    const player=createMusicDirector();
    player.update(flight,0);
    assert.equal(player.update(other,1).stinger,undefined);
    assert.equal(player.update(flight,2).stinger,undefined);
  }
  d.update(null,30);
  assert.equal(d.update(dock,31).stinger,undefined,'reconnect at the station');
});

test('station signatures yield to encounters and outcomes without consuming their cooldown',()=>{
  const flight={...quiet,pilotId:'p1',systemId:'epsilon',result:{runId:'old',outcome:'success'}};
  const dock={...flight,docked:true,portId:'station'};
  for(const change of [{threats:2},{missionMusic:'critical'},{beat:{cue:'critical',id:'beat'}},
    {jumping:true},{recovering:true},{contacts:1}]){
    const player=createMusicDirector();player.update(dock,0);
    assert.equal(player.update({...flight,...change},1).stinger,undefined);
  }
  const d=createMusicDirector();
  d.update(dock,0);
  assert.equal(d.update(flight,1).stinger,'launch');
  assert.equal(d.update({...dock,result:{runId:'new',outcome:'failure'}},2).stinger,'failed');
  assert.equal(d.update(flight,3).stinger,undefined);
  const victory=createMusicDirector();
  victory.update(flight,0);
  assert.equal(victory.update({...dock,result:{runId:'new',outcome:'success'}},1).stinger,'victory');
});

test('a visible planet strike drives critical music only during charge and firing',()=>{
  const base=snap(),strike={kind:'shatter',age:3,charge:14,from:[1,2,3]};
  const view=bodyStrikes=>musicView({...base,bodyStrikes},'p1');
  assert.deepEqual(pick(createMusicDirector().update(view([strike]),0)),['critical',3]);
  assert.ok(view([{...strike,age:14+BREAK-.5}]).missionMusic,'while the beam burns');
  assert.equal(view([{...strike,age:14+BREAK}]).missionMusic,undefined);
  assert.equal(view([{...strike,kind:'bombard'}]).missionMusic,undefined);
  assert.equal(view([{...strike,age:NaN}]).missionMusic,undefined);
  assert.equal(view({}).missionMusic,undefined);
});

test('the view reads threats, locks, docking, hyperspace, culture and the mission tag from the snapshot',()=>{
  assert.deepEqual(musicView(null,'p1'),{present:false});
  const v=musicView(snap({targets:[raider('a'),raider('b'),raider('c',{aggressor:'other'}),raider('d',{disabled:true})],
    shots:[{kind:'missile',lockId:'p1',ownerId:'a',x:100,y:0,z:0}]}),'p1');
  assert.equal(v.threats,2);assert.equal(v.missileLock,true);assert.equal(v.culture,'earth');
  assert.equal(musicView(snap({me:{docked:true}}),'p1').docked,true);
  assert.equal(musicView(snap({me:{jump:{phase:'hyperspace'}}}),'p1').hyper,true);
  assert.equal(musicView(snap({missionMusic:'battle'}),'p1').missionMusic,'battle');
  assert.equal(musicView(snap({missionMusic:'disco'}),'p1').missionMusic,undefined);
  assert.deepEqual(musicTags,['critical','tension','battle','calm','silent']);
  assert.deepEqual(musicTags,[...missionMusicTags],'the director and the mission graph accept the same tags');
});

test('the mission tag counts only for a joined pilot, in an active run, in the node\'s system; the countdown reads its clock',()=>{
  const base=snap();
  const view=extra=>musicView({...base,...mission('critical',extra)},'p1');
  assert.equal(view({}).missionMusic,'critical');
  assert.equal(view({joined:false}).missionMusic,undefined);
  assert.equal(view({status:'paused'}).missionMusic,undefined);
  assert.equal(view({systemId:'epsilon'}).missionMusic,undefined,'travelling to the set piece is not the set piece');
  assert.equal(view({}).countdown,undefined);
  assert.equal(view({timeLeft:75}).countdown,75);
  assert.equal(view({timeLeft:300,timerHeld:true}).countdown,undefined,'a held clock is not counting');
  assert.equal(musicView({...base,...mission('tension',{timeLeft:30})},'p1').countdown,undefined,'only critical nodes count down');
});

test('tension causes: armed hostiles within sensor range, and a scanner watching the hold',()=>{
  const near=(id,extra={})=>({id,kind:'raider',armed:true,hull:40,x:1500,y:0,z:0,...extra});
  const me=pilot();
  assert.equal(hostilesInSensorRange({traffic:[near('a'),near('far',{x:9000}),near('dead',{disabled:true}),near('trader',{kind:'freighter'}),
    near('navy',{kind:'patrol',hostileNavy:true}),near('gone',{withdrawal:true}),near('unarmed',{armed:false})]},me),2);
  assert.equal(hostilesInSensorRange({targets:[near('e',{kind:undefined,escortRaider:true})]},me),1);
  assert.equal(hostilesInSensorRange({traffic:[near('a')]},{...me,docked:true}),0);
  assert.equal(scanWatching(undefined),0);
  assert.equal(scanWatching({scanning:true}),2);
  assert.equal(scanWatching({inside:true}),1);
  assert.equal(scanWatching({distance:900,warnRange:1000}),1);
  assert.equal(scanWatching({distance:1500,warnRange:1000}),0);
  const v=musicView({...snap({traffic:[near('a')]}),missionSystem:{active:{joined:true,status:'active',detection:{scanning:true}}}},'p1');
  assert.deepEqual([v.contacts,v.scanned],[1,2]);
});

test('threat level sets intensity',()=>{
  assert.equal(threatIntensity({threats:0}),0);
  assert.equal(threatIntensity({threats:1}),1);
  assert.equal(threatIntensity({threats:0,missileLock:true}),2);
  assert.equal(threatIntensity({threats:3}),2);
  assert.equal(threatIntensity({threats:4}),3);
  assert.equal(threatIntensity({threats:2,missileLock:true}),3);
});

test('quiet space, battle on the next bar, calm after 8 s on a phrase, never a restart',()=>{
  const d=createMusicDirector();
  let r=d.update(quiet,0);
  assert.deepEqual([r.cue,r.intensity,r.changed],['quiet.earth',1,true]);
  assert.equal(d.update(quiet,1).changed,false,'the same cue again is not a change');
  r=d.update({...quiet,threats:1},2);
  assert.deepEqual([r.cue,r.intensity,r.align,r.changed],['battle',1,'bar',true]);
  r=d.update({...quiet,threats:4},3);
  assert.deepEqual([r.cue,r.intensity,r.align],['battle',3,'phrase'],'intensity rises at once, without a cue change');
  r=d.update({...quiet,threats:1},4);
  assert.equal(r.intensity,3,'intensity holds for a while after the threat thins');
  r=d.update({...quiet,threats:1},8.5);
  assert.equal(r.intensity,1,'and falls after the hold');
  r=d.update(quiet,9);
  assert.equal(r.cue,'battle','battle holds just after the last threat');
  r=d.update(quiet,16);
  assert.equal(r.cue,'battle','still within 8 s of the last threat');
  r=d.update(quiet,16.6);
  assert.deepEqual([r.cue,r.align],['quiet.earth','phrase']);
});

test('a flicker of threat does not flip the music back and forth',()=>{
  const d=createMusicDirector();d.update(quiet,0);
  const cues=[];
  for(let t=1;t<30;t++)cues.push(d.update({...quiet,threats:t%3===0?1:0},t).cue);
  assert.ok(cues.slice(2).every(c=>c==='battle'),'threat every 3 s keeps battle going');
});

test('hyperspace and docking override battle; docked plays the station cue',()=>{
  const d=createMusicDirector();
  d.update({...quiet,threats:2},0);
  assert.equal(d.update({...quiet,hyper:true,threats:2},1).cue,'hyperspace');
  assert.equal(d.update({...quiet,docked:true},2).cue,'station');
  assert.equal(createMusicDirector({available:['quiet.earth']}).update({...quiet,docked:true},0).cue,null,'silent where a build has no station cue');
  assert.equal(d.update({...quiet,docked:true,missionMusic:'critical'},3).cue,'station','the dock stays the dock, whatever the node says');
  assert.equal(d.update({present:false},3).cue,null);
});

test('quiet space takes the system owner\'s colour; unknown and missing colours fall back to Earth',()=>{
  const colour=culture=>createMusicDirector().update({...quiet,culture},0).cue;
  assert.deepEqual(['earth','neutral','frontier','minbari','narn','centauri','drazi','league',undefined,'vorlon'].map(colour),
    ['quiet.earth','quiet.earth','quiet.earth','quiet.minbari','quiet.narn','quiet.centauri','quiet.drazi','quiet.drazi','quiet.earth','quiet.earth']);
  assert.equal(createMusicDirector({available:['quiet.earth']}).update({...quiet,culture:'narn'},0).cue,'quiet.earth');
  for(const culture of ['earth','minbari','narn','centauri','drazi','league'])assert.ok(cues[quietCueFor(culture)],culture);
  // Every culture a real system has gets a cue that exists.
  return import('../../packages/sim/galaxy-sortie.mjs').then(({systemProfiles})=>{
    for(const {culture} of Object.values(systemProfiles))assert.ok(cues[quietCueFor(culture)],culture);
  });
});

test('tension: on the next bar for a contact or a scan, intensity 2 for a scan in progress or two contacts, calm 6 s after',()=>{
  const d=createMusicDirector();
  d.update(quiet,0);
  let r=d.update({...quiet,contacts:1},1);
  assert.deepEqual([r.cue,r.intensity,r.align],['tension',1,'bar']);
  r=d.update({...quiet,contacts:1,scanned:2},2);
  assert.deepEqual([r.cue,r.intensity,r.changed],['tension',2,true],'a scan raises it without a cue change');
  assert.equal(d.update({...quiet,contacts:2},3).intensity,2);
  assert.equal(d.update(quiet,6).cue,'tension','tension holds a moment after the contact leaves');
  r=d.update(quiet,9.5);
  assert.deepEqual([r.cue,r.align],['quiet.earth','phrase']);
  const b=createMusicDirector();
  b.update({...quiet,contacts:1},0);
  r=b.update({...quiet,contacts:1,threats:1},1);
  assert.deepEqual([r.cue,r.align],['battle','bar'],'the fight breaks out of tension on the next bar');
  assert.equal(b.update({...quiet,contacts:1},12).cue,'tension','after the fight calms, a contact still in range keeps the tension');
  assert.equal(createMusicDirector().update({...quiet,contacts:3,missionMusic:'calm'},0).cue,'quiet.earth','a calm tag keeps contacts quiet');
  assert.equal(createMusicDirector().update({...quiet,missionMusic:'tension'},0).cue,'tension','a tension tag holds it with nothing in range');
  assert.equal(createMusicDirector().update({...quiet,missionMusic:'tension',threats:1},0).cue,'battle','a real fight beats a tension tag');
  assert.equal(createMusicDirector({available:['quiet.earth','battle']}).update({...quiet,contacts:1},0).cue,'quiet.earth');
});

test('mission tags override the inferred mood (hook for phase 2)',()=>{
  const d=createMusicDirector();
  let r=d.update({...quiet,missionMusic:'battle'},0);
  assert.deepEqual([r.cue,r.intensity],['battle',2]);
  r=createMusicDirector({available:['quiet.earth','battle']}).update({...quiet,missionMusic:'critical'},0);
  assert.deepEqual([r.cue,r.intensity],['battle',3],'critical falls back to full battle where its cue is missing');
  const c=createMusicDirector();
  assert.deepEqual(pick(c.update({...quiet,missionMusic:'critical'},0)),['critical',1]);
  assert.deepEqual(pick(c.update({...quiet,missionMusic:'critical',threats:1},1)),['critical',2],'a fight raises critical; it never drops to battle');
  assert.deepEqual(pick(c.update({...quiet,missionMusic:'critical',threats:3},2)),['critical',3]);
  assert.deepEqual(pick(c.update({...quiet,missionMusic:'critical',contacts:2},3)),['critical',3],'intensity holds before it falls');
  const t=createMusicDirector();
  assert.deepEqual(pick(t.update({...quiet,missionMusic:'critical',countdown:240},0)),['critical.countdown',1]);
  assert.deepEqual(pick(t.update({...quiet,missionMusic:'critical',countdown:80},1)),['critical.countdown',2]);
  const last=t.update({...quiet,missionMusic:'critical',countdown:20},2);
  assert.deepEqual([...pick(last),last.changed],['critical.countdown',3,true],'the countdown accelerates as the clock falls');
  assert.equal(createMusicDirector({available:['quiet.earth','critical']}).update({...quiet,missionMusic:'critical',countdown:20},0).cue,'critical');
  assert.equal(createMusicDirector().update({...quiet,missionMusic:'calm'},0).cue,'quiet.earth');
  assert.equal(createMusicDirector().update({...quiet,missionMusic:'calm',threats:1},0).cue,'battle','a real threat beats calm');
});

test('only a newly settled chapter success gets the berth reprise, with the usual cooldown',()=>{
  const finale=chapterThreeMissions.find(d=>d.resolutionYear);
  const ordinary=chapterThreeMissions.find(d=>!d.resolutionYear);
  const view=(id,definition=finale,stage='success')=>{
    const run={id,definitionId:definition.id,title:definition.title,stage,history:[]};
    const missionResult=buildMissionResult({run,definition});
    return musicView(snap({me:{account:{missionResult}}}),'p1');
  };
  const start=musicView(snap({me:{account:{}}}),'p1');
  const d=createMusicDirector();
  d.update(start,0);
  assert.equal(d.update(view('first',ordinary),1).stinger,'victory');
  assert.equal(d.update(view('early'),2).stinger,undefined);
  assert.equal(d.update(view('early'),20).stinger,undefined);
  assert.equal(d.update(view('lost',finale,'failure'),21).stinger,'failed');
  assert.equal(d.update(view('end'),40).stinger,'chapter');
  assert.equal(d.update(view('end'),60).stinger,undefined);
  assert.equal(d.update({...view('other'),pilotId:'p2'},61).stinger,undefined);
  d.update({present:false},62);
  assert.equal(d.update(view('history'),63).stinger,undefined);
  const fresh=createMusicDirector();
  assert.equal(fresh.update(view('history'),0).stinger,undefined);
  assert.equal(fresh.update(view('new'),1).stinger,'chapter');
});

test('stingers: new mission results and won battles, at most one per 10 s',()=>{
  const d=createMusicDirector();
  assert.equal(d.update({...quiet,result:{runId:'old',outcome:'success'}},0).stinger,undefined,'a result already there is history');
  assert.equal(d.update({...quiet,result:{runId:'r2',outcome:'failure'}},1).stinger,'failed');
  assert.equal(d.update({...quiet,result:{runId:'r3',outcome:'success'}},2).stinger,undefined,'too soon after the last stinger');
  assert.equal(d.update({...quiet,result:{runId:'r4',outcome:'success'}},20).stinger,'victory');
  const b=createMusicDirector();
  b.update({...quiet,threats:1},0);b.update({...quiet,threats:1},25);
  assert.equal(b.update(quiet,40).stinger,'victory','a long battle that calms is a victory');
  const short=createMusicDirector();
  short.update({...quiet,threats:1},0);
  assert.equal(short.update(quiet,10).stinger,undefined,'a skirmish is not');
});

test('relief still plays the real arrival shot and line when the defense grid is lost, without a victory cue',()=>{
  const event=chapterThreeMissions.find(d=>d.nodes.secede).nodes.secede.events.find(e=>e.id==='relief-read');
  const queue=createMissionBeatQueue({now:()=>1000});
  queue.update([{...event.beat,id:'run:secede:beat:'+event.id,expiresAt:10000,focus:{x:1,y:2,z:3,entityIds:['fleet']}}]);
  const shot=queue.view();
  assert.ok(shot.live&&shot.line&&shot.cue==='triumph');
  for(const percent of [0,1]){
    const state={...snap(),...mission(undefined,{runId:'run',objectives:[{grid:{percent}}]})};
    const d=createMusicDirector();
    d.update(quiet,0);
    const decision=d.update(musicView(state,'p1',shot),1);
    assert.equal(decision.stinger,percent===0?undefined:'victory');
    assert.deepEqual(queue.view(),shot);
  }
});

test('a failed evacuation stays quiet across the challenge, scoped to the beat owner even when tracking another run',()=>{
  const event=chapterFourMissions.find(d=>d.nodes.challenge).nodes.challenge.events.find(e=>e.id==='shadows-seen');
  const lost={runId:'run-1',systemId:'epsilon',joined:true,status:'active',objectiveType:'wait',lossPending:true};
  const other={runId:'run-10',systemId:'sol',joined:true,status:'active'};
  const view=(active,run)=>musicView({...snap(),missionSystem:{active,activeRuns:[lost,other]}},'p1',
    {live:true,id:run.runId+':challenge:beat:'+event.id,cue:event.beat.cue});
  for(const active of [lost,other]){
    const d=createMusicDirector();
    d.update(quiet,0);
    assert.equal(d.update(view(active,lost),1).stinger,undefined);
    assert.equal(d.update(view(active,other),2).stinger,'victory','no cooldown spent on the lost evacuation');
  }
});

test('losing a long battle suppresses its automatic victory through the calm hold, then a fresh fight can win',()=>{
  const d=createMusicDirector();
  const view=(hostile,extra)=>musicView({...snap({targets:hostile?[raider('a')]:[]}),
    ...mission(undefined,{runId:'r',objectiveType:'defend',...extra})},'p1');
  d.update(view(true),0);d.update(view(true),25);
  d.update(view(false,{objectiveType:'choice',failureReason:'Convoy lost.'}),26);
  assert.equal(d.update(quiet,34).stinger,undefined);
  d.update(view(true,{failureReason:'Convoy lost.'}),35);
  d.update(view(true),60);
  assert.equal(d.update(view(false),70).stinger,'victory');
});

test('settlement takes priority and a previous loss does not mute an unrelated success',()=>{
  const d=createMusicDirector();
  const result=(runId,outcome)=>musicView(snap({me:{account:{missionResult:{runId,outcome}}}}),'p1',
    {live:true,id:'lost:finale:beat:rescue',cue:'triumph'});
  d.update({...quiet,result:{runId:'history',outcome:'success'}},0);
  assert.equal(d.update(result('lost','failure'),1).stinger,'failed');
  assert.equal(d.update(result('fresh','success'),21).stinger,'victory');
});

test('the test-only ?music=1 switch',async()=>{
  const {musicForced}=await import('./music/music-player.js');
  assert.equal(musicForced('?sound=1&music=1'),true);
  assert.equal(musicForced('?music=10'),false);
  assert.equal(musicForced(''),false);
});

test('a silent node stops the score at once, in a fight too, and the score returns after it',()=>{
  const director=createMusicDirector(),view=(extra={})=>musicView(snap(extra),'p1');
  assert.ok(director.update(view(),0).cue);
  const quiet=director.update({...view({missionMusic:'silent'}),threats:3},1);
  assert.equal(quiet.cue,null);assert.equal(quiet.changed,true);assert.equal(quiet.stinger,undefined);
  assert.equal(director.update(view({missionMusic:'silent'}),2).cue,null);
  assert.ok(director.update(view({missionMusic:'tension'}),3).cue);
});

test('a scene that asks for silence, a scored cue and a dead port all stop the ordinary score',()=>{
  const base=snap(),tagged=(tag,extra={})=>musicView({...base,...mission(tag,{runId:'r'}),...extra},'p1');
  const quiet=createMusicDirector().update(tagged('silent'),0);
  assert.equal(quiet.cue,null);assert.equal(quiet.stinger,undefined);
  const director=createMusicDirector(),cue={id:'r:dark',cue:'farewell',age:3,peak:40.6};
  const scored=director.update(tagged(cue),0);
  assert.equal(scored.cue,null);assert.deepEqual(scored.scored,cue);
  assert.equal(musicView({...snap({me:{docked:true}}),emptyPort:true},'p1').emptyPort,true);
  assert.equal(createMusicDirector().update(musicView({...snap({me:{docked:true}}),emptyPort:true},'p1'),0).cue,null);
});
