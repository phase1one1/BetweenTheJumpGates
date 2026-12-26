import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattleCueView} from './battle-cue-view.js';
import {drawRadarScope} from './cockpit-radar.mjs';
import {recordingContext} from './radar-test-context.mjs';

const pilot={x:0,y:0,z:0};
const cue={id:'battle-proxima-raid',x:800,y:0,z:1500,members:['freighter','raider'],detail:'Defend the freighter to gain Earth Alliance standing.'};

function rig(){
  let time=0,story=false,motion=true,blocked=false;
  const arrow={style:{}},label={},hint={};
  const element={hidden:true,style:{},classList:{toggle(){}},querySelector:tag=>({i:arrow,span:label,small:hint}[tag])};
  const view=createBattleCueView(element,{now:()=>time,storyFocus:()=>story,allowsMotion:()=>motion,inputBlocked:()=>blocked});
  const draw=point=>view.draw(()=>point,1280,720);
  return {view,element,arrow,label,hint,draw,advance:ms=>{time+=ms;},setStory:value=>{story=value;},
    setMotion:value=>{motion=value;},blockInput:()=>{blocked=true;}};
}

test('a battle the pilot is heading for keeps its marker for as long as he follows it',()=>{
  const {view,draw,advance,element}=rig();
  view.update(cue,pilot,true);
  advance(45000);
  draw({x:300,y:340,behind:true});
  assert.equal(element.hidden,false);
  assert.equal(view.lookAvailable(),true);
  view.update(cue,pilot,false);
  draw({x:300,y:340,behind:true});
  assert.equal(element.hidden,true);
});

test('the marker follows the live encounter, gives a short radar cue and expires across repeated snapshots',()=>{
  const {view,draw,element,arrow,label,advance}=rig();
  view.update(cue,pilot);
  draw({x:800,y:300,behind:false});
  assert.equal(element.style.translate,'800px 335px');
  assert.equal(arrow.style.rotate,'-90deg');
  assert.equal(element.hidden,false);
  assert.equal(label.textContent,'Battle · 1.7 km');
  assert.deepEqual([...view.presentation(.016).radar],cue.members);
  assert.equal(view.presentation(.016).weight,0);
  advance(4000);
  const closer={...cue,x:300,z:-400};
  view.update(closer,pilot);
  draw({x:900,y:360,behind:true});
  assert.equal(label.textContent,'Battle behind · 500 m');
  assert.equal(arrow.style.rotate,'0rad','a behind-right contact still points right');
  assert.equal(view.presentation(.016),null);
  advance(27000);
  view.update(closer,pilot);
  draw({x:900,y:360,behind:true});
  assert.equal(element.hidden,true);
  assert.equal(view.lookAvailable(),false);
});

test('Comms can locate the exact active battle again and losing flight clearance leaves no stale cue or glance',()=>{
  const {view,draw,element,advance}=rig();
  view.update(cue,pilot);
  advance(31000);
  assert.equal(view.locate('battle-elsewhere'),false);
  assert.equal(view.locate(cue.id),true);
  draw({x:800,y:300});
  assert.equal(element.hidden,false);
  view.setLookHeld(true);
  assert.ok(view.presentation(.1).weight>0);
  view.update(cue,null); // docked, in transit, or recovering
  assert.equal(element.hidden,true);
  assert.equal(view.presentation(.1),null);
  assert.equal(view.locate(cue.id),false);
  view.update(cue,pilot);
  assert.equal(view.lookAvailable(),false,'the old opening is not replayed after clearance resumes');
  assert.equal(view.locate(cue.id),true);
  view.update(undefined,pilot); // the encounter ends or the pilot leaves its vicinity
  assert.equal(view.active(),undefined);
  assert.equal(view.locate(cue.id),false);
  view.reset();
  view.update(cue,pilot);
  assert.equal(view.lookAvailable(),true);
});

test('glance eases in and returns on release, yielding to story focus and reduced motion',()=>{
  const {view,draw,element,hint,setStory,setMotion,blockInput}=rig();
  view.update(cue,pilot);
  view.setLookHeld(true);
  const part=view.presentation(.1).weight;
  assert.ok(part>0 && part<1);
  assert.equal(view.presentation(.3).weight,1);
  view.setLookHeld(false);
  assert.ok(view.presentation(.1).weight<1);
  assert.equal(view.presentation(.3).weight,0);
  view.setLookHeld(true);
  assert.ok(view.presentation(.1).weight>0);
  setStory(true);
  draw({x:800,y:300});
  assert.equal(element.hidden,true);
  assert.equal(view.presentation(.1),null);
  assert.equal(view.lookAvailable(),false);
  setStory(false);
  assert.equal(view.presentation(.1).weight,0,'the interrupted hold does not resume');

  setMotion(false);
  draw({x:800,y:300});
  assert.equal(element.hidden,false);
  assert.equal(hint.hidden,true);
  assert.equal(view.lookAvailable(),false);
  view.setLookHeld(true);
  assert.equal(view.presentation(.1).weight,0);
  setMotion(true);
  blockInput();
  assert.equal(view.lookAvailable(),false);
});

test('loss in flight hides the cue and eases out of the previous shot without stale contacts',()=>{
  const {view,draw,element}=rig();
  view.update(cue,pilot);
  view.setLookHeld(true);
  assert.equal(view.presentation(.3).weight,1);
  view.update(undefined,pilot);
  draw({x:800,y:300});
  assert.equal(element.hidden,true);
  assert.equal(view.active(),undefined);
  assert.equal(view.lookAvailable(),false);
  const leaving=view.presentation(.1);
  assert.equal(leaving.focus,undefined);
  assert.equal(leaving.radar,null);
  assert.ok(leaving.weight>0 && leaving.weight<1);
  assert.equal(view.presentation(.3),null);
});

test('the radar accent retains the original blip and respects the ordinary sensor range',()=>{
  const nearby={type:'ship',x:0,y:0,z:1000,battle:true},far={...nearby,z:20000};
  const {c,log}=recordingContext();
  drawRadarScope(c,pilot,[nearby,far]);
  assert.equal(log.filter(({style})=>style==='#ffd49b').length,1);
  assert.ok(log.some(({op,style})=>op==='fill' && style==='#c5d7ce'));
});

test('disabled mission targets use the disabled radar colour and recover their role colour',()=>{
  const target={type:'disabled',role:'target',selected:true,x:0,y:0,z:1000};
  const grey=recordingContext();
  drawRadarScope(grey.c,pilot,[target]);
  assert.deepEqual(grey.log.slice(-2).map(({style})=>style),['#a5adb5','#a5adb5'],'the mark and the selection bracket are both grey');
  const restored=recordingContext();
  drawRadarScope(restored.c,pilot,[{...target,type:'hostile'}]);
  assert.ok(restored.log.some(({style})=>style==='#ff4f4f'));
});
