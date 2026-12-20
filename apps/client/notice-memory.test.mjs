import assert from 'node:assert/strict';import{test}from'node:test';
import{createNoticeMemory}from'./notice-memory.mjs';
const storage=()=>{let value;return{getItem:()=>value,setItem:(key,next)=>{value=next;}};};
test('dismissed duel presentation survives recreation but stays pilot/world scoped',()=>{
 const saved=storage(),first=createNoticeMemory(saved);first.setIdentity({worldId:'main',pilotId:'one'});first.dismiss('duel:a:true');
 const reconnect=createNoticeMemory(saved);reconnect.setIdentity({worldId:'main',pilotId:'one'});assert.equal(reconnect.dismissed('duel:a:true'),true);assert.equal(reconnect.dismissed('duel:b:true'),false);assert.equal(reconnect.dismissed('duel:a:false'),false);
 reconnect.setIdentity({worldId:'test',pilotId:'one'});assert.equal(reconnect.dismissed('duel:a:true'),false);reconnect.setIdentity({worldId:'main',pilotId:'two'});assert.equal(reconnect.dismissed('duel:a:true'),false);
});
test('rescue receipt expiry and dismissal latch once through snapshots and reconnect',()=>{
 const saved=storage(),memory=createNoticeMemory(saved);memory.setIdentity({worldId:'main',pilotId:'one'});assert.equal(memory.deadline('rescue:a',8000,1000),9000);assert.equal(memory.deadline('rescue:a',8000,12000),9000);
 const reconnect=createNoticeMemory(saved);reconnect.setIdentity({worldId:'main',pilotId:'one'});assert.equal(reconnect.deadline('rescue:a',8000,20000),9000);reconnect.dismiss('rescue:a');assert.equal(reconnect.deadline('rescue:a',8000,21000),0);assert.equal(reconnect.deadline('rescue:b',8000,21000),29000);
});
test('blocked or malformed browser storage cannot break flight or create permanent anonymous history',()=>{
 const denied={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};const memory=createNoticeMemory(denied);memory.dismiss('duel:a');assert.equal(memory.dismissed('duel:a'),true);
 const saved=storage(),anonymous=createNoticeMemory(saved);anonymous.dismiss('duel:a');const other=createNoticeMemory(saved);assert.equal(other.dismissed('duel:a'),false);
 const corrupt=createNoticeMemory({getItem:()=>'{bad',setItem(){}});assert.equal(corrupt.dismissed('x'),false);
});
