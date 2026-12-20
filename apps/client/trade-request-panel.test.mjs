import assert from 'node:assert/strict';
import test from 'node:test';
import {activeTrade,declinedReason,inFlightReason,inTradeReason,incomingPopup,panelSummary,tradeRequestRows} from './trade-request-panel.mjs';

const me={id:'me',name:'Me',docked:true,portId:'station'};
const other=(id,over={})=>({id,name:id[0].toUpperCase()+id.slice(1),docked:true,portId:'station',jump:false,...over});
const names={station:'Babylon 5',surface:'Epsilon surface'};
const portName=id=>names[id]??id;
const rows=(pilots,view,extra={})=>tradeRequestRows({pilots:[me,...pilots],...extra},me,view,portName);
const byId=(list,id)=>list.find(row=>row.id===id);

test('captains docked at the same station can be asked; the list is sorted and excludes me',()=>{
  const list=rows([other('zed'),other('amy')]);
  assert.deepEqual(list.map(row=>row.name),['Amy','Zed']);
  for(const row of list)assert.deepEqual([row.status,row.action,row.label,row.disabled,row.note],['available','request','Request trade',false,'']);
});

test('a captain in flight cannot be asked and the reason names the station rule',()=>{
  const list=rows([other('amy',{docked:false,portId:null}),other('bob',{docked:false,jump:true})]);
  for(const row of list)assert.deepEqual([row.status,row.disabled,row.note],['in-flight',true,inFlightReason]);
  assert.equal(inFlightReason,'In flight · can trade when docked at the same station');
});

test('a captain docked at another station names it',()=>{
  const row=byId(rows([other('amy',{portId:'surface'})]),'amy');
  assert.deepEqual([row.status,row.disabled],['other-station',true]);
  assert.equal(row.note,'Docked at Epsilon surface · can trade when docked at the same station');
});

test('a pending request shows "Waiting for <name>…" with a cancel button and disables everyone else',()=>{
  const list=rows([other('amy'),other('bob')],{outgoing:{id:'tr-1',to:'amy',name:'Amy',expires:1}});
  const amy=byId(list,'amy'),bob=byId(list,'bob');
  assert.deepEqual([amy.status,amy.note,amy.action,amy.label,amy.disabled],['waiting','Waiting for Amy…','cancel','Cancel request',false]);
  assert.deepEqual([bob.status,bob.disabled],['one-at-a-time',true]);
  assert.match(bob.note,/One request at a time/);
});

test('a declined captain stays disabled with the relanding reason, even if they leave and return',()=>{
  const view={blocked:['amy']};
  const row=byId(rows([other('amy'),other('bob')],view),'amy');
  assert.deepEqual([row.status,row.disabled,row.note],['declined',true,declinedReason]);
  assert.match(declinedReason,/Declined/);assert.match(declinedReason,/after your next landing/);
  assert.equal(byId(rows([other('amy',{docked:false})],view),'amy').status,'declined');
  assert.equal(byId(rows([other('amy'),other('bob')],view),'bob').status,'available');
});

test('after relanding the server clears the block and the row is available again',()=>{
  assert.equal(byId(rows([other('amy')],{blocked:['amy']}),'amy').disabled,true);
  assert.equal(byId(rows([other('amy')],undefined),'amy').disabled,false);
});

test('trade-restricted systems and an in-flight viewer produce no requests',()=>{
  assert.equal(byId(rows([other('amy')],undefined,{tradeRestricted:true}),'amy').status,'closed');
  assert.deepEqual(tradeRequestRows({pilots:[{...me,docked:false},other('amy')]},{...me,docked:false},undefined,portName),[]);
  assert.deepEqual(tradeRequestRows({},me,undefined),[]);
  assert.deepEqual(rows([other('gone',{hp:0})]),[]);
});

test('an open player trade can be resumed and blocks new requests',()=>{
  const exchange={kind:'player',id:'x',from:'me',to:'amy',sender:'Me',recipient:'Amy'};
  assert.deepEqual(activeTrade({exchange},me),{partner:'Amy'});
  assert.deepEqual(activeTrade({exchange:{...exchange,from:'amy',to:'me',sender:'Amy',recipient:'Me'}},me),{partner:'Amy'});
  assert.equal(activeTrade({exchange:{...exchange,merchant:{id:'m'}}},me),null);
  assert.equal(activeTrade({},me),null);
  const row=byId(rows([other('amy'),other('bob')],undefined,{exchange}),'bob');
  assert.deepEqual([row.status,row.disabled,row.note],['in-trade',true,inTradeReason]);
});

test('the popup exists only while docked and names the requester and the station',()=>{
  const view={incoming:{id:'tr-9',from:'amy',name:'Amy',portId:'station',expires:1}};
  assert.deepEqual(incomingPopup(view,me,portName),{id:'tr-9',title:'Trade request',body:'Amy asks to trade with you at Babylon 5.'});
  assert.equal(incomingPopup(view,{...me,docked:false},portName),null,'never during flight');
  assert.equal(incomingPopup({blocked:[]},me,portName),null);
  assert.equal(incomingPopup(undefined,me,portName),null);
});

test('the summary counts captains that can trade now',()=>{
  assert.equal(panelSummary([]),'No other captains are in this system.');
  assert.equal(panelSummary(rows([other('amy')])),'1 other captain in this system · 1 can trade now.');
  assert.equal(panelSummary(rows([other('amy'),other('bob',{docked:false})])),'2 other captains in this system · 1 can trade now.');
});
