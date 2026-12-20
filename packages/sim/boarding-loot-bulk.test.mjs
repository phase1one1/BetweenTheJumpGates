import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {lootOrder} from './boarding-loot.mjs';
import {storageStatus} from './outfit-storage.mjs';

function fixture(){
 const world=createWorld('new_harbor');for(const id of ['a','b'])addPilot(world,id,id);
 const a=world.pilots.get('a'),b=world.pilots.get('b');
 for(const p of [a,b])Object.assign(p,{x:8000,y:0,z:0,speed:0,docked:false,jump:null,cargoCapacity:2});
 const target={id:'bulk-prize',name:'Bulk prize',hullId:'cargo',hull:20,maxHull:100,x:8000,y:0,z:30,disabled:true,boardable:true,boardingState:'plundered',destroyed:false,
  lootManifest:{revision:0,items:[],cargo:[{commodityId:'pressure-seals',quantity:3}]},lootOwners:{}};
 world.traffic.push(target);return {world,a,b,target};
}
const item=(id,massKg)=>({id,name:id,category:'outfit',massKg,rarity:'Rare'});
const take=target=>({action:'takeLoot',targetId:target.id,revision:target.lootManifest.revision,allThatFits:true});
function leaveMass(p,free){const spare=storageStatus(p).remainingKg;assert.ok(Number.isFinite(spare)&&spare>free);p.account.items=[item('ballast',spare-free)];assert.equal(storageStatus(p).remainingKg,free);}

test('bulk collection skips oversized and other-owner outfits, takes fitting cargo once',()=>{
 const {world,a,target}=fixture();leaveMass(a,100);target.lootManifest.items=[item('too-big',150),item('other',10),{...item('fits',60),eligibleName:'Pilot a'},item('last-too-big',50)];target.lootOwners.other='b';
 const request=take(target),credits=a.account.credits;let commits=0;assert.equal(lootOrder(world,a,request,()=>commits++),true);
 assert.deepEqual(a.account.items.map(x=>x.id),['ballast','fits']);assert.equal(a.account.items.at(-1).eligibleName,undefined);
 assert.deepEqual(target.lootManifest.items.map(x=>x.id),['too-big','other','last-too-big']);assert.equal(a.account.crates,2);assert.equal(target.lootManifest.cargo[0].quantity,1);assert.equal(target.lootManifest.revision,1);assert.equal(commits,1);assert.equal(a.account.credits,credits);
 const after=structuredClone(a.account);assert.equal(lootOrder(world,a,request,()=>commits++),false);assert.deepEqual(a.account,after);assert.equal(commits,1);
});

test('full cargo and full outfit locker are independent bulk constraints',()=>{
 const one=fixture();one.a.account.crates=2;one.target.lootManifest.items=[item('gear',12)];assert.equal(lootOrder(one.world,one.a,take(one.target)),true);assert.equal(one.a.account.items.at(-1).id,'gear');assert.equal(one.target.lootManifest.cargo[0].quantity,3);
 const two=fixture();leaveMass(two.a,0);two.target.lootManifest.items=[item('gear',12)];assert.equal(lootOrder(two.world,two.a,take(two.target)),true);assert.equal(two.target.lootManifest.items.length,1);assert.equal(two.a.account.crates,2);
});

test('bulk save failure restores items, every cargo quantity and cache life',()=>{
 const {world,a,target}=fixture();target.kind='salvage';target.lootManifest.items=[item('one',12),item('two',20)];target.lootManifest.cargo=[{commodityId:'ore',quantity:1}];
 const account=structuredClone(a.account),manifest=structuredClone(target.lootManifest);let commits=0;
 assert.throws(()=>lootOrder(world,a,take(target),()=>{commits++;world.storageFatal='uncertain';throw Error('lost acknowledgement');}),/lost acknowledgement/);
 assert.equal(commits,1);assert.deepEqual(a.account,account);assert.deepEqual(target.lootManifest,manifest);assert.equal(target.destroyed,false);assert.equal(world.storageFatal,'uncertain');assert.equal(world.traffic.filter(x=>x.id===target.id).length,1);
});

test('empty salvage cache is removed after one bulk commit without awarding credits',()=>{
 const {world,a,target}=fixture();target.kind='salvage';target.lootManifest.items=[item('one',12)];target.lootManifest.cargo=[{commodityId:'ore',quantity:1}];const credits=a.account.credits;let commits=0;
 assert.equal(lootOrder(world,a,take(target),()=>commits++),true);assert.equal(target.destroyed,true);assert.equal(target.lootManifest.revision,1);assert.equal(a.account.ore,1);assert.equal(a.account.credits,credits);assert.equal(commits,1);
});

test('bulk rejects ambiguous selectors, invalid flags, range and duplicate manifest identities',()=>{
 const {world,a,target}=fixture();const prior=structuredClone(target.lootManifest);
 for(const extra of [{itemId:'one'},{commodityId:'ore'},{quantity:1},{allThatFits:false},{allThatFits:'true'}])assert.equal(lootOrder(world,a,{...take(target),...extra}),false);
 assert.deepEqual(target.lootManifest,prior);a.x+=1000;assert.equal(lootOrder(world,a,take(target)),false);a.x-=1000;
 target.lootManifest.items=[item('duplicate',12),item('duplicate',12)];assert.equal(lootOrder(world,a,take(target)),false);assert.equal(a.account.crates,0);assert.equal(target.lootManifest.revision,0);
});

test('bulk no-op leaves receipt and revision unchanged',()=>{
 const {world,a,target}=fixture();leaveMass(a,0);a.account.crates=2;target.lootManifest.items=[item('too-big',12)];const receipt=a.account.receipt;
 assert.equal(lootOrder(world,a,take(target)),false);assert.equal(target.lootManifest.revision,0);assert.equal(a.account.receipt,receipt);
});

test('two pilots share finite cargo while each receives only their reserved outfit',()=>{
 const {world,a,b,target}=fixture();target.lootManifest.items=[item('a-gear',12),item('b-gear',12)];target.lootOwners={'a-gear':'a','b-gear':'b'};const stale=take(target);
 assert.equal(lootOrder(world,a,stale),true);assert.equal(lootOrder(world,b,stale),false);assert.equal(lootOrder(world,b,take(target)),true);
 assert.deepEqual(a.account.items.map(x=>x.id),['a-gear']);assert.deepEqual(b.account.items.map(x=>x.id),['b-gear']);assert.equal(a.account.crates+b.account.crates,3);assert.equal(target.lootManifest.items.length,0);assert.equal(target.lootManifest.revision,2);
});
