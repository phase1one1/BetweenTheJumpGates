import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {assignHudKeys,BOARDING_PLOT_KEY,BOARDING_SEND_KEY,menuKeyOrder,reservedHudKeys} from './interface-shortcuts.js';

const control=(name,fixedKey)=>({name,dataset:fixedKey?{fixedKey}:{}});
const keyOf=(map,el)=>map.get(el);

test('boarding keys are fixed: Send boarding team is Shift+B and Plot boarding approach is Shift+G',()=>{
  assert.equal(BOARDING_SEND_KEY,'Shift+B');
  assert.equal(BOARDING_PLOT_KEY,'Shift+G');
  const source=readFileSync(new URL('./space-law.js',import.meta.url),'utf8');
  assert.match(source,/plunder\.dataset\.fixedKey\s*=\s*BOARDING_SEND_KEY/);
  assert.match(source,/course\.dataset\.fixedKey\s*=\s*BOARDING_PLOT_KEY/);
  assert.match(source,/'Send boarding team'/);
});

test('the boarding chords do not move with the order or number of visible controls',()=>{
  const send=control('Send boarding team',BOARDING_SEND_KEY),plot=control('Plot boarding approach',BOARDING_PLOT_KEY);
  const others=['Find champion','More controls','Flight law','Hatch survey','Rewards','Hail','Extra'].map(n=>control(n));
  for(const layout of [[...others,plot,send],[send,plot,...others],[others[0],send,others[1],plot,...others.slice(2)],[plot,send],[send]]){
    const map=assignHudKeys(layout);
    assert.equal(keyOf(map,send),'Shift+B');
    if(layout.includes(plot))assert.equal(keyOf(map,plot),'Shift+G');
  }
});

test('no other control is ever given Shift+B or Shift+G, even with the boarding buttons hidden',()=>{
  const others=Array.from({length:12},(_,i)=>control('c'+i));
  const map=assignHudKeys(others);
  const given=[...map.values()];
  for(const key of reservedHudKeys)assert.ok(!given.includes(key),key+' is reserved');
  assert.equal(new Set(given).size,given.length,'no chord is given twice');
});

test('two controls claiming one fixed chord: the first wins and the second gets nothing',()=>{
  const a=control('a',BOARDING_SEND_KEY),b=control('b',BOARDING_SEND_KEY);
  const map=assignHudKeys([a,b]);
  assert.equal(map.get(a),'Shift+B');
  assert.equal(map.has(b),false);
});

test('story answers get distinct flight chords even when other HUD actions fill the palette',()=>{
  const answers=[control('first answer'),control('second answer'),control('third answer')];
  const hud=Array.from({length:12},(_,i)=>control('hud '+i));
  const fixed=control('boarding',BOARDING_SEND_KEY);
  const map=assignHudKeys([...answers,...hud,fixed]);
  assert.deepEqual(answers.map(answer=>map.get(answer)),['Shift+P','Shift+U','Shift+Y']);
  assert.equal(map.get(fixed),BOARDING_SEND_KEY);
  assert.equal(new Set(map.values()).size,map.size);
  const source=readFileSync(new URL('./interface-shortcuts.js',import.meta.url),'utf8');
  assert.match(source,/modal\?\[root\]:\[document\.querySelector\('\.mission-hail'\),root/);
});

test('the keys of a menu’s tabs and footer do not depend on the page shown between them',()=>{
  const first=name=>({name,dataset:{keyFirst:''}}),tabs=[first('Sound'),first('Graphics')],footer=first('Save and switch pilot');
  for(const page of [[],[control('Measure')],[control('Source'),control('Licence')]]){
    assert.deepEqual(menuKeyOrder(new Set([...tabs,...page,footer])),[...tabs,footer,...page]);
  }
});

test('Shift+B and Shift+G are not claimed by any other flight handler',()=>{
  const main=readFileSync(new URL('./main.js',import.meta.url),'utf8');
  const shifted=[...main.matchAll(/event\.shiftKey[^;\n]{0,120}Key[BG]|Key[BG][^;\n]{0,120}event\.shiftKey/g)];
  assert.equal(shifted.length,0,'main.js has no Shift+B or Shift+G chord');
});
