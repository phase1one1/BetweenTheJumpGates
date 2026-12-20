import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {lootOrder} from './boarding-loot.mjs';
import {shipBoxes} from './ship-boxes.mjs';
function fixture(){
  const world=createWorld('new_harbor');addPilot(world,'a','Ada');addPilot(world,'b','Ben');
  const a=world.pilots.get('a'),b=world.pilots.get('b');
  for(const pilot of [a,b])Object.assign(pilot,{x:8000,y:0,z:0,speed:0,docked:false,jump:null});
  const target={id:'loot-ship',hullId:'cargo',name:'Disabled cargo',hull:20,maxHull:100,x:8000,y:0,z:30,disabled:true,
    boardable:true,boardingState:'plundered',lootManifest:{revision:0,cargo:[{commodityId:'pressure-seals',quantity:3}],
      items:[{id:'rare',name:'Test focus',template:'focus',rarity:'Rare',stat:8}]},lootOwners:{rare:'a'}};
  world.traffic.push(target);return {world,a,b,target};
}
const take=(target,extra)=>({action:'takeLoot',targetId:target.id,revision:target.lootManifest.revision,...extra});
test('shared manifest is finite, revision fenced and owner reserved',()=>{
  const {world,a,b,target}=fixture(),stale=take(target,{commodityId:'pressure-seals',quantity:2});
  assert.equal(lootOrder(world,a,stale),true);assert.equal(lootOrder(world,b,stale),false);
  assert.equal(target.lootManifest.cargo[0].quantity,1);
  assert.equal(lootOrder(world,b,take(target,{itemId:'rare'})),false);
  assert.equal(lootOrder(world,a,take(target,{itemId:'rare'})),true);
  assert.equal(a.account.items.at(-1).id,'rare');
  assert.equal(lootOrder(world,a,take(target,{itemId:'rare'})),false);
});
test('full hold and overmass leave loot aboard, old overflow stays intact',()=>{
  const {world,a,target}=fixture();a.account.crates=a.cargoCapacity;a.account.recoverySeals=2;
  a.account.items=[{id:'legacy',massKg:90000}];
  const before=structuredClone(target.lootManifest);
  assert.equal(lootOrder(world,a,take(target,{commodityId:'pressure-seals',quantity:1})),false);
  assert.equal(lootOrder(world,a,take(target,{itemId:'rare'})),false);
  assert.deepEqual(target.lootManifest,before);assert.equal(a.account.recoverySeals,2);
});
test('jettison creates a recoverable small physical cache and rollback conserves inventory',()=>{
  const {world,a,b}=fixture();a.account.crates=2;
  assert.throws(()=>lootOrder(world,a,{action:'jettison',commodityId:'pressure-seals',quantity:1},()=>{throw Error('offline');}),/offline/);
  assert.equal(a.account.crates,2);assert.equal(world.traffic.filter(t=>t.kind==='salvage').length,0);
  assert.equal(lootOrder(world,a,{action:'jettison',commodityId:'pressure-seals',quantity:1}),true);
  const drop=world.traffic.find(t=>t.kind==='salvage');
  assert.equal(shipBoxes(drop)[0].hx,1.5);
  Object.assign(b,{x:drop.x,y:drop.y,z:drop.z});
  assert.equal(lootOrder(world,b,take(drop,{commodityId:'pressure-seals',quantity:1})),true);
  assert.equal(a.account.crates,1);assert.equal(b.account.crates,1);
  assert.equal(drop.lootManifest.cargo[0].quantity,0);
});
test('fitted outfits cannot be jettisoned and rejected storage write restores taken item',()=>{
  const {world,a,target}=fixture();a.account.items=[{id:'fitted',template:'focus'}];a.account.installedItemId='fitted';
  assert.equal(lootOrder(world,a,{action:'jettison',itemId:'fitted'}),false);
  const before=structuredClone(target.lootManifest);
  assert.throws(()=>lootOrder(world,a,take(target,{itemId:'rare'}),()=>{throw Error('save failed');}),/save failed/);
  assert.deepEqual(target.lootManifest,before);assert.equal(a.account.items.length,1);
});
test('range, destruction and cross-system target IDs deny transfers',()=>{
  const {world,a,target}=fixture();a.x+=1000;
  assert.equal(lootOrder(world,a,take(target,{itemId:'rare'})),false);
  a.x-=1000;target.destroyed=true;
  assert.equal(lootOrder(world,a,take(target,{itemId:'rare'})),false);
  assert.equal(lootOrder(world,a,{action:'takeLoot',targetId:'other-system',revision:0,itemId:'rare'}),false);
});
