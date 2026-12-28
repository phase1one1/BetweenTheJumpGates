import test from 'node:test';
import assert from 'node:assert/strict';
import {createMissionBeatQueue,cameraWeight,pointerFor,normalizeBeat,beatKeyAction,MAX_QUEUED,LOOK_AFTER_MS} from './mission-beat-queue.mjs';
import {createMusicDirector,liveBeatCue,musicView} from './music/music-director.mjs';
import {chapterTwoMissions} from '../../content/missions/chapter2.mjs';

const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
const beat=(id,over={})=>({id,focus:{entityIds:['a'],x:1,y:2,z:3},seconds:4,cue:null,line:null,expiresAt:100000,...over});
const make=(storage=memory())=>{const clock={t:1000};const q=createMissionBeatQueue({now:()=>clock.t,storage});q.setIdentity({worldId:'w',pilotId:'p'});return {q,clock,storage};};

const intro=id=>beat(id,{sequence:'run:ultimatum',line:{speaker:id,text:'Line of '+id}});
test('taking the view back ends the shot, not the words: queued and later replies go on without a camera, also after a reload',()=>{
  const {q,clock,storage}=make();
  q.update([intro('smith'),intro('sheridan')]);
  q.skip();
  assert.equal(q.live(),false);assert.equal(q.view().line.speaker,'smith','the sentence is finished');
  assert.ok(!q.view().camera&&!q.view().weight);
  clock.t+=4000;assert.equal(q.view().line.speaker,'sheridan');assert.equal(q.live(),false,'no second shot');
  clock.t+=4000;q.update([intro('ivanova')]);assert.equal(q.view().line.speaker,'ivanova','the order to fire is heard');
  clock.t+=4000;q.update([]);assert.equal(q.view().dialogue,undefined,'then the radio is free');
  const again=make(storage);again.clock.t=clock.t;
  again.q.update([intro('refusal')]);assert.equal(again.q.live(),false);assert.equal(again.q.view().line.speaker,'refusal');
  again.clock.t+=4000;again.q.update([beat('wave2',{sequence:'run:reinforcements'})]);
  assert.equal(again.q.live(),true,'the next exchange has its own shot');
});
test('a jump or a berth ends the exchange, words and all',()=>{
  for(const spoken of [false,true]){
    const {q}=make();q.update([intro('smith'),intro('sheridan')]);if(spoken)q.skip();
    assert.equal(q.speaking(),spoken);q.skip({forget:true});q.update([intro('ivanova')]);
    assert.equal(q.view().line??undefined,undefined);assert.equal(q.live(),false);
  }
});

test('a beat starts when it arrives and ends after its seconds', () => {
  const {q,clock}=make();
  assert.equal(q.update([beat('b1')]).started.id,'b1');
  assert.equal(q.live(),true);
  clock.t+=2000;assert.ok(q.view().weight>.99);
  clock.t+=2100;assert.equal(q.live(),false);assert.equal(q.view().live,false);
});
test('a missing reply releases the camera and radio, and a silent beat leaves the radio available',()=>{
  const {q,clock}=make();
  q.update([beat('intro',{continues:true,line:{speaker:'Control',text:'Check in.'}})]);
  clock.t+=4100;
  assert.equal(q.view().dialogue,true);
  assert.equal(q.view().line,null);
  clock.t+=1000;
  assert.equal(q.live(),false);
  assert.equal(q.view().live,false);
  q.update([beat('flyby')]);
  assert.equal(q.view().dialogue,false);
});
test('a camera cut to a different ship keeps its own fade',()=>{
  const {q,clock}=make(),line={speaker:'Pilot',text:'Check.'};
  q.update([beat('a',{line}),beat('b',{line,focus:{entityIds:['b'],x:0,y:0,z:0}})]);
  clock.t+=3900;
  assert.ok(q.view().weight<.1);
  clock.t+=100;
  assert.equal(q.view().shotId,'b');
  assert.equal(q.view().weight,0);
});
test('a heard id never replays, also after a reload of the same session', () => {
  const {q,clock,storage}=make();
  q.update([beat('b1')]);clock.t+=5000;
  assert.equal(q.update([beat('b1')]).started,undefined);
  const again=createMissionBeatQueue({now:()=>clock.t,storage});again.setIdentity({worldId:'w',pilotId:'p'});
  assert.equal(again.update([beat('b1')]).started,undefined);
});
test('a beat is cut at its server expiry and a stale one never shows', () => {
  const {q,clock}=make();
  assert.equal(q.update([beat('old',{expiresAt:900})]).started,undefined);
  q.update([beat('b',{seconds:10,expiresAt:3000})]);
  clock.t=3001;assert.equal(q.live(),false);
});
test('a beat waits while the pilot cannot see it, only while still live', () => {
  const {q,clock}=make();
  assert.equal(q.update([beat('b',{expiresAt:5000})],false).started,undefined);
  assert.equal(q.live(),false);
  clock.t=2000;assert.equal(q.update([],true).started.id,'b');
  const second=make();second.q.update([beat('c',{expiresAt:2000})],false);second.clock.t=2500;
  assert.equal(second.q.update([],true).started,undefined);
});
test('beats queue behind a live one, newest kept past the cap', () => {
  const {q,clock}=make();
  q.update([beat('a',{seconds:2}),beat('b'),beat('c'),beat('d'),beat('e')]);
  assert.equal(q.view().id,'a');// the first starts; the rest queue and only the newest MAX_QUEUED are kept
  const seen=['a'];for(let i=0;i<3;i++){clock.t+=(i?4100:2100);q.update([]);seen.push(q.view().id);}
  assert.deepEqual(seen.slice(0,4),['a','c','d','e']);assert.equal(MAX_QUEUED,3);
});
test('skip ends the beat at once but the look window stays', () => {
  const {q,clock}=make();
  q.update([beat('b')]);q.skip();
  const v=q.view();assert.equal(v.live,false);assert.equal(v.weight,0);assert.ok(v.look);
  clock.t+=LOOK_AFTER_MS+1;assert.equal(q.view().look,undefined);
});
test('the look window lasts after a natural end', () => {
  const {q,clock}=make();
  q.update([beat('b')]);clock.t+=4000+1000;
  assert.equal(q.view().live,false);assert.equal(q.view().look.id,'b');
  clock.t+=LOOK_AFTER_MS;assert.equal(q.view().look,undefined);
});
test('bad rows are ignored and fields are bounded', () => {
  const {q}=make();
  q.update([null,{id:''},beat('nofocus',{focus:null}),beat('nan',{focus:{x:NaN,y:0,z:0}}),beat('noexp',{expiresAt:NaN})]);
  assert.equal(q.live(),false);
  const n=normalizeBeat(beat('x',{seconds:900,line:{speaker:'Ivanova',text:'t'.repeat(1000)},cue:'weird'}),0);
  assert.equal(n.seconds,30);assert.equal(n.line.text.length,300);assert.equal(n.cue,null);
});
test('gate arrival camera is opt-in and survives the live queue view',()=>{
  const {q}=make();
  q.update([beat('gate',{camera:'frame',arrival:true})]);
  assert.equal(q.view().camera,'frame');
  assert.equal(normalizeBeat(beat('other',{camera:'unrecognised'}),0).camera,null);
  assert.equal(normalizeBeat(beat('old'),0).camera,null);
});
test('late focus ids update the live gate beat and the queued reply without restarting either',()=>{
  const {q,clock}=make();
  const arrival=beat('gate',{camera:'frame',arrival:true,seconds:3});
  const reply=beat('reply',{seconds:3});
  q.update([arrival,reply].map(row=>({...row,focus:{...row.focus,entityIds:[]}})));
  assert.deepEqual(q.view().focus.entityIds,[]);
  clock.t+=1000;
  assert.equal(q.update([arrival,reply]).started,undefined);
  assert.deepEqual(q.view().focus.entityIds,['a']);
  assert.equal(q.view().look.focus,q.view().focus);
  clock.t+=2000;
  assert.equal(q.view().id,'reply','the next beat starts even between network packets');
  assert.deepEqual(q.view().focus.entityIds,['a']);
});
test('camera weight honours camera motion and the look key', () => {
  const live={live:true,weight:.6,look:{}};
  assert.equal(cameraWeight({view:live,motionAllowed:false,lookHeld:true}),0);
  assert.equal(cameraWeight({view:live}),.6);
  assert.equal(cameraWeight({view:{live:false,weight:0,look:{}},lookHeld:true}),1);
  assert.equal(cameraWeight({view:{live:false,weight:0},lookHeld:true}),0);
});
test('the pointer clamps to the screen edge and keeps the side of a focus behind', () => {
  assert.equal(pointerFor({x:640,y:360},1280,720).onScreen,true);
  const right=pointerFor({x:5000,y:360},1280,720);
  assert.equal(right.onScreen,false);assert.ok(right.x<=1280-64+1);assert.ok(Math.abs(right.angle)<.01);
  const behind=pointerFor({x:900,y:360,behind:true},1280,720);
  assert.ok(behind.x>640,'the projection keeps the side: what is behind to the right is reached by turning right');
  assert.ok(pointerFor({x:640,y:360,behind:true},1280,720).y>360,'straight behind points down, like the other edge marks');
  assert.equal(pointerFor(null,1280,720).visible,false);
});
test('music: a critical beat holds the critical cue, a triumph beat is one victory stinger, a beat live at first sight is history', () => {
  const view=(beat,extra={})=>({present:true,docked:false,hyper:false,threats:0,missileLock:false,contacts:0,beat,...extra});
  const d=createMusicDirector({stingerGap:0});
  assert.equal(d.update(view({id:'old',cue:'triumph'}),0).stinger,undefined);
  const crit=d.update(view({id:'c',cue:'critical'}),1);assert.equal(crit.cue,'critical');
  const win=d.update(view({id:'t',cue:'triumph'}),30);assert.equal(win.stinger,'victory');
  assert.equal(d.update(view({id:'t',cue:'triumph'}),31).stinger,undefined);
  assert.equal(d.update(view({id:'c',cue:'critical'},{docked:true}),40).cue==='critical',false);
  assert.deepEqual(liveBeatCue({missionBeats:[{id:'a',cue:'critical',expiresAt:5},{id:'b',cue:null,expiresAt:50}]},10),undefined);
  assert.equal(musicView({pilots:[{id:'p'}],missionBeats:[{id:'a',cue:'critical',expiresAt:Date.now()+1e5}]},'p').beat.cue,'critical');
});

test('music follows the actual gate shot across missing snapshots, then bridges the handoff without a peaceful cue',()=>{
  const {q,clock}=make(),director=createMusicDirector({stingerGap:0});
  const row=beat('arrival',{seconds:4,camera:'frame',arrival:true,cue:'critical',expiresAt:20000});
  const snap={systemId:'epsilon',pilots:[{id:'p',x:0,y:0,z:0}],traffic:[],targets:[],shots:[],missionBeats:[row]};
  q.update([row]);
  const next=state=>director.update(musicView(state,'p',q.view()),clock.t/1000);
  assert.equal(next(snap).cue,'critical');
  assert.equal(cameraWeight({view:q.view(),motionAllowed:false}),0,'camera motion can be disabled independently of the score');
  clock.t+=1000;q.update([]);
  assert.equal(next({...snap,missionBeats:[]}).cue,'critical','a snapshot gap cannot interrupt the playing shot');
  clock.t+=3000;q.update([]);
  assert.equal(next({...snap,missionBeats:[]}).cue,'critical','hold through the immediate handoff');
  clock.t+=3000;assert.equal(next({...snap,missionBeats:[]}).cue,'critical');
  clock.t+=1000;
  const threatened={...snap,missionBeats:[],traffic:[{id:'f',kind:'raider',armed:true,hull:10,x:100,y:0,z:0}]};
  assert.equal(next(threatened).cue,'tension','a real combat cue takes over immediately');
  clock.t+=1000;assert.equal(next(threatened).cue,'tension','the finished shot does not reassert itself');
});

test('skipping the gate shot retains its encounter cue until its authored end; an unrelated beat gains no tail',()=>{
  const {q,clock}=make(),d=createMusicDirector();
  const row=beat('arrival',{seconds:4,camera:'frame',arrival:true,cue:'critical',expiresAt:20000});
  const snap={systemId:'epsilon',pilots:[{id:'p'}],missionBeats:[row]};
  q.update([row]);assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'critical');
  q.skip();clock.t+=50;q.update([row]);
  assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'critical');
  clock.t=5000;assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'critical');
  clock.t=13001;assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'quiet.earth');
  const next=make(),ordinary=beat('other',{seconds:4,cue:'critical',expiresAt:20000});
  const normal=createMusicDirector();next.q.update([ordinary]);normal.update(musicView(snap,'p',next.q.view()),1);
  next.clock.t+=4000;assert.equal(normal.update(musicView(snap,'p',next.q.view()),5).cue,'quiet.earth');
});

test('every shot with a camera of its own ends with a fresh C or Escape in valid flight; ordinary beats retain their shortcuts',()=>{
  const input={live:true,camera:'frame',arrival:true,validFlight:true,repeat:false};
  assert.equal(beatKeyAction({...input,code:'KeyW',flightKey:true}),null);
  for(const camera of ['impact','watch','frame'])for(const code of ['Escape','KeyC'])assert.equal(beatKeyAction({...input,camera,code}),'skip-consume',camera+' '+code);
  assert.equal(beatKeyAction({...input,code:'Escape',repeat:true}),null);
  assert.equal(beatKeyAction({...input,code:'Escape',validFlight:false}),null);
  assert.equal(beatKeyAction({...input,camera:null,code:'KeyW',flightKey:true}),'skip');
  assert.equal(beatKeyAction({...input,camera:null,code:'Escape',validFlight:false}),'skip');
});

test('the real Sanctuary arrival keeps its authored critical cue after camera skip',()=>{
  const encounter=chapterTwoMissions.find(mission=>mission.nodes?.sanctuaryBattle).nodes.sanctuaryBattle;
  const authored=encounter.events.find(event=>event.id==='warship').beat;
  const {q,clock}=make(),d=createMusicDirector();
  const row={...authored,arrival:true,id:'sanctuary-arrival',focus:{entityIds:['capital'],x:0,y:0,z:0},expiresAt:100000};
  const snap={systemId:'epsilon',pilots:[{id:'p'}]};
  assert.equal(authored.camera,'frame');assert.equal(authored.cue,'critical');
  q.update([row]);q.skip();
  assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'critical');
  clock.t+=authored.seconds*1000-1;
  assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'critical');
  clock.t+=8002;
  assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'quiet.earth');
});

test('invalid flight, reset and an unrelated cue clear a skipped gate score window',()=>{
  for(const action of ['invalid','reset','other']){
    const {q,clock}=make(),d=createMusicDirector();
    const row=beat('gate',{seconds:4,camera:'frame',arrival:true,cue:'critical'});
    const snap={systemId:'epsilon',pilots:[{id:'p'}]};
    q.update([row]);q.skip();
    assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'critical');
    if(action==='invalid')q.update([],false);
    if(action==='reset')q.reset();
    if(action==='other')q.update([beat('other',{cue:'triumph'})]);
    clock.t+=100;
    const decision=d.update(musicView(snap,'p',q.view()),clock.t/1000);
    assert.equal(decision.cue,'quiet.earth');
    if(action==='other')assert.equal(decision.stinger,'victory');
    clock.t+=5000;assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'quiet.earth');
  }
});

test('the handoff is bounded from the authored end even when the next update is late',()=>{
  const {q,clock}=make(),d=createMusicDirector();
  const row=beat('gate',{seconds:4,camera:'frame',arrival:true,cue:'critical'});
  const snap={systemId:'epsilon',pilots:[{id:'p'}]};
  q.update([row]);q.skip();d.update(musicView(snap,'p',q.view()),1);
  clock.t=12000;assert.equal(d.update(musicView(snap,'p',q.view()),12).cue,'critical');
  clock.t=13001;assert.equal(d.update(musicView(snap,'p',q.view()),13.001).cue,'quiet.earth');
});

test('reset cancels an already started handoff',()=>{
  const {q,clock}=make(),d=createMusicDirector();
  const snap={systemId:'epsilon',pilots:[{id:'p'}]};
  q.update([beat('gate',{seconds:4,camera:'frame',arrival:true,cue:'critical'})]);
  d.update(musicView(snap,'p',q.view()),1);
  clock.t=5000;assert.equal(d.update(musicView(snap,'p',q.view()),5).cue,'critical');
  q.reset();assert.equal(d.update(musicView(snap,'p',q.view()),5.1).cue,'quiet.earth');
});

test('a victory stinger cannot interrupt a critical cinematic when a prior fight calms',()=>{
  const d=createMusicDirector({stingerGap:0}),base={present:true,docked:false,hyper:false,threats:1};
  d.update(base,0);d.update(base,21);
  const during=d.update({...base,threats:0,beat:{id:'arrival',cue:'critical'}},30);
  assert.equal(during.cue,'critical');assert.equal(during.stinger,undefined);
});

test('a gate handoff expires and never follows a pilot into another system or seat',()=>{
  for(const change of ['system','pilot','docked','hyper','expired']){
    const {q,clock}=make(),d=createMusicDirector();
    const row=beat('gate',{seconds:4,camera:'frame',arrival:true,cue:'critical',expiresAt:20000});
    const snap={systemId:'epsilon',pilots:[{id:'p'},{id:'wing'}],missionBeats:[row]};
    q.update([row]);d.update(musicView(snap,'p',q.view()),1);
    clock.t+=4000;assert.equal(d.update(musicView(snap,'p',q.view()),5).cue,'critical');
    if(change==='system')assert.equal(d.update(musicView({...snap,systemId:'narn'},'p',q.view()),6).cue,'quiet.earth');
    if(change==='pilot')assert.equal(d.update(musicView(snap,'wing',q.view()),6).cue,'quiet.earth');
    if(change==='docked')assert.equal(d.update(musicView({...snap,pilots:[{id:'p',docked:true}]},'p',q.view()),6).cue,'station');
    if(change==='hyper')assert.equal(d.update(musicView({...snap,pilots:[{id:'p',jump:{phase:'hyperspace'}}]},'p',q.view()),6).cue,'hyperspace');
    if(change==='expired'){clock.t+=8001;assert.equal(d.update(musicView(snap,'p',q.view()),clock.t/1000).cue,'quiet.earth');}
  }
});

test('a held view lasts while the server sends it, leaves the flight keys alone and returns after a reload',()=>{
  const {q,clock,storage}=make(),held=()=>beat('hold',{hold:true,camera:'watch',seconds:5,expiresAt:clock.t+5000});
  for(let i=0;i<40;i++){q.update([held()]);clock.t+=1000;}
  assert.equal(q.live(),true,'forty seconds on it is still there');assert.equal(q.view().quiet,true);assert.ok(q.view().weight>.99);
  for(const code of ['KeyW','Space','KeyF','Digit1'])assert.equal(beatKeyAction({live:true,camera:'watch',code,validFlight:true}),null,code);
  assert.equal(beatKeyAction({live:true,camera:'watch',code:'Escape',validFlight:true}),'skip-consume');
  const again=createMissionBeatQueue({now:()=>clock.t,storage});again.setIdentity({worldId:'w',pilotId:'p'});again.update([held()]);assert.equal(again.live(),true);
  clock.t+=5200;q.update([]);assert.equal(q.live(),false,'it ends once the server stops');
  again.skip();again.update([held()]);assert.equal(again.live(),false,'Escape ends it for good');
});

test('a framed shot carries its picture, and Escape or C takes the view back, not a flight key, while its words go on',()=>{
  let time=1000;const queue=createMissionBeatQueue({now:()=>time,storage:null});
  const ids=Array.from({length:30},(_,i)=>'s'+i);
  queue.update([{id:'f',camera:'frame',frame:{from:'above',place:[1,2,3],radius:400,extra:1},focus:{entityIds:ids,x:0,y:0,z:0},label:['s0'],seconds:6,line:{speaker:'A',text:'Look.'},expiresAt:9000}]);
  time=3000;const view=queue.view();
  assert.deepEqual(view.frame,{from:'above',place:{x:1,y:2,z:3},radius:400});assert.equal(view.camera,'frame');assert.deepEqual(view.label,['s0']);
  assert.equal(view.focus.entityIds.length,24,'a whole fleet, but bounded');
  const press=(code,more)=>beatKeyAction({live:true,camera:'frame',code,flightKey:false,validFlight:true,...more});
  assert.equal(press('KeyW',{flightKey:true}),null);assert.equal(press('KeyC'),'skip-consume','and C does nothing else then: it would switch the view as well');assert.equal(press('Escape'),'skip-consume');assert.equal(press('KeyC',{validFlight:false}),null);assert.equal(press('KeyH'),null);
  queue.skip();
  assert.equal(queue.live(),false);assert.deepEqual(queue.view().line,{speaker:'A',text:'Look.'});assert.deepEqual(queue.view().label,['s0'],'the name stays as long as the words');
  for(const frame of [undefined,{from:7,place:['x'],radius:'big'}]){
    const row=normalizeBeat({id:'g',camera:'frame',frame,focus:{x:0,y:0,z:0},expiresAt:9000},time);assert.deepEqual(row.frame,{});
  }
});

test('shots that follow each other keep the bars and the camera: the view does not go back to the pilot between them',()=>{
  let time=1000;const queue=createMissionBeatQueue({now:()=>time,storage:null}),low=[];
  const row=(id,entity,more)=>({id,camera:'frame',frame:{from:'side'},focus:{entityIds:[entity],x:0,y:0,z:0},seconds:4,line:null,expiresAt:30000,...more});
  queue.update([row('one','a',{continues:true})]);
  for(let i=0;i<78;i++){time+=100;if(time>=4950)queue.update([row('two','b',{camera:'impact',frame:undefined})]);const view=queue.view();if(time>2000&&time<7900)low.push(view.weight);}
  assert.ok(Math.min(...low)===1,'never less than the whole picture: '+Math.min(...low));
  assert.ok(queue.view().weight<1,'the last one gives it back');
});
test('one press gives the view back for the whole of an exchange in one picture, and the words go on; a new picture may take it again',()=>{
  let time=1000;const queue=createMissionBeatQueue({now:()=>time,storage:null});
  const row=(id,more)=>({id,camera:'frame',frame:{from:'front',place:[0,0,0],radius:750},focus:{entityIds:['fleet'],x:0,y:0,z:0},seconds:4,line:{speaker:'Delenn',text:id},expiresAt:time+5500,...more});
  queue.update([row('one',{continues:true})]);time=2000;assert.equal(queue.live(),true);
  queue.skip();assert.equal(queue.live(),false);
  for(const id of ['two','three']){
    time+=3000+(id==='three'?1000:0);queue.update([row(id,{continues:true})]);
    assert.equal(queue.view().line?.text,id,'he hears it');assert.equal(queue.live(),false,'and keeps his view: '+id);
  }
  time+=9000;queue.update([]);
  queue.update([row('later')]);assert.equal(queue.live(),true,'a shot of its own, some time later');
  queue.skip();time+=4000;const side={frame:{from:'side',place:[9,9,9],radius:100}};
  queue.update([row('at-once',side)]);assert.equal(queue.live(),false,'another picture at once is the same scene');
  time+=9000;queue.update([]);queue.update([row('elsewhere',side)]);assert.equal(queue.live(),true,'another scene');
});
