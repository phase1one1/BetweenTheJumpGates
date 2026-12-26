import test from 'node:test';
import assert from 'node:assert/strict';
import {createIdleMute,idleMuteSeconds} from './idle-mute.mjs';

function setup(){
  const target=new EventTarget(),changes=[];let time=0,pads=[];
  const mute=createIdleMute({target,now:()=>time,pads:()=>pads,onChange:idle=>changes.push(idle)});
  const send=(type,fields={})=>target.dispatchEvent(Object.assign(new Event(type),fields));
  return {mute,changes,send,wait(seconds){time+=seconds*1000;mute.tick();},setPads(next){pads=next;}};
}

test('a minute without input mutes; the first key brings the sound back at once',()=>{
  const {mute,changes,send,wait}=setup();
  assert.equal(idleMuteSeconds,60);
  wait(59);assert.equal(mute.idle,false);wait(1);assert.equal(mute.idle,true);wait(300);assert.deepEqual(changes,[true]);
  send('keydown',{code:'KeyW'});assert.equal(mute.idle,false);assert.deepEqual(changes,[true,false]);mute.dispose();
});

test('mouse movement, a click and the wheel count; a pointer lying still does not',()=>{
  for(const [type,fields] of [['pointermove',{screenX:9,screenY:5,movementX:4,movementY:0}],['pointerdown',{}],['wheel',{}]]){
    const {mute,send,wait}=setup();wait(61);send(type,fields);assert.equal(mute.idle,false,type);mute.dispose();
  }
  const {mute,send,wait}=setup(),still={screenX:9,screenY:5,movementX:0,movementY:0};
  send('pointermove',still);wait(40);send('pointermove',still);wait(21);assert.equal(mute.idle,true);
  send('pointermove',still);assert.equal(mute.idle,true);mute.dispose();
});

test('a held key or mouse button keeps the sound on, until it is let go or the window loses focus',()=>{
  const {mute,send,wait}=setup();
  send('keydown',{code:'KeyW'});wait(200);assert.equal(mute.idle,false);
  send('keyup',{code:'KeyW'});wait(61);assert.equal(mute.idle,true);
  send('pointerdown');wait(200);assert.equal(mute.idle,false);send('blur');wait(61);assert.equal(mute.idle,true);mute.dispose();
});

test('a gamepad in use counts; a stick at rest and a refused gamepad do not',()=>{
  const {mute,wait,setPads}=setup(),pad=(pressed,axis)=>({connected:true,buttons:[{pressed}],axes:[axis]});
  setPads([null,pad(false,.05)]);wait(61);assert.equal(mute.idle,true);
  setPads([pad(false,.8)]);wait(0);assert.equal(mute.idle,false);setPads([pad(true,0)]);wait(61);assert.equal(mute.idle,false);
  setPads(null);wait(61);assert.equal(mute.idle,true);mute.dispose();
});
