import {test} from 'node:test';import assert from 'node:assert/strict';
import {visibleChampions,championRegistration,nextChampion,CHAMPION_NOTICE_RANGE,hostileSearchStatus,NO_HOSTILES} from './champion-contact.mjs';
const pilot={x:0,y:0,z:0};const c=(id,x,extra={})=>({key:'traffic:'+id,entity:{id,name:id,x,y:0,z:0,hull:100,captainTier:'champion',legalRole:'civilian',...extra}});
test('only nearby champions appear, with deterministic distance order and separate legal status',()=>{
 const list=visibleChampions([c('far',CHAMPION_NOTICE_RANGE+1),c('b',1000,{legalRole:'pirate'}),c('a',200),c('veteran',10,{captainTier:'veteran'}),c('lost',2,{destroyed:true})],pilot);
 assert.deepEqual(list.map(x=>x.entity.id),['a','b']);assert.equal(championRegistration(list[0].entity),'Protected');assert.equal(championRegistration(list[1].entity),'Pirate');
 assert.equal(visibleChampions(list,{...pilot,docked:true}).length,0);assert.equal(visibleChampions(list,{...pilot,jump:{}}).length,0);
});
test('champion contact selector cycles without changing legal classification',()=>{
 const list=visibleChampions([c('a',30),c('b',50,{legalRole:'smuggler'})],pilot);
 assert.equal(nextChampion(list).key,'traffic:a');assert.equal(nextChampion(list,'traffic:a').key,'traffic:b');assert.equal(nextChampion(list,'traffic:b').key,'traffic:a');assert.equal(nextChampion([],null),undefined);assert.equal(championRegistration(list[1].entity),'Smuggler');
});

test('a hostile government ship is named by its side, and a raider stays a pirate',()=>{
  assert.equal(championRegistration({legalRole:'pirate',faction:'earth'}),'Earthforce · Hostile');
  assert.equal(championRegistration({legalRole:'pirate',faction:'centauri'}),'Centauri · Hostile');
  assert.equal(championRegistration({legalRole:'pirate',faction:'outlaw'}),'Pirate');
  assert.equal(championRegistration({legalRole:'pirate',faction:'shadow',shrouded:true}),'Hostile');
});

test('"No hostile contacts" goes as soon as there is one',()=>{
  const foe={hostile:true,entity:{}},out={hostile:true,entity:{disabled:true}},friend={hostile:false,entity:{}};
  assert.equal(hostileSearchStatus(NO_HOSTILES,[friend,out]),NO_HOSTILES);
  assert.equal(hostileSearchStatus(NO_HOSTILES,[friend,foe]),'');
  assert.equal(hostileSearchStatus('No ship contacts',[foe]),'No ship contacts','other words are not its business');
});
test('a hostile ship of nobody known is Unknown, never a pirate',()=>{
  assert.equal(championRegistration({legalRole:'pirate',faction:'unknown'}),'Unknown · Hostile');
  assert.equal(championRegistration({legalRole:'pirate',faction:'outlaw'}),'Pirate');
});
