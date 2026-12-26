import test from 'node:test';
import assert from 'node:assert/strict';
import {createPressHold,PRESS_HOLD_MS} from './press-hold.mjs';

function setup(){
  const root=new EventTarget(),target=new EventTarget(),later=[];let clock=0;
  const hold=createPressHold(root,{target,now:()=>clock,defer:fn=>later.push(fn)});
  const fire=(to,type,{control=true,...fields}={})=>{
    const event=Object.assign(new Event(type),fields);
    Object.defineProperty(event,'target',{value:{closest:()=>control?{}:null}});
    to.dispatchEvent(event);
  };
  return {hold,root,target,fire,wait:ms=>{clock+=ms;},settle:()=>{while(later.length)later.shift()();}};
}

test('a press on a control holds redraws until its click has been delivered',()=>{
  const {hold,root,target,fire,wait,settle}=setup();
  assert.equal(hold.held(),false);
  fire(root,'pointerdown');wait(300);assert.equal(hold.held(),true);
  fire(target,'pointerup');assert.equal(hold.held(),true,'the click comes after the release');
  settle();assert.equal(hold.held(),false);
});
test('a cancelled press, a lost window and the Space key all end the hold',()=>{
  const {hold,root,target,fire,settle}=setup();
  for(const end of ['pointercancel','blur']){fire(root,'pointerdown');fire(target,end);settle();assert.equal(hold.held(),false,end);}
  fire(root,'keydown',{code:'Space'});assert.equal(hold.held(),true);
  fire(target,'keyup',{code:'Space'});settle();assert.equal(hold.held(),false);
  fire(root,'keydown',{code:'KeyA'});assert.equal(hold.held(),false);
});
test('a press beside the controls holds nothing, and a missed release cannot freeze the screen',()=>{
  const {hold,root,fire,wait}=setup();
  fire(root,'pointerdown',{control:false});assert.equal(hold.held(),false);
  fire(root,'pointerdown');wait(PRESS_HOLD_MS);assert.equal(hold.held(),false);
});
test('a quick second press keeps its own hold',()=>{
  const {hold,root,target,fire,wait,settle}=setup();
  fire(root,'pointerdown');fire(target,'pointerup');wait(10);fire(root,'pointerdown');settle();
  assert.equal(hold.held(),true);
});
test('a drag holds redraws until it ends, although the browser cancels its pointer',()=>{
  const {hold,root,target,fire,wait,settle}=setup();
  fire(root,'pointerdown');fire(root,'dragstart');fire(target,'pointercancel');settle();
  assert.equal(hold.held(),true);
  for(let n=0;n<4;n++){wait(PRESS_HOLD_MS-1);fire(root,'drag');}
  assert.equal(hold.held(),true,'a long drag');
  fire(root,'dragend');settle();assert.equal(hold.held(),false);
});
test('a drag whose element was removed never says it ended, and cannot freeze the screen',()=>{
  const {hold,root,target,fire,wait,settle}=setup();
  fire(root,'dragstart');wait(PRESS_HOLD_MS);assert.equal(hold.held(),false);
  fire(root,'pointerdown');assert.equal(hold.held(),true);fire(target,'pointerup');settle();assert.equal(hold.held(),false,'the next click is a normal press');
});
// Every screen that rebuilds itself on state messages asks the same hold.
test('the port desk, the mission screens, the slot list and the storage lists all wait for the press',async()=>{
  const {readFileSync}=await import('node:fs');
  for(const file of ['port-desk.js','mission-system-ui.js','outfitter-slot-panel.js','bonded-storage.js'])
    assert.match(readFileSync(new URL(file,import.meta.url),'utf8'),/[&|!(]pressHeld\(\)/,file);
});
