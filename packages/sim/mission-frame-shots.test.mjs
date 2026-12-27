// The framed story shot (`beat.camera:'frame'`), the wait for a pilot in flight (`stage` without a distance), the name label and the quake
// (`node.shake`), through the real engine: real hulls in the real Sol, and the real content for the checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {validateMissionDefinitions} from './mission-graph.mjs';
import {missionBeatsFor} from './mission-beats.mjs';
import {missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {definition,rig,spawn,at,AT} from './fleet-battle-fixture.mjs';

const clone=value=>JSON.parse(JSON.stringify(value));
const elapsed=(id,after,effects,extra={})=>({id,after,trigger:{kind:'elapsed'},effects,...extra});
const node=(events,extra={})=>({title:'Scene',text:'Watch.',enter:[
  spawn('column',at(0,0,2000),[{hullId:'white-star',name:'White Star',count:7}],{hostile:false}),
  spawn('flagship',at(900,0,0),[{hullId:'white-star',name:'Ivanova White Star',invulnerable:true}],{hostile:false}),
  spawn('gunship',at(900,0,3000),[{hullId:'omega-hybrid',name:'Earthforce destroyer'}],{hostile:true,attackGroup:'flagship',hold:true})],
  events,objective:{type:'wait',seconds:300},onSuccess:'success',onFailure:'failure',...extra});
const start=(events,extra)=>rig(3,definition(node(events,extra)));
const run=(r,seconds,each)=>{for(let i=0;i<seconds*30;i++){r.driver.step([[r.p,{}]]);each?.();}};
const beatNow=r=>missionBeatsFor(r.region,r.p)[0];

test('a framed shot sends every ship of its groups, the place and the names',()=>{
  const r=start([elapsed('turn',1,[],{beat:{camera:'frame',focus:'column',with:['flagship'],position:at(0,0,4000),radius:300,from:'above',label:true,seconds:12,line:null}})]);
  run(r,2);
  const beat=beatNow(r),column=findMissionEntities(r.region,r.run,'column').map(s=>s.id),flag=findMissionEntities(r.region,r.run,'flagship')[0].id;
  assert.equal(beat.camera,'frame');assert.deepEqual(beat.focus.entityIds,column);
  assert.deepEqual(beat.frame,{from:'above',place:at(0,0,4000),radius:300,company:[flag]});
  assert.deepEqual(beat.label,column.slice(0,4));
  JSON.stringify(r.run.beatEvents,(key,value)=>{assert.ok(typeof value!=='number'||Number.isFinite(value));return value;});
});
test('a place needs no ship: the pilots in its system see it',()=>{
  const r=start([elapsed('lamp',1,[],{beat:{camera:'frame',systemId:'sol',position:at(500,0,0),radius:80,seconds:5,line:null}})]);
  run(r,2);
  const beat=beatNow(r);assert.deepEqual([beat.focus.x,beat.focus.y,beat.focus.z],at(500,0,0));assert.deepEqual(beat.focus.entityIds,[]);
  assert.deepEqual(beat.frame.place,at(500,0,0));
});
test('ships that open their own jump point are watched until after they have gone',()=>{
  const r=start([elapsed('look',1,[],{beat:{camera:'frame',focus:'flagship',seconds:9,line:null}}),elapsed('go',2,[{type:'jumpOut',group:'flagship'}])]);
  let before=0,vortex=false,after=0;
  run(r,9,()=>{
    const beat=beatNow(r),ship=findMissionEntities(r.region,r.run,'flagship')[0];
    if(!beat)return;
    vortex||=ship?.missionVortex?.kind==='depart'&&beat.focus.entityIds.length===1;
    if(!ship||ship.missionDeparted)after++;else if(!ship.missionVortex)before++;
  });
  assert.ok(before>20,'there before they go');assert.ok(vortex);assert.ok(after>60,'and for a while after');
});
test('one ship close up when any kind of hit lands on it',()=>{
  for(const hit of [{type:'cripple',group:'flagship',by:'gunship',underway:true},{type:'cripple',group:'flagship',by:'gunship'}]){
    const r=start([elapsed('hit',1,[hit],{beat:{camera:'frame',focus:'flagship',from:'side',seconds:6,line:null}})]);
    run(r,1.5);
    assert.equal(beatNow(r).focus.entityIds.length,1);assert.equal(r.run.crippleBeams?.length,1,'the beam is in the scene');
  }
});
test('an event waits until a pilot is in flight in that system, and plays anyway when the patience runs out',()=>{
  const event=patience=>elapsed('ram',1,[{type:'jumpOut',group:'flagship'}],{stage:{group:'flagship',patience}}),fired=r=>r.run.receipts.some(id=>id.endsWith(':event:ram'));
  const far=start([event(60)]);Object.assign(far.p,{x:AT[0]+40000});run(far,2);assert.ok(fired(far),'any distance will do');
  const waiting=start([event(60)]);Object.assign(waiting.p,{docked:true,portId:'station'});run(waiting,10);assert.ok(!fired(waiting));
  Object.assign(waiting.p,{docked:false,portId:undefined});run(waiting,1);assert.ok(fired(waiting));
  const idle=start([event(5)]);Object.assign(idle.p,{docked:true,portId:'station'});run(idle,8);assert.ok(fired(idle),'nothing hangs');
});
test('a quake is sent until it is over in flight, and from its own beginning in a scene',()=>{
  const r=start([],{shake:{after:3,seconds:1.5,strength:.6,systemId:'sol'}}),shake=()=>missionSystemView(r.region,r.p,[r.def]).active.shake;
  run(r,1);assert.ok(shake().in>1.5&&shake().in<2.1);assert.equal(shake().strength,.6);assert.equal(shake().systemId,'sol');
  run(r,4);assert.equal(shake(),undefined);
});
test('malformed shots, waits and quakes are refused',()=>{
  const place={camera:'frame',systemId:'epsilon',position:[0,0,0],radius:100,seconds:5};
  const scene=(node,d)=>Object.values(d.nodes).find(entry=>entry.objective.type==='choice');
  const check=change=>{
    const copy=clone(missionDefinitions),d=copy.find(item=>item.id==='ch2-twilight'),node=d.nodes.sanctuaryBattle,event=node.events.find(e=>e.id==='warship');
    const frame={camera:'frame',focus:'centauri-warship',seconds:20};event.beat=frame;change(event,node,d);validateMissionDefinitions(copy);
  };
  check(()=>{});check(e=>{e.beat={...place};});check(e=>{Object.assign(e.beat,{with:['narn-cruiser'],from:[1,0,0],withPilot:true,label:true,position:[1,2,3],radius:50});});
  check(e=>{e.stage={group:'centauri-warship',patience:600};});check((e,n)=>{n.shake={after:0,seconds:2,strength:.5,systemId:'epsilon'};});check((e,n,d)=>{scene(n,d).shake={after:0,seconds:2,strength:.5};});
  for(const [name,change] of [
    ['too long',e=>{e.beat.seconds=21;}],['unknown group',e=>{e.beat.with=['nobody'];}],['the focus twice',e=>{e.beat.with=['centauri-warship'];}],['empty with',e=>{e.beat.with=[];}],
    ['unknown side',e=>{e.beat.from='below';}],['no direction',e=>{e.beat.from=[0,0,0];}],['bad pilot flag',e=>{e.beat.withPilot=false;}],
    ['place without radius',e=>{e.beat.position=[0,0,0];}],['radius without place',e=>{e.beat.radius=100;}],['radius too large',e=>{e.beat={...place,radius:9000};}],
    ['nothing to frame',e=>{delete e.beat.focus;}],['place without a system',e=>{e.beat={...place};delete e.beat.systemId;}],['place in an unknown system',e=>{e.beat={...place,systemId:'nowhere'};}],
    ['system beside a focus',e=>{e.beat.systemId='epsilon';}],['label without ships',e=>{e.beat={...place,label:true};}],['bad label',e=>{e.beat.label='name';}],
    ['frame field on an ordinary beat',e=>{e.beat={focus:'centauri-warship',seconds:5,from:'side'};}],['place not a point',e=>{e.beat={...place,position:[0,NaN,0]};}],
    ['patience too long',e=>{e.stage={group:'centauri-warship',patience:601};}],['near wait too long',e=>{e.stage={group:'centauri-warship',distance:900,patience:121};}],
    ['shake field',(e,n)=>{n.shake={after:0,seconds:2,strength:.5,systemId:'epsilon',sound:'boom'};}],['shake too strong',(e,n)=>{n.shake={after:0,seconds:2,strength:2,systemId:'epsilon'};}],['shake without time',(e,n)=>{n.shake={after:0,strength:1,systemId:'epsilon'};}],
    ['flown shake without a system',(e,n)=>{n.shake={after:0,seconds:2,strength:.5};}],['shake in an unknown system',(e,n)=>{n.shake={after:0,seconds:2,strength:.5,systemId:'nowhere'};}],['scene shake with a system',(e,n,d)=>{scene(n,d).shake={after:0,seconds:2,strength:.5,systemId:'epsilon'};}],
  ])assert.throws(()=>check(change),undefined,name);
});
