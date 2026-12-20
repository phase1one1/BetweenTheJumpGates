import test from 'node:test';
import assert from 'node:assert/strict';
import {pilotTrainingXpForLevel} from '../../packages/sim/pilot-training.mjs';
import {trainingXpProgress,updateTrainingXp,createTrainingXpController} from './pilot-training-xp.mjs';

test('progress starts at each level threshold, fills toward the next and caps at maximum',()=>{
  for(let level=1;level<40;level++){
    const start=pilotTrainingXpForLevel(level),end=pilotTrainingXpForLevel(level+1);
    assert.deepEqual(trainingXpProgress(start),{level,next:level+1,progress:0});
    assert.equal(trainingXpProgress((start+end)/2).progress,.5);
    assert.ok(trainingXpProgress(end-1).progress<1);
  }
  assert.deepEqual(trainingXpProgress(-50),{level:1,next:2,progress:0});
  assert.deepEqual(trainingXpProgress(pilotTrainingXpForLevel(40)+100),{level:40,next:null,progress:1});
  for(const xp of [NaN,Infinity,undefined,null])assert.equal(trainingXpProgress(xp),null);
});
function animationFixture(){
  let now=0,next=0,sounds=0;const timers=new Map(),attrs={};
  const root={hidden:true,dataset:{},children:[{}, {firstElementChild:{style:{}}}, {},{textContent:''}],setAttribute:(k,v)=>attrs[k]=v};
  const controller=createTrainingXpController(root,{cue:()=>sounds++,schedule:(fn,ms)=>{const id=++next;timers.set(id,{at:now+ms,fn});return id;},cancel:id=>timers.delete(id)});
  const tick=ms=>{const end=now+ms;while(true){const item=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!item||item[1].at>end)break;now=item[1].at;timers.delete(item[0]);item[1].fn();}now=end;};
  const pilot=(xp,extra={})=>({id:'p',training:{xp},...extra});
  return {root,attrs,controller,tick,pilot,sounds:()=>sounds,timers};
}
test('level latch coalesces gains, sounds at contact and settles with carried XP',()=>{
  const f=animationFixture(),{root,controller,tick,pilot}=f;
  controller.update(pilot(51));controller.update(pilot(52));
  assert.equal(root.dataset.phase,'filling');assert.equal(root.children[1].firstElementChild.style.width,'100%');assert.equal(f.sounds(),0);
  controller.update(pilot(160));tick(150);
  assert.equal(root.dataset.phase,'hold');assert.equal(root.children[3].textContent,'+2 skill points');assert.equal(f.sounds(),1);
  controller.update(pilot(161));tick(300);
  assert.equal(root.children[0].textContent,'LVL 3');assert.equal(root.children[2].textContent,'LVL 4');
  assert.equal(root.dataset.phase,'points');assert.equal(root.children[3].textContent,'+2 skill points');
  for(let i=0;i<10;i++)controller.update(pilot(161));tick(600);
  controller.update(pilot(162));assert.equal(root.children[3].textContent,'+3 skill points');assert.equal(root.children[0].textContent,'LVL 4');
  tick(900);assert.equal(root.children[3].textContent,'+3 skill points');tick(100);
  assert.equal(root.children[3].textContent,'');assert.equal(root.dataset.phase,undefined);assert.equal(f.sounds(),1);
});
test('baseline, lifecycle changes, rollback and pilot changes do not create false cues or leave a full bar',()=>{
  const f=animationFixture(),{root,controller,tick,pilot}=f;
  controller.update(pilot(51));controller.update(pilot(52));
  controller.update(pilot(51,{id:'other'}));tick(1000);
  assert.equal(f.sounds(),0);assert.notEqual(root.children[1].firstElementChild.style.width,'100%');
  controller.update(pilot(52,{id:'other',docked:true}));controller.update(pilot(200,{id:'other',docked:true}));
  controller.update(pilot(200,{id:'other'}));controller.update(pilot(400,{id:'other',training:{xp:400,editable:false}}));
  controller.update(pilot(400,{id:'other'}));tick(1000);assert.equal(f.sounds(),0);
  controller.update(pilot(500,{id:'other'}));controller.close();tick(1000);
  assert.equal(root.hidden,true);assert.equal(f.timers.size,0);
});
test('level 40 settles full at MAX and later XP changes never start another latch',()=>{
  const f=animationFixture(),{root,controller,tick,pilot}=f;
  controller.update(pilot(3509));controller.update(pilot(3510));tick(150);
  assert.equal(root.children[3].textContent,'+1 skill point');tick(300);
  assert.equal(root.children[0].textContent,'LVL 40');assert.equal(root.children[2].textContent,'MAX');
  assert.equal(root.children[1].firstElementChild.style.width,'100%');
  controller.update(pilot(5000));tick(1000);controller.update(pilot(9000));tick(1000);
  assert.equal(f.sounds(),1);assert.equal(root.dataset.phase,undefined);
});
test('rendering provides bounded accessible progress and marks maximum level',()=>{
  let writes=0;const attributes={},root={hidden:false,children:[{}, {firstElementChild:{style:{}}}, {}],setAttribute:(key,value)=>{writes++;attributes[key]=value;}};
  updateTrainingXp(root,(pilotTrainingXpForLevel(12)+pilotTrainingXpForLevel(13))/2);
  assert.equal(root.children[0].textContent,'LVL 12');assert.equal(root.children[2].textContent,'LVL 13');
  assert.equal(root.children[1].firstElementChild.style.width,'50%');assert.equal(attributes['aria-valuenow'],'50');assert.match(attributes['aria-valuetext'],/toward level 13/);
  updateTrainingXp(root,(pilotTrainingXpForLevel(12)+pilotTrainingXpForLevel(13))/2);assert.equal(writes,2);
  root.hidden=true;updateTrainingXp(root,(pilotTrainingXpForLevel(12)+pilotTrainingXpForLevel(13))/2);assert.equal(root.hidden,false);assert.equal(writes,4);
  updateTrainingXp(root,pilotTrainingXpForLevel(40));assert.equal(root.children[2].textContent,'MAX');assert.equal(attributes['aria-valuenow'],'100');
  updateTrainingXp(root,undefined);assert.equal(root.hidden,true);
});

test('available points move between XP and the docked Pilot button, including changes at constant XP',()=>{
  const root={hidden:true,dataset:{},children:[{}, {firstElementChild:{style:{}}}, {},{}],setAttribute(){}};
  const flightPoints={firstElementChild:{}},dockBadge={setAttribute(){}};
  const controller=createTrainingXpController(root,{flightPoints,dockBadge});
  const training={xp:pilotTrainingXpForLevel(25),ranks:{'beam-1':5,'gun-1':2}};
  const p={id:'p',training};
  controller.update(p);
  assert.equal(flightPoints.firstElementChild.textContent,'17 skill points');
  assert.equal(flightPoints.hidden,false);
  assert.equal(dockBadge.hidden,true);
  controller.update({...p,docked:true});
  assert.equal(dockBadge.textContent,'17');assert.equal(dockBadge.hidden,false);
  assert.equal(flightPoints.hidden,true);
  controller.update({...p,training:{...training,editable:false}});
  assert.ok(flightPoints.hidden&&dockBadge.hidden);
  training.xp=pilotTrainingXpForLevel(9);
  controller.update(p);assert.equal(flightPoints.firstElementChild.textContent,'1 skill point');
  training.ranks['gun-1']++;controller.update(p);assert.ok(flightPoints.hidden&&dockBadge.hidden);
  training.ranks={};controller.update(p);assert.equal(flightPoints.firstElementChild.textContent,'8 skill points');
  controller.close();assert.ok(flightPoints.hidden&&dockBadge.hidden);
});
