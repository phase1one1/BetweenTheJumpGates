// Stacks of identical loose outfits: grouping rules and the multi-item sell, store and withdraw orders, with real outfits.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion,joinRegion} from './regional.mjs';
import {hardwareInstance,hardwareGrades} from './hardware-inventory.mjs';
import {bondedStorageOrder,bondedStorageView} from './bonded-storage.mjs';
import {stackKey,stackGroups} from './outfit-stacks.mjs';

const grade=id=>hardwareGrades().find(entry=>entry.id===id);
const unit=(id,gradeId='courierDrive',extra={})=>({...hardwareInstance(grade(gradeId),id),...extra});
function fixture() {
  const region=createRegion();joinRegion(region,'p','Pilot');
  const world=region.get('epsilon'),pilot=world.pilots.get('p');
  Object.assign(pilot,{docked:true,portId:'station'});
  let seq=0;
  const send=(action,fields={})=>bondedStorageOrder(world,pilot,{action,seq:++seq,revision:pilot.account.bondedStorage?.revision??0,...fields},{});
  // A storage order replaces pilot.account, so read it afresh each time.
  return {world,pilot,send,acct:()=>pilot.account,view:()=>bondedStorageView(world,pilot)};
}

test('only identical regular items share a stack key; Rare, Unique, boosted and bound never do',()=>{
  const a=unit('a'),b=unit('b');
  assert.equal(stackKey(a),stackKey(b));
  assert.notEqual(stackKey(a),undefined);
  assert.notEqual(stackKey(a),stackKey(unit('c','ablativePlating')),'a different outfit is a different stack');
  assert.notEqual(stackKey(a),stackKey(unit('d','courierDrive',{purchasePriceCr:7})),'a different purchase price is a different stack');
  assert.notEqual(stackKey(a),stackKey(unit('e','courierDrive',{condition:0.5})),'a different condition is a different stack');
  for(const rare of ['courierDrive_r1','courierDrive_r3','courierDrive_u'])assert.equal(stackKey(unit('x',rare)),undefined,rare);
  assert.equal(stackKey(unit('y','courierDrive',{bound:true})),undefined);
  assert.equal(stackKey({id:'z',template:'salvage'}),undefined);
});

test('grouping keeps a Rare and a Unique of the same outfit apart, and an installed item out of the stack',()=>{
  const items=[unit('r1'),unit('r2'),unit('rare','courierDrive_r1'),unit('uniq','courierDrive_u'),unit('r3')];
  const groups=stackGroups(items,item=>item.id==='r3');
  assert.deepEqual(groups.map(group=>group.items.map(item=>item.id)),[['r1','r2'],['rare'],['uniq'],['r3']]);
});

test('sell 1 and sell all on a stack of real outfits pay the exact total',()=>{
  const c=fixture();c.acct().items=[unit('s1'),unit('s2'),unit('s3')];const credits=c.acct().credits;
  const each=c.view().options.s1.sell.priceCr;assert.ok(each>0);
  let r=c.send('sell',{itemIds:['s3'],source:'ship'});assert.equal(r.ok,true,r.reason);assert.equal(c.acct().credits,credits+each);assert.deepEqual(c.acct().items.map(i=>i.id),['s1','s2']);
  r=c.send('sell',{itemIds:['s1','s2'],source:'ship'});assert.equal(r.ok,true,r.reason);assert.equal(c.acct().credits,credits+3*each);assert.deepEqual(c.acct().items,[]);
  assert.match(r.receipt,/2 × /);
});

test('a tampered or mixed id list sells nothing and charges nothing',()=>{
  const c=fixture();c.acct().items=[unit('s1'),unit('s2'),unit('rare','courierDrive_r1'),unit('uniq','courierDrive_u'),unit('other','ablativePlating'),unit('m1')];
  c.acct().hardwareMounts={drive:{itemId:'m1',mount:'drive'}};
  const before=structuredClone(c.acct());
  const cases={rare:['s1','rare'],unique:['s1','uniq'],'a different outfit':['s1','other'],installed:['s1','m1'],'unknown id':['s1','nope'],'not mine':['s1','someone-elses'],duplicate:['s1','s1']};
  for(const [name,ids] of Object.entries(cases)){
    const r=c.send('sell',{itemIds:ids,source:'ship'});assert.equal(r.ok,false,name);assert.deepEqual(c.acct(),before,name);
  }
  assert.equal(c.send('sell',{itemIds:Array.from({length:65},(_,i)=>'s'+i),source:'ship'}).ok,false);
  assert.deepEqual(c.acct(),before);
});

test('a stack in Bonded Storage is stored and withdrawn in one order; a full locker refuses it whole',()=>{
  const c=fixture();c.acct().items=[unit('b1'),unit('b2'),unit('b3')];const credits=c.acct().credits;
  let r=c.send('deposit',{itemIds:['b1','b2','b3']});assert.equal(r.ok,true,r.reason);assert.equal(c.acct().credits,credits-3);assert.equal(c.acct().bondedStorage.items.length,3);
  c.acct().items=[{id:'heavy',category:'outfit',massKg:3990}];const before=structuredClone(c.acct());
  r=c.send('withdraw',{itemIds:['b1','b2']});assert.equal(r.ok,false);assert.deepEqual(c.acct(),before,'no unit moved');
  c.acct().items=[];r=c.send('withdraw',{itemIds:['b1','b2']});assert.equal(r.ok,true,r.reason);assert.deepEqual(c.acct().items.map(i=>i.id),['b1','b2']);assert.deepEqual(c.acct().bondedStorage.items.map(i=>i.id),['b3']);
  assert.equal(c.send('withdraw',{itemIds:['b3','b1']}).ok,false,'one bonded and one aboard');
  r=c.send('sell',{itemIds:['b3'],source:'bonded'});assert.equal(r.ok,true,r.reason);
});

test('a repeated sequence number does not sell a stack twice',()=>{
  const c=fixture();c.acct().items=[unit('s1'),unit('s2')];const order={action:'sell',seq:1,revision:0,itemIds:['s1','s2'],source:'ship'};
  assert.equal(bondedStorageOrder(c.world,c.pilot,order).ok,true);const credits=c.acct().credits;
  const again=bondedStorageOrder(c.world,c.pilot,order);assert.equal(again.duplicate,true);assert.equal(c.acct().credits,credits);
});
