import test from 'node:test';
import assert from 'node:assert/strict';
import {createMusicPlayer} from './music/music-player.js';
import {recordedPlaylist} from './music/recorded-score.mjs';
import {tracks} from './music/recorded/manifest.mjs';
import {chapterOneMissions} from '../../content/missions/chapter1.mjs';

const flush=()=>new Promise(resolve=>setImmediate(resolve));
const pilot={id:'p',x:0,y:0,z:0};
const frame=(patch={},music,timeLeft)=>({pilots:[{...pilot,...patch}],systemId:'epsilon',
  missionSystem:{active:music && {status:'active',music,timeLeft}}});
const response=id=>({ok:true,arrayBuffer:async()=>id});
function graph(t,{fetchTrack=response,decode,kitFiles=null,silent=false}={}){
  const requests=[],sources=[],gains=[],classic=[];
  t.mock.method(globalThis,'fetch',async(url,{signal})=>{
    const id=tracks.find(row=>url.endsWith('/'+row.id+'.ogg'))?.id;
    requests.push({id,signal});assert.ok(id);
    return fetchTrack(id);
  });
  const context={state:'running',currentTime:0,
    decodeAudioData:decode??(async id=>({duration:tracks.find(row=>row.id===id).seconds})),
    createGain(){
      const targets=[];
      const node={connect(to){this.to=to;},disconnect(){this.to=null;},targets,
        gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){},
          setTargetAtTime(value,at){targets.push({value,at});}}};
      gains.push(node);return node;
    },
    createBufferSource(){
      const node={connect(to){this.to=to;},disconnect(){this.to=null;},
        start(){this.at=context.currentTime;},stop(at){this.stopAt=at;}};
      sources.push(node);return node;
    }};
  const player=createMusicPlayer(context,{},{
    soundtrack:'cinematic',kitFiles,now:()=>context.currentTime,silent,
    engineFactory:()=>({
      setExploration(){},setKit(){},duck(){},stop(){classic.push('stop');},dispose(){classic.push('dispose');},
      play(id){classic.push(id);},stinger(id){classic.push(id);},
    }),
  });
  t.after(()=>player.dispose());
  return {context,requests,sources,gains,classic,player,update:state=>player.update(state,'p'),
    stats:()=>player.diagnostics().recorded};
}

test('recordings wait for running audio, use one bed download, rotate near the loop end and release every node',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {context,player,requests,sources,gains,update,stats}=graph(t,{kitFiles:()=>assert.fail('unneeded kit')});
  context.state='suspended';update(frame());
  assert.equal(requests.length,0);
  context.state='running';
  for(let i=0;i<100;i++)update(frame());
  await flush();
  const [first,second]=recordedPlaylist('quiet.earth');
  assert.deepEqual(requests.map(r=>r.id),[first.id]);
  assert.equal(stats().track,first.id);
  assert.equal(player.diagnostics().kit,null);
  context.currentTime=2*first.seconds-4;t.mock.timers.tick(context.currentTime*1000);
  await flush();
  assert.equal(stats().pending,second.id);
  assert.equal(sources.length,1);
  context.currentTime+=3.5;t.mock.timers.tick(3500);
  assert.equal(stats().track,second.id);
  assert.ok(sources[0].stopAt>sources[1].at,'overlapping beds');
  sources[0].onended();
  assert.equal(stats().voices,1);
  player.dispose();
  assert.ok([...gains,...sources].every(node=>!node.to));
});

test('a major launch and a local escort lead quiet flight once, then the deck resumes',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {update,stats,requests,context}=graph(t);
  const objective=chapterOneMissions.flatMap(m=>Object.values(m.nodes)).find(n=>n.objective?.group==='kettle').objective;
  const active={runId:'r',status:'active',joined:true,objectiveType:objective.type,systemId:objective.systemId};
  const escort={...frame(),missionSystem:{active}};
  update(frame({docked:true,portId:'station'}));await flush();
  assert.equal(stats().track,'02');
  update(frame());await flush();
  assert.equal(stats().track,'17');
  update({...escort,missionSystem:{active:{...active,joined:false}}});await flush();
  assert.equal(stats().track,'17');
  for(let i=0;i<20;i++)update(escort);
  await flush();
  assert.equal(stats().track,'18');
  assert.deepEqual(requests.map(r=>r.id),['02','17','18']);
  context.currentTime=28;t.mock.timers.tick(28000);await flush();
  assert.equal(stats().track,'02');
  update({...escort,missionSystem:{active:{...active,music:'battle'}}});await flush();
  assert.equal(stats().track,recordedPlaylist('battle')[0].id);
});

test('After the Fire accompanies a protected loss and yields to the mission result',async t=>{
  const {update,stats}=graph(t);
  for(const cue of ['station','quiet.earth','quiet.minbari','quiet.centauri','quiet.narn','quiet.drazi']){
    assert.ok(!recordedPlaylist(cue).some(track=>track.id==='16'));
  }
  update({...frame(),tick:100,traffic:[{id:'ward',missionRole:'protect'}]});await flush();
  update({...frame(),tick:105,impacts:[{x:0,y:0,z:0,detonated:true,detonateTick:105,targetId:'ward'}]});await flush();
  assert.equal(stats().stinger,'16');
  update(frame({account:{missionResult:{runId:'r',outcome:'failure'}}}));await flush();
  assert.equal(stats().stinger,'20');
});

test('an ancient contact is consumed only after the gate and result cooldown allow it',async t=>{
  const {context,update,requests,stats}=graph(t);
  const encounter={...frame(),targets:[{...pilot,id:'a',hullId:'shadow-vessel'}]};
  update({...encounter,missionBeats:[{cue:'critical',camera:'frame',arrival:true,id:'a',expiresAt:Infinity}]});
  await flush();
  assert.equal(stats().stinger,null);
  encounter.pilots=[{...pilot,account:{missionResult:{runId:'r',outcome:'success'}}}];
  update(encounter);await flush();
  assert.equal(stats().stinger,'05');
  context.currentTime=5;update(encounter);await flush();
  assert.equal(stats().stinger,'05');
  context.currentTime=11;update(encounter);await flush();
  assert.equal(stats().stinger,'14');
  context.currentTime=25;update(encounter);await flush();
  assert.equal(requests.filter(r=>r.id==='14').length,1);
});

test('rising battle intensity leaves the same recording running',async t=>{
  const {player,requests,sources,update}=graph(t);
  const targets=Array.from({length:4},(_,i)=>({id:'r'+i,aggressor:'p',armed:true,hull:50}));
  update({...frame(),targets:targets.slice(0,1)});await flush();
  assert.equal(player.diagnostics().intensity,1);
  update({...frame(),targets});await flush();
  assert.equal(player.diagnostics().intensity,3);
  assert.equal(sources.length,1);assert.equal(requests.length,1);
});

test('a superseded decode cannot replace battle, and countdown ends on a continuous loop',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const late=Promise.withResolvers();
  const {requests,sources,context,update,stats}=graph(t,{decode:id=>id==='02'?late.promise:{duration:10}});
  update(frame());await flush();
  update(frame({},'battle'));await flush();
  assert.ok(requests[0].signal.aborted);
  late.resolve({duration:12});await flush();
  assert.equal(sources.length,1);
  assert.equal(stats().track,recordedPlaylist('battle')[0].id);
  update(frame({},'critical',60));await flush();
  update(frame({},'critical',23));await flush();
  const final=stats().track;
  assert.equal(final,recordedPlaylist('critical.countdown',3)[0].id);
  context.currentTime=200;t.mock.timers.tick(200000);
  assert.equal(stats().track,final);
  assert.equal(sources.length,3);
  assert.equal(sources.at(-1).loop,true);
});

test('recorded chapter results dip the bed independently of hails and yield to action',async t=>{
  const {sources,player,gains,update,stats}=graph(t);
  const seat={account:{missionResult:{runId:'run',outcome:'success',chapterEnd:1}}};
  update(frame());await flush();
  update(frame(seat));await flush();
  assert.equal(stats().stinger,recordedPlaylist('stinger.chapter')[0].id);
  assert.equal(sources[1].loop,false);
  player.duck();
  assert.ok(gains.some(n=>n.targets.some(row=>row.value===.5)));
  assert.ok(gains.some(n=>n.targets.some(row=>row.value===.25)));
  update(frame(seat,'battle'));await flush();
  assert.ok(sources[1].stopAt<1);
  assert.equal(stats().stinger,null);
  update({pilots:[]});
  assert.equal(stats().track,null);
});

test('delayed one-shots expire, and a soundtrack switch never repeats a settlement or accepts stale work',async t=>{
  const late=Promise.withResolvers();
  const {sources,player,classic,context,update,stats}=graph(t,{fetchTrack:id=>id==='20'?late.promise:response(id)});
  const seat={account:{missionResult:{runId:'run',outcome:'failure'}}};
  update(frame());await flush();
  update(frame(seat));context.currentTime=3;
  late.resolve(response('20'));await flush();
  assert.equal(sources.length,1);
  player.setSoundtrack('original');
  assert.equal(stats(),null);
  assert.deepEqual(classic,['quiet.earth']);
  assert.ok(!sources[0].to);
  player.setSoundtrack('cinematic');await flush();
  assert.equal(stats().stinger,null);
  assert.deepEqual(classic,['quiet.earth','dispose']);
});

test('a settlement coinciding with new combat yields to that fight within five seconds',async t=>{
  const {sources,update,stats}=graph(t);
  update(frame());await flush();
  update(frame({account:{missionResult:{runId:'new',outcome:'success',chapterEnd:5}}},'battle'));
  await flush();
  assert.equal(stats().track,recordedPlaylist('battle')[0].id);
  assert.equal(stats().stinger,recordedPlaylist('stinger.coda')[0].id);
  assert.ok(sources.find(node=>!node.loop).stopAt<=5);
});

test('switching before the orchestra loads prevents its sample requests and leaves no kit',async t=>{
  const late=Promise.withResolvers();
  const {player,update,requests}=graph(t,{kitFiles:()=>late.promise});
  player.setSoundtrack('original');update(frame());await flush();
  assert.ok(player.diagnostics().kit);
  player.setSoundtrack('cinematic');
  late.resolve({samples:[{inst:'harp',url:'harp.wav'}]});await flush();
  assert.equal(player.diagnostics().kit,null);
  assert.deepEqual(requests.map(r=>r.id),['02']);
});

test('recording failure uses the original score until the next mood',async t=>{
  const {requests,player,classic,update,stats}=graph(t,{fetchTrack:id=>id==='02'?{ok:false,status:404}:response(id)});
  update(frame());await flush();
  assert.deepEqual(classic,['quiet.earth']);
  assert.match(player.diagnostics().fallback,/404/);
  update(frame({},'battle'));await flush();
  assert.equal(player.diagnostics().fallback,null);
  assert.ok(stats().track);
  assert.equal(classic.at(-1),'stop');
  assert.equal(requests.length,2);
});

test('a silent stage never fetches or creates either engine',async t=>{
  const {requests,player,classic,update}=graph(t,{silent:true});
  update(frame());player.setSoundtrack('original');update(frame());await flush();
  assert.equal(player.diagnostics().engine,null);
  assert.equal(requests.length,0);assert.equal(classic.length,0);
});
