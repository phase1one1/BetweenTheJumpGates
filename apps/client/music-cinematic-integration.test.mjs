import test from 'node:test';
import assert from 'node:assert/strict';
import {createMissionBeatQueue} from './mission-beat-queue.mjs';
import {createMusicPlayer} from './music/music-player.js';
import {createScoreEngine} from './music/score-engine.js';
import {cues,rotations} from './music/cues/index.mjs';
import {compileCue} from './music/score.mjs';
import {chapterTwoMissions} from '../../content/missions/chapter2.mjs';

// Real player and sequencer, with a fake Web Audio graph and explicitly stepped clock.
function fakeContext(gains){
  const stub=()=>{
    const target=function(){};
    return new Proxy(target,{get(t,key){if(key in t)return t[key];if(key===Symbol.toPrimitive)return ()=>0;return (t[key]=stub());},set(t,key,v){t[key]=v;return true;},apply(){return undefined;}});
  };
  const make=()=>stub();
  function createGain(){
    const node=make();
    if(gains)for(const method of ['linearRampToValueAtTime','setTargetAtTime','setValueAtTime']){
      node.gain[method]=(value,at)=>gains.push({node,method,value,at});
    }
    return node;
  }
  return {state:'running',sampleRate:8000,currentTime:0,createGain,createOscillator:make,createBiquadFilter:make,
    createBufferSource:make,createConstantSource:make,createStereoPanner:make,createConvolver:make,createDynamicsCompressor:make,
    createBuffer:(channels,length)=>({getChannelData:()=>new Float32Array(length)})};
}

test('the live quiet bed survives a system rebuild while battle still enters on the next available bar',t=>{
  const context=fakeContext(),engine=createScoreEngine(context,{output:{},cues,rotations});
  t.after(()=>engine.dispose());
  const tick=time=>{context.currentTime=time;engine.pump();};
  engine.play('quiet.earth');
  for(let i=1;i<=11;i++)tick(i*.2);
  // Rebuilding the scene can block JS while the native audio clock keeps going.
  context.currentTime=5.74;
  engine.play('battle',{align:'bar',intensity:2});
  for(let i=0;i<16;i++)tick(5.74+i*.2);
  assert.equal(engine.stats.late,0,JSON.stringify(engine.stats.lastLate));
  assert.equal(engine.cue,'battle');
  const score=compileCue(cues['quiet.earth']),bar=score.meter*score.secondsPerBeat;
  assert.ok(engine.stats.changeTimes[0]<5.74+bar);
});

test('the quiet reserve cancels future attacks without delaying a combat request or hiding a longer stall',t=>{
  const context=fakeContext(),oscillators=[],make=context.createOscillator;
  context.createOscillator=()=>{
    const node=make(),timing={};
    node.start=at=>timing.start=at;node.stop=at=>timing.end=at;
    oscillators.push(timing);return node;
  };
  const engine=createScoreEngine(context,{output:{},cues,rotations});
  t.after(()=>engine.dispose());
  const tick=time=>{context.currentTime=time;engine.pump();};
  engine.play('quiet.earth');tick(0);tick(.5);
  const score=compileCue(cues['quiet.earth']),bar=score.meter*score.secondsPerBeat;
  const reserve=oscillators.filter(o=>o.start>bar);
  assert.ok(reserve.length,'the native audio graph covers the approaching bar');
  engine.play('battle',{align:'bar'});
  for(let i=3;i<=14;i++)tick(i*.2);
  assert.equal(engine.cue,'battle');
  assert.ok(engine.stats.changeTimes[0]<bar+.2,'the first bar was still available');
  assert.ok(reserve.every(o=>o.end<o.start),'the quiet notes past the handoff were cancelled');
  tick(10);
  assert.ok(engine.stats.late>0);
  assert.equal(engine.stats.lastLate.cue,'battle');
});

test('station calls sit across the changing bed, yield to a critical arrival and release their voices',t=>{
  const context=fakeContext(),engine=createScoreEngine(context,{output:{},cues,timers:false});
  t.after(()=>engine.dispose());
  const until=to=>{while(context.currentTime<to){context.currentTime+=.1;engine.pump();}};
  engine.play('station');until(7.6);
  engine.play('quiet.earth');
  assert.ok(engine.stinger('stinger.launch'));
  until(17);
  assert.equal(engine.stats.cue,'quiet.earth');
  assert.equal(engine.stats.instances,1,'no one-shot left in the scheduler');
  engine.play('station');engine.stinger('stinger.berth');until(17.5);
  engine.play('critical',{align:'arrival'});until(18.5);
  assert.equal(engine.stats.instances,1);
  assert.equal(engine.stats.cue,'critical');
  assert.equal(engine.stinger('stinger.launch'),false);
  assert.equal(engine.stats.stingers,2);
  assert.equal(engine.stats.late,0);
  assert.equal(engine.stats.stolen,0);
});

test('player and sequencer keep critical through the arrival and bounded handoff, then allow quiet',()=>{
  const context=fakeContext(),clock={t:0},q=createMissionBeatQueue({now:()=>clock.t*1000,storage:null});
  let engine;
  const player=createMusicPlayer(context,{}, {now:()=>clock.t,kitFiles:null,engineFactory:(ctx,opts)=>(engine=createScoreEngine(ctx,{...opts,timers:false,clock:()=>clock.t}))});
  const row={id:'arrival',focus:{entityIds:['warship'],x:1,y:2,z:3},seconds:17,cue:'critical',camera:'frame',arrival:true,expiresAt:30000};
  const base={systemId:'epsilon',pilots:[{id:'p',x:0,y:0,z:0}],traffic:[],targets:[],shots:[]};
  const tick=(t,rows=[])=>{clock.t=t;context.currentTime=t;q.update(rows);player.update({...base,missionBeats:rows},'p',q.view());engine.pump(t);return player.diagnostics();};
  q.setIdentity({worldId:'test',pilotId:'p'});
  tick(0);tick(.2,[row]);
  let heardCritical=false;
  for(let t=.4;t<25.2;t+=.2){
    const diag=tick(t,Math.round(t*10)%4===0?[]:[row]);
    if(diag.engine.cue==='critical')heardCritical=true;
    if(heardCritical){assert.equal(diag.cue,'critical');assert.notEqual(diag.engine.pending,'quiet.earth','quiet never queues during the shot or its handoff');}
  }
  assert.ok(heardCritical,'the sequencer actually switched to the critical cue');
  const after=tick(25.5,[]);
  assert.equal(after.cue,'quiet.earth','an empty handoff expires');
  assert.ok(after.engine.pending==='quiet.earth'||after.engine.cue==='quiet.veil','the sequencer is allowed to resume quiet');
  for(let t=25.7;t<36;t+=.2)tick(t);
  const resumed=player.diagnostics().engine;
  assert.equal(resumed.cue,'quiet.veil','the player rotates the music under the same Earth decision');
  assert.equal(resumed.startBar,0,'the first visit to the new piece includes its opening');
  assert.equal(resumed.late,0);
  player.dispose();
});

function sequencer(t,playlists){
  const context=fakeContext(),engine=createScoreEngine(context,{output:{},cues,timers:false,rotations:playlists});
  t.after(()=>engine.dispose());
  const step=()=>{context.currentTime+=.2;engine.pump();};
  function enter(id,options,expected=id){
    assert.ok(engine.play(id,options));
    const deadline=context.currentTime+20;
    while(engine.cue!==expected && context.currentTime<deadline)step();
    assert.equal(engine.cue,expected);
    // Step through the one-second scheduling window until the first bar is audible.
    for(let i=0;i<6;i++)step();
    return engine.stats.startBar;
  }
  return {engine,enter,step};
}

test('live rotation advances only on committed changes and resumes the right quiet phrase',t=>{
  const {engine,enter,step}=sequencer(t,rotations);
  const quiet=['quiet.earth','quiet.veil','quiet.earth','quiet.horizon','quiet.earth','quiet.veil'];
  const battle=['battle','battle.fleet','battle.attack'];
  const heard=new Map();
  for(const [i,piece] of quiet.entries()){
    const visits=heard.get(piece)??0;
    assert.equal(enter('quiet.earth',{},piece),visits*cues[piece].phraseBars,piece+' keeps its own place');
    heard.set(piece,visits+1);
    engine.play('battle',{align:'bar'});step();
    assert.equal(engine.pendingCue,'battle');
    engine.play('quiet.earth');step();
    assert.equal(engine.pendingCue,undefined);
    assert.equal(engine.cue,piece);
    const fight=battle[i%battle.length];
    assert.equal(enter('battle',{align:'bar'},fight),i<battle.length?0:cues[fight].resumeBars[0]);
    engine.play('battle',{intensity:3});step();
    assert.equal(engine.cue,fight);
    assert.equal(engine.intensity,3);
    assert.equal(engine.stats.changes,2*(i+1));
  }
  engine.stop();
  assert.equal(enter('quiet.earth'),0);
  assert.equal(enter('battle',{align:'bar'}),0);
  assert.equal(engine.stats.late,0);
});

test('a culture change leads with the destination theme, even if a shared voyage would be next',t=>{
  const {enter}=sequencer(t,rotations);
  enter('quiet.minbari');
  enter('quiet.centauri');
  assert.equal(enter('quiet.minbari'),cues['quiet.minbari'].phraseBars);
  enter('hyperspace');
  assert.equal(enter('quiet.minbari',{},'quiet.veil'),0);
  enter('quiet.centauri');
});

const duration=id=>{const score=compileCue(cues[id]);return score.loopBeats*score.secondsPerBeat;};
const firstEnd=.05+duration('quiet.earth'),secondEnd=firstEnd+duration('quiet.veil');
const mission={missionSystem:{active:{runId:'a',joined:true,status:'active',music:'calm'}}};
function cruise(t,initial={}){
  const context=fakeContext(),pilot={id:'p',x:0,y:0,z:0};
  let engine;
  const player=createMusicPlayer(context,{}, {now:()=>context.currentTime,kitFiles:null,
    engineFactory:(ctx,opts)=>(engine=createScoreEngine(ctx,{...opts,timers:false,release:true}))});
  t.after(()=>player.dispose());
  const update=(state={},presentation)=>player.update({systemId:'epsilon',pilots:[pilot],...state},'p',presentation);
  update(initial);engine.pump();
  const until=time=>{
    while(context.currentTime<time){
      context.currentTime=Math.min(time,context.currentTime+.8);
      engine.pump();
    }
    return engine.cue;
  };
  return {engine,until,update};
}

test('two full free-flight pieces leave a short quiet interval before the next rotation',t=>{
  const {engine,until}=cruise(t);
  assert.equal(engine.cue,'quiet.earth');
  assert.equal(until(firstEnd+.2),'quiet.veil');
  assert.equal(until(secondEnd+3),undefined);
  assert.equal(engine.stats.instances,0);
  assert.equal(engine.stats.queued,0);
  assert.equal(until(secondEnd+9),undefined);
  assert.equal(until(secondEnd+12),'quiet.earth');
  assert.equal(until(secondEnd+12+duration('quiet.earth')),'quiet.horizon');
  assert.equal(engine.stats.late,0);
});

test('a calm mission and an interrupted stretch of quiet flight rotate without a pause',t=>{
  const active=cruise(t,mission);
  assert.equal(active.until(secondEnd+.2),'quiet.earth');
  const interrupted=cruise(t);
  interrupted.until(firstEnd+2);
  interrupted.update(mission);interrupted.update();
  assert.equal(interrupted.until(secondEnd+.2),'quiet.earth');
});

test('a resumed phrase does not count as a full exploration piece',t=>{
  const {engine,enter,step}=sequencer(t,rotations);
  const cue=cues['quiet.earth'];
  engine.setExploration(true);
  enter(cue.id,{startBar:cue.loopBars-cue.phraseBars});
  const remaining=duration(cue.id)*cue.phraseBars/cue.loopBars+duration('quiet.veil');
  for(let elapsed=0;elapsed<remaining;elapsed+=.2)step();
  assert.equal(engine.cue,cue.id);
});

test('activity immediately interrupts the quiet interval, including changes with the same director cue',t=>{
  for(const [expected,state,shot] of [
    ['battle',{targets:[{id:'r',aggressor:'p',armed:true,hull:50}]}],
    ['tension',{missionSystem:{active:{...mission.missionSystem.active,music:'tension'}}}],
    ['station',{pilots:[{id:'p',docked:true}]}],
    ['hyperspace',{pilots:[{id:'p',jump:{phase:'hyperspace'}}]}],
    ['critical',{},{id:'gate',live:true,cue:'critical',camera:'frame',arrival:true}],
    ['quiet.earth',{pilots:[{id:'p',jump:{phase:'charging'}}]}],
    ['quiet.earth',mission],
  ]){
    const {engine,until,update}=cruise(t);
    assert.equal(until(secondEnd+4),undefined);
    update(state,shot);
    assert.equal(engine.cue,expected);
    update(state,shot);
    assert.equal(engine.stats.changes,3,'continued activity does not restart the music');
  }
});

test('long flights change piece exactly at the seam and keep battle intensity',t=>{
  const {engine,enter,step}=sequencer(t,rotations);
  enter('station');
  for(const [id,expected] of [['quiet.drazi','quiet.veil'],['battle','battle.fleet']]){
    const cue=cues[id],startBar=cue.loopBars-cue.phraseBars;
    const intensity=id==='battle'?3:1;
    enter(id,{startBar,intensity});
    for(let n=0;n<100&&engine.cue===id;n++)step();
    assert.equal(engine.cue,expected);
    assert.equal(engine.intensity,intensity);
    const times=engine.stats.changeTimes;
    const elapsed=times.at(-1)-times.at(-2);
    assert.ok(Math.abs(elapsed-cue.phraseBars*cue.meter*60/cue.tempo)<1e-6);
    assert.equal(engine.stats.late,0);
  }
});

test('interrupted tension advances its harp calls while critical scenes retain their openings',t=>{
  const {engine,enter,step}=sequencer(t,rotations);
  const [first,second]=cues.tension.resumeBars;
  assert.equal(enter('tension'),0);
  engine.play('critical',{align:'bar'});step();
  engine.play('tension',{intensity:2});step();
  assert.equal(engine.pendingCue,undefined);
  assert.equal(enter('critical',{align:'bar'}),0);
  assert.equal(enter('tension',{align:'bar'}),first);
  assert.equal(enter('critical',{align:'bar'}),0);
  assert.equal(enter('tension',{align:'bar'}),second);
  enter('station',{align:'bar'});
  assert.equal(enter('tension',{startBar:0}),0);
  enter('critical',{align:'bar'});
  engine.stop();
  assert.equal(enter('tension'),0);
  assert.equal(engine.stats.late,0);
});

test('live bookmarks wrap at the loop and skip Fleet’s suspended passage',t=>{
  const {enter}=sequencer(t,rotations);
  enter('battle',{startBar:cues.battle.resumeBars.at(-1)});
  enter('tension',{align:'bar'});
  enter('battle',{startBar:12},'battle.fleet');
  enter('tension',{align:'bar'});
  enter('battle',{},'battle.attack');
  enter('tension',{align:'bar'});
  assert.equal(enter('battle'),0);
  enter('tension',{align:'bar'});
  assert.equal(enter('battle',{},'battle.fleet'),20);
});

test('standalone previews resume quiet colours independently and keep battle and stinger entrances',t=>{
  const {engine,enter,step}=sequencer(t),earth=cues['quiet.earth'],drazi=cues['quiet.drazi'];
  assert.equal(enter(earth.id),0);
  engine.play('station');step();
  assert.equal(engine.pendingCue,'station');
  engine.play(earth.id);step();
  assert.equal(engine.pendingCue,undefined);
  assert.equal(engine.stats.changes,1,'a cancelled switch did not restart the intro');
  assert.equal(enter('battle',{align:'bar'}),0);
  assert.ok(engine.stinger('stinger.victory'));
  assert.equal(enter(drazi.id),0);
  assert.equal(enter(earth.id),earth.phraseBars);
  assert.equal(enter(drazi.id),drazi.phraseBars,'a change on the phrase line keeps that exact line in odd metre');
  assert.equal(enter('battle',{align:'bar'}),0);
  assert.equal(enter(earth.id),2*earth.phraseBars,'later interruptions advance from the resumed position');
  assert.equal(engine.stats.stingers,1);
  assert.equal(engine.stats.late,0);
});

test('quiet bookmarks wrap, respect explicit preview positions and expire on leaving the room',t=>{
  const {engine,enter}=sequencer(t),cue=cues['quiet.minbari'];
  const last=cue.loopBars-cue.phraseBars;
  assert.equal(enter(cue.id,{startBar:last}),last);
  enter('critical',{align:'bar'});
  assert.equal(enter(cue.id),0,'the next phrase wraps to the downbeat');
  enter('station');
  assert.equal(enter(cue.id,{startBar:0}),0,'an explicit seek wins');
  enter('hyperspace');
  engine.stop();
  assert.equal(enter(cue.id),0,'a new session has its own intro');
});

test('player keeps skipped gate encounter music and clears the sequencer on leaving the room',()=>{
  const context=fakeContext(),clock={t:0},q=createMissionBeatQueue({now:()=>clock.t*1000,storage:null});
  let engine;
  const player=createMusicPlayer(context,{}, {now:()=>clock.t,kitFiles:null,engineFactory:(ctx,opts)=>(engine=createScoreEngine(ctx,{...opts,timers:false,clock:()=>clock.t}))});
  const row={id:'gate',focus:{entityIds:['warship'],x:0,y:0,z:0},seconds:17,cue:'critical',camera:'frame',arrival:true,expiresAt:30000};
  const state={systemId:'epsilon',pilots:[{id:'p'}],traffic:[],targets:[],shots:[],missionBeats:[row]};
  const tick=t=>{clock.t=t;context.currentTime=t;player.update(state,'p',q.view());engine.pump(t);return player.diagnostics();};
  q.setIdentity({worldId:'test',pilotId:'p'});q.update([row]);
  tick(0);assert.equal(tick(1).engine.cue,'critical');
  q.skip();const skipped=tick(1.1);
  assert.equal(skipped.cue,'critical','the encounter remains active after its camera is skipped');
  player.update(null,null);assert.equal(player.diagnostics().engine.stopped,true);
  assert.equal(player.diagnostics().engine.pending,null,'room departure cancels pending transitions');
  player.dispose();
});

test('Sanctuary starts the brass downbeat with the gate, keeps the hail dip and survives an immediate skip',t=>{
  const gains=[],context=fakeContext(gains),now=()=>context.currentTime;
  const q=createMissionBeatQueue({now:()=>now()*1000,storage:null});let engine;
  const player=createMusicPlayer(context,{}, {now,kitFiles:null,engineFactory:(ctx,opts)=>(engine=createScoreEngine(ctx,{...opts,timers:false}))});
  t.after(()=>player.dispose());
  const battle=chapterTwoMissions.find(m=>m.nodes?.sanctuaryBattle).nodes.sanctuaryBattle;
  const {beat,hail}=battle.events.find(e=>e.id==='warship');
  const row={...beat,arrival:true,id:'gate',focus:{entityIds:['warship'],x:0,y:0,z:0},expiresAt:30000};
  const state={systemId:'epsilon',pilots:[{id:'p'}],traffic:[],targets:[],shots:[],missionBeats:[row]};
  const update=()=>player.update(state,'p',q.view());
  q.setIdentity({worldId:'test',pilotId:'p'});update();engine.pump();
  assert.equal(engine.cue,'quiet.earth','a raw snapshot does not preempt the presented shot');
  context.currentTime=.1;
  q.update([row]);update(); // No intervening timer tick.
  const {cue,pending,changes,changeTimes,startBar,late}=engine.stats;
  assert.equal(cue,'critical');assert.equal(pending,null);assert.equal(late,0);
  const at=changeTimes.at(-1),score=compileCue(cues.critical);
  assert.ok(at>now() && at-now()<.1,'the first attack is scheduled within 100 ms of the gate');
  assert.ok(score.events.some(e=>e.beat===startBar*score.meter && e.inst==='horn'),'the first beat carries the theme');
  const normal=10**(cues.critical.gainDb/20),boost=10**(cues.critical.arrival.boostDb/20);
  assert.ok(boost>1 && boost<1.6);
  const lifted=gains.filter(e=>e.method==='linearRampToValueAtTime' && e.at>=at && e.at<now()+.1 && Math.abs(e.value-normal*boost)<1e-6);
  assert.equal(lifted.length,2,'dry and reverb reach the raised trim together');
  assert.ok(hail);gains.length=0;player.duck();
  const [dip,restore]=gains;
  assert.ok(dip.value<1 && restore.node===dip.node && restore.value===1 && restore.at>dip.at);
  q.skip();context.currentTime=.2;update();engine.pump();
  assert.equal(engine.stats.changes,changes);assert.equal(engine.cue,'critical');
  assert.equal(engine.pendingCue,undefined);assert.equal(player.diagnostics().changes,2);
  for(context.currentTime=.4;now()<beat.seconds+.3;context.currentTime+=.2){update();engine.pump();}
  for(const {node} of lifted)assert.ok(gains.some(e=>e.node===node && e.value===normal),'the handoff restores normal level');
  assert.equal(engine.stats.changes,changes,'the handoff does not restart the cue');
});

test('a gate can take over a scheduled change without leaving another bed sounding',t=>{
  const gains=[],context=fakeContext(gains),engine=createScoreEngine(context,{output:{},cues,timers:false});
  t.after(()=>engine.dispose());
  engine.play('quiet.earth');engine.pump();
  engine.play('critical',{align:'bar'});engine.pump();
  assert.equal(engine.pendingCue,'critical','ordinary critical beats still wait for the next bar');
  while(engine.cue!=='critical' && context.currentTime<5){context.currentTime+=.2;engine.pump();}
  const scheduled=engine.stats.changeTimes.at(-1);
  assert.ok(scheduled>context.currentTime,'both sides of the switch are already scheduled');
  gains.length=0;
  engine.play('critical',{align:'arrival'});
  const actual=engine.stats.changeTimes.at(-1);
  assert.ok(actual<scheduled);
  const faded=gains.filter(e=>e.method==='setValueAtTime' && e.value===0 && e.at===actual);
  assert.equal(faded.length,6,'four old paths reach silence as the new dry/send pair starts its attack');
  for(let i=0;i<10;i++){context.currentTime+=.2;engine.pump();}
  assert.equal(engine.stats.instances,1);
  assert.equal(engine.stats.late,0);
  const changes=engine.stats.changes;
  engine.play('critical',{align:'bar'});engine.play('critical',{align:'arrival'});
  assert.equal(engine.stats.changes,changes,'an already audible critical score keeps playing');
});

test('a scored cue plays once on the clock of its node, for both soundtracks, for a late joiner, and when a recording fails',async t=>{
  const {recordedScores}=await import('./music/recorded-score.mjs');
  for(const [soundtrack,fails] of [['original',false],['cinematic',false],['cinematic',true]])for(const joined of [0,.13,31]){
    const context=fakeContext(),starts=[],make=context.createBufferSource;context.currentTime=100;
    context.createBufferSource=()=>{const node=make();node.start=(at,offset)=>{if(offset<0)throw RangeError('negative offset');starts.push({at,offset,buffer:node.buffer});};return node;};
    context.decodeAudioData=async bytes=>({duration:36.18,bytes});
    t.mock.method(globalThis,'fetch',async()=>{if(fails)throw Error('gone');return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};});
    const scored=[],player=createMusicPlayer(context,{}, {now:()=>context.currentTime,kitFiles:null,soundtrack,
      
      engineFactory:(ctx,opts)=>{const engine=createScoreEngine(ctx,{...opts,timers:false}),play=engine.scored;engine.scored=(id,at)=>{scored.push({id,at});return play(id,at);};return engine;}});

    const state=age=>({systemId:'sol',systemProfile:{culture:'earth'},pilots:[{id:'p1',x:0,y:0,z:0,shield:40,hull:120}],
      missionSystem:{active:{runId:'r',joined:true,status:'active',systemId:'sol',music:{id:'r:dark',cue:'farewell',age,peak:40.6}}}});
    for(let i=0;i<8;i++){player.update(state(joined+i*.25),'p1');await new Promise(resolve=>setImmediate(resolve));context.currentTime+=.25;}
    const due=100+40.6-joined,label=soundtrack+(fails?' failing':'')+' joined at '+joined;
    if(soundtrack==='original'||fails){
      assert.equal(scored.length,1,label);assert.equal(scored[0].id,'score.farewell');
      const cue=cues['score.farewell'];assert.ok(Math.abs(scored[0].at+cue.peakBeat*60/cue.tempo-due)<.25,label);
    }else{
      const parts=recordedScores.farewell.parts,last=starts.at(-1),part=parts.at(-1);
      assert.equal(scored.length,0,label);assert.equal(starts.length,joined>20?1:2,label+': a part already over is not started');
      assert.ok(Math.abs(last.at-last.offset+(recordedScores.farewell.peak-part.at)-due)<.25,label);
    }
    assert.ok(Math.abs(player.diagnostics().scene.drift)<.25,label);
    player.dispose();
  }
});
