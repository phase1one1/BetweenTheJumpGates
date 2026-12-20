import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {describeLoadout,resolvePilotLoadout,retrofitClass,retrofitOffers,retrofitPositionCounts,flightLoadouts} from '../../packages/sim/flight-content.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {returnRemovedMountWeapons} from './sortie-save.mjs';

function fixture(loadoutId){
  const world=createWorld('epsilon');world.testMode=true;
  addPilot(world,'captain','Captain',loadoutId);
  const pilot=world.pilots.get('captain');pilot.docked=true;pilot.portId='station';pilot.account.credits=100000;
  return {world,pilot};
}
function order(f,id,action,fields={}){
  return serviceOrder(f.pilot,{id,action,...fields,expectedShipId:f.pilot.account.activeShipId,
    expectedShipGeneration:f.pilot.account.activeShipGeneration,
    expectedRevision:f.pilot.account.activeRetrofit?.revision??0},f.world);
}

test('every hull offers exactly its class count of retrofit positions, each at its own place',()=>{
  for(const [hullId,cls] of Object.entries(retrofitClass)){
    const offers=retrofitOffers(hullId);
    assert.equal(offers.length,retrofitPositionCounts[cls],hullId+' '+cls);
    assert.deepEqual(offers.map(o=>o.position),offers.map((_,i)=>i+1),hullId);
    assert.equal(new Set(offers.map(o=>o.offset.join(','))).size,offers.length,hullId+' positions are distinct');
    assert.equal(new Set(offers.map(o=>o.mountId)).size,offers.length,hullId+' mount ids are distinct');
  }
  assert.deepEqual(retrofitPositionCounts,{small:1,medium:2,capital:4,cargo:4});
});

test('positions are bought one at a time, in order, each accepts any weapon, and they come off last first',()=>{
  const f=fixture('lantern-standard');
  order(f,1,'installRetrofit',{optionId:'gun-2'});
  assert.equal(f.pilot.account.activeRetrofit,undefined,'position 2 cannot be bought first');
  order(f,2,'installRetrofit',{optionId:'gun'});
  assert.equal(f.pilot.account.activeRetrofit.mountId,'retrofit-lantern-port');
  order(f,3,'installRetrofit',{optionId:'gun-2'});
  const fit=resolvePilotLoadout(f.pilot);
  assert.deepEqual(fit.retrofitMounts.map(m=>m.mountId),['retrofit-lantern-port','retrofit-lantern-2']);
  assert.equal(describeLoadout(f.pilot.loadoutId).id,f.pilot.loadoutId);
  assert.ok(fit.hull.mounts.filter(m=>m.retrofit).length===2);
  order(f,4,'installRetrofit',{optionId:'gun-3'});
  assert.equal(f.pilot.account.activeRetrofit.more.length,1,'a medium ship has two positions only');
  // A weapon on position 2, then the position cannot be removed until the weapon is stored.
  (f.pilot.account.items??=[]).push({id:'w1',template:'hardware',category:'weapon',outfitId:'railgun',name:'Railgun',massKg:0});
  order(f,5,'installRetrofitWeapon',{itemId:'w1',mountId:'retrofit-lantern-2'});
  assert.equal(f.pilot.account.hardwareMounts['retrofit-lantern-2'].itemId,'w1');
  assert.equal(resolvePilotLoadout(f.pilot).installed.find(i=>i.mountId==='retrofit-lantern-2').id,'railgun');
  order(f,6,'removeRetrofit');
  assert.equal(f.pilot.account.activeRetrofit.more.length,1,'occupied position stays');
  order(f,7,'storeItem',{itemId:'w1'});
  order(f,8,'removeRetrofit');
  assert.equal(f.pilot.account.activeRetrofit.more.length,0);
  assert.deepEqual(resolvePilotLoadout(f.pilot).retrofitMounts.map(m=>m.mountId),['retrofit-lantern-port']);
});

test('a weapon fitted on a removed mount returns to the ship locker on load (save version 7 unchanged)',()=>{
  const seat={loadoutId:'meridian-courier@port-flank=railgun',
    account:{items:[{id:'w1',template:'hardware',category:'weapon',outfitId:'railgun'}],hardwareMounts:{'port-flank':{itemId:'w1',mount:'port-flank'}}}};
  assert.equal(describeLoadout(seat.loadoutId),undefined,'the old fit no longer resolves');
  returnRemovedMountWeapons(seat);
  assert.equal(seat.loadoutId,'meridian-courier');
  assert.ok(describeLoadout(seat.loadoutId));
  assert.equal(seat.account.hardwareMounts['port-flank'],undefined,'the mount binding is gone');
  assert.equal(seat.account.items.length,1,'the weapon stays in the account locker');
  // A retrofit record keeps resolving after an unrelated removed mount is dropped.
  const f=fixture('frontier-hauler');order(f,1,'installRetrofit',{optionId:'gun'});
  const retro={loadoutId:f.pilot.loadoutId.replace('@','@flank-aft=railgun,'),account:{...f.pilot.account,hardwareMounts:{'flank-aft':{itemId:'w2',mount:'flank-aft'}}}};
  returnRemovedMountWeapons(retro);
  assert.equal(retro.loadoutId,f.pilot.loadoutId);
  assert.equal(retro.account.hardwareMounts['flank-aft'],undefined);
  assert.ok(flightLoadouts.length>0);
});

// Owner crash 2026-11-28: an unfit-and-sell dropped the second paid position's entry from the fit id but left the record at two positions.
test('a saved seat whose fit lost a paid retrofit position is repaired as an empty frame on load',async()=>{
  const {repairRetrofitRecord}=await import('./sortie-save.mjs');
  const loadoutId='white-star-ranger~rangerNeutronHead~rangerScreen~~regimeMarines_u_m1035~ablativePlating_r1~gateScanner_u_m999~houseDrive_u_m959_th175~~gimbalJets_u_m956_rl170~~massExpansionS@ventral-turret=railgun_r1_fr190,retrofit-white-star-port=gun:frame';
  const seat={loadoutId,account:{activeShipId:'yard-84',activeShipGeneration:0,credits:5,items:[],hardwareMounts:{},
    activeRetrofit:{more:[{mountId:'retrofit-white-star-2',optionId:'gun-2'}],fitId:loadoutId,hullId:'white-star',itemId:null,shipId:'yard-84',mountId:'retrofit-white-star-port',version:1,optionId:'gun',revision:16}}};
  const probe=()=>resolvePilotLoadout({loadoutId:seat.loadoutId,hullId:'white-star',account:seat.account});
  assert.equal(probe(),undefined,'the reported seat does not resolve');
  repairRetrofitRecord(seat);
  assert.ok(probe(),'repaired seat resolves');
  assert.match(seat.loadoutId,/retrofit-white-star-port=gun:frame/);
  assert.match(seat.loadoutId,/retrofit-white-star-2=gun-2:frame/);
  assert.equal(seat.account.activeRetrofit.fitId,seat.loadoutId);
  assert.equal(seat.account.activeRetrofit.more.length,1,'paid position kept');
});

test('a lost paid position that still holds a weapon binding is repaired; the weapon returns to the locker',async()=>{
  const {repairRetrofitRecord}=await import('./sortie-save.mjs');
  // The owner's real seat (2026-11-28) also had a Unique heavy launcher bound to the lost position.
  const loadoutId='white-star-ranger~rangerNeutronHead~rangerScreen~~regimeMarines_u_m1035~ablativePlating_r1~gateScanner_u_m999~houseDrive_u_m959_th175~~gimbalJets_u_m956_rl170~~massExpansionS@ventral-turret=railgun_r1_fr190,retrofit-white-star-port=gun:frame';
  const item={id:'w9',template:'hardware',category:'weapon',outfitId:'heavyLauncher'};
  const seat={loadoutId,account:{activeShipId:'yard-84',activeShipGeneration:0,credits:5,items:[item],
    hardwareMounts:{'retrofit-white-star-2':{mount:'retrofit-white-star-2',itemId:'w9',previousFitId:loadoutId}},
    activeRetrofit:{more:[{mountId:'retrofit-white-star-2',optionId:'gun-2'}],fitId:loadoutId,hullId:'white-star',itemId:null,shipId:'yard-84',mountId:'retrofit-white-star-port',version:1,optionId:'gun',revision:16}}};
  const probe=()=>resolvePilotLoadout({loadoutId:seat.loadoutId,hullId:'white-star',account:seat.account});
  assert.equal(probe(),undefined,'the reported seat does not resolve');
  repairRetrofitRecord(seat);
  assert.ok(probe(),'repaired seat resolves');
  assert.match(seat.loadoutId,/retrofit-white-star-2=gun-2:frame/);
  assert.equal(seat.account.hardwareMounts['retrofit-white-star-2'],undefined,'binding released');
  assert.ok(seat.account.items.some(entry=>entry.id==='w9'),'the weapon stays in the locker');
});
