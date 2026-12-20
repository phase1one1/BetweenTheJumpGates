import test from 'node:test';
import assert from 'node:assert/strict';
import {addGlobalListener,sweepGlobalListeners} from './global-listeners.mjs';

const fakeTarget=()=>{const map=new Map();return {map,addEventListener(t,h){(map.get(t)??map.set(t,new Set()).get(t)).add(h);},removeEventListener(t,h){map.get(t)?.delete(h);},count:()=>[...map.values()].reduce((n,s)=>n+s.size,0)};};

test('listeners of a view that is gone are removed on the next sweep, live ones stay', () => {
  const win=fakeTarget(),doc=fakeTarget();
  const views=Array.from({length:50},()=>({connected:true}));
  for(const view of views){addGlobalListener(doc,'b5-locker-drag',()=>{},undefined,()=>view.connected);addGlobalListener(win,'scroll',()=>{},{capture:true},()=>view.connected);}
  assert.equal(win.count()+doc.count(),100);
  for(const view of views.slice(0,49))view.connected=false;
  assert.equal(sweepGlobalListeners(),2);
  assert.equal(win.count(),1);assert.equal(doc.count(),1);
});

test('a redraw loop keeps a bounded number of listeners', () => {
  const win=fakeTarget();let previous;
  for(let i=0;i<500;i++){
    sweepGlobalListeners();
    if(previous)previous.connected=false;
    previous={connected:true};const view=previous;
    addGlobalListener(win,'scroll',()=>{},{capture:true},()=>view.connected);
  }
  assert.ok(win.count()<=2,'listeners after 500 redraws: '+win.count());
});

test('the returned function removes at once, and a throwing alive() counts as gone', () => {
  const win=fakeTarget();
  const off=addGlobalListener(win,'scroll',()=>{},undefined,()=>true);
  off();assert.equal(win.count(),0);
  addGlobalListener(win,'scroll',()=>{},undefined,()=>{throw new Error('x');});
  sweepGlobalListeners();assert.equal(win.count(),0);
});
