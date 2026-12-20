// Each fit operation actually fits, for each edge case (owner 2026-12-05): real ports, real dealer stock, the real server handlers
// (serviceOrder and bondedStorageOrder). The checks are on the end state: the mount, the replaced item, credits, locker, ammunition.
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {outfitStock,resolvePilotLoadout} from './flight-content.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {hardwareGrades,hardwareInstance,hardwareInstalled} from './hardware-inventory.mjs';
import {bondedStorageOrder} from './bonded-storage.mjs';
import {storageStatus} from './outfit-storage.mjs';

function seat(loadout,{testMode=false,compact,portId='station'}={}){
  const world=createWorld(portById.get(portId).systemId);world.testMode=testMode;world.targets=[];
  addPilot(world,'c','Captain',loadout);
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId});pilot.account.credits=50000;
  if(compact)pilot.account.patrons={...pilot.account.patrons,compact};
  let id=0,seq=0;
  const order=(action,fields={})=>{pilot.account.receipt='';serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);return pilot.account.receipt;};
  const bonded=(action,itemIds,extra={})=>{const storage=pilot.account.bondedStorage;return bondedStorageOrder(world,pilot,{action,seq:++seq+(storage?.lastSeq??0),revision:storage?.revision??0,itemIds,...extra});};
  const fit=()=>Object.fromEntries(resolvePilotLoadout(pilot).fit.map(m=>[m.mount,m.outfit]));
  const rounds=mount=>resolvePilotLoadout(pilot).fit.find(m=>m.mount===mount)?.rounds;
  const state=()=>({fit:fit(),credits:pilot.account.credits,items:(pilot.account.items??[]).map(item=>item.id).sort(),locker:storageStatus(pilot).usedKg,
    bonded:(pilot.account.bondedStorage?.items??[]).length});
  return {world,pilot,order,bonded,fit,rounds,state};
}
const price=id=>outfitStock.find(entry=>entry.id===id).price;
const grade=id=>hardwareGrades().find(entry=>entry.id===id);

test('buy and install with one free mount: lands in that mount, costs the shown price, nothing else moves',()=>{
  const c=seat('aurora-standard');const before=c.state();
  assert.equal(c.fit()['wing-gun'],undefined,'the wing gun mount starts free');
  assert.match(c.order('buyOutfit',{outfitId:'pulseHead',mountId:'wing-gun'}),/installed for 60 cr/);
  const after=c.state();
  assert.equal(after.fit['wing-gun'],'pulseHead');
  assert.equal(after.fit.keel,before.fit.keel);assert.equal(after.fit.rack,before.fit.rack);
  assert.equal(before.credits-after.credits,price('pulseHead'));
  assert.equal(after.items.length,before.items.length+1,'one new item, bound to the mount');
});

test('buy and install with two free mounts: the chosen mount gets it and the other stays free',()=>{
  const c=seat('aurora-standard');
  c.order('storeFactory',{mountId:'keel'});
  assert.equal(c.fit().keel,undefined);assert.equal(c.fit()['wing-gun'],undefined);
  const before=c.state();
  c.order('buyOutfit',{outfitId:'pulseHead',mountId:'keel'});
  assert.equal(c.fit().keel,'pulseHead');assert.equal(c.fit()['wing-gun'],undefined,'the other free mount is untouched');
  assert.equal(before.credits-c.state().credits,price('pulseHead'));
  assert.deepEqual(c.state().items.filter(id=>before.items.includes(id)),before.items,'the stored factory gun is still in the locker');
});

test('buy and install with no free mount replaces the chosen gun and stores the old one in the locker',()=>{
  const c=seat('meridian-courier');const before=c.state();
  c.order('buyOutfit',{outfitId:'pulseHead',mountId:'chin'});
  const after=c.state();
  assert.equal(after.fit.chin,'pulseHead');assert.equal(after.fit.flank,before.fit.flank,'the other gun stays');
  assert.equal(before.credits-after.credits,price('pulseHead'));
  assert.ok(after.items.includes('factory-ship-c-chin-1'),'the Lumen pulse laser went to the locker: '+after.items);
  assert.ok(after.locker>before.locker,'locker mass rose by the stored gun');
});

test('a launcher bought into a mount arrives with its full magazine',()=>{
  const c=seat('aurora-standard');const before=c.state();
  c.order('buyOutfit',{outfitId:'lightLauncher',mountId:'rack'});
  assert.equal(c.fit().rack,'lightLauncher');
  assert.equal(c.rounds('rack'),13,'a full load of rounds is fitted');
  assert.equal(before.credits-c.state().credits,price('lightLauncher'));
});

test('non-weapons: a drive, a scanner and a mass expansion fit their own slot for the shown price',()=>{
  for(const [id,slot] of [['courierDrive','drive'],['gateScanner','scanner'],['massExpansionS','hold']]){
    const c=seat('meridian-courier');const before=c.state();
    c.order('buyOutfit',{outfitId:id});
    assert.equal(c.fit()[slot],id,id);
    assert.equal(before.credits-c.state().credits,price(id),id+' price');
    assert.equal(c.fit().chin,before.fit.chin,id+' leaves the guns alone');
  }
  const shield=seat('meridian-courier');shield.order('buyOutfit',{outfitId:'escortScreen'});
  assert.equal(shield.fit().utility,'escortScreen');
});

test('install from the locker: a named mount gets the item; with no mount named the empty mount does',()=>{
  for(const named of [true,false]){
    const c=seat('aurora-standard');
    c.order('storeFactory',{mountId:'keel'});
    const stored=c.pilot.account.items.find(item=>item.id==='factory-ship-c-keel-1');assert.ok(stored);
    const before=c.state();
    c.order('fitItem',{itemId:stored.id,...(named&&{mountId:'keel'})});
    // With two empty mounts and none named the server picks the first empty one that fits (keel comes first); named, it is exact.
    assert.equal(c.fit().keel,'pulseHead',named?'named':'unnamed');
    assert.equal(c.fit().rack,before.fit.rack);assert.equal(c.state().credits,before.credits,'fitting from the locker is free');
    assert.ok(hardwareInstalled(c.pilot.account,stored.id),'the stored item is now the fitted one');
  }
});

test('install from the locker into a mount that is in use sends the old gun to the locker and keeps everything',()=>{
  const c=seat('meridian-courier');
  const gun=hardwareInstance(grade('closeEscort'),'g1');c.pilot.account.items=[gun];
  const before=c.state();
  c.order('fitItem',{itemId:'g1',mountId:'flank'});
  const after=c.state();
  assert.match(after.fit.flank,/^closeEscort/);assert.equal(after.fit.chin,'laserHead');
  assert.ok(after.items.includes('g1'),'the new gun is still its own item');
  assert.ok(after.items.some(id=>/^factory-ship-c-flank/.test(id)||id!=='g1'),'the old gun is stored: '+after.items);
  assert.equal(after.credits,before.credits);
});

test('Retrieve and fit from Bonded Storage (docked): the item leaves storage and sits in the mount',()=>{
  const c=seat('aurora-standard');
  const gun=hardwareInstance(grade('closeEscort_u'),'ember');c.pilot.account.items=[gun];
  assert.equal(c.bonded('deposit',['ember']).ok,true);
  assert.equal(c.state().bonded,1);assert.ok(!c.state().items.includes('ember'));
  const r=c.bonded('install',['ember'],{mountId:'wing-gun'});
  assert.equal(r.ok,true,r.reason);
  assert.match(c.fit()['wing-gun'],/^closeEscort_u/);
  assert.equal(c.fit().keel,'pulseHead','other guns stay');
  assert.equal(c.state().bonded,0,'nothing left in storage, nothing duplicated');
  assert.equal(c.state().items.filter(id=>id==='ember').length,1);
});

test('a Unique buys and fits like any gun (test dealer: nothing charged)',()=>{
  const c=seat('meridian-courier',{testMode:true});const before=c.state();
  c.order('buyOutfit',{outfitId:'laserHead_u',mountId:'chin'});
  assert.match(c.fit().chin,/^laserHead_u/);assert.equal(c.state().credits,before.credits);
});

test('a too-heavy item is refused with no change of state',()=>{
  const c=seat('meridian-courier',{testMode:true});
  c.order('buyOutfit',{outfitId:'rangerNeutronHead'}); // too heavy to fit: the test dealer parks it in stored equipment instead
  const stored=c.pilot.account.items.find(item=>item.outfitId==='rangerNeutronHead');assert.ok(stored,'parked in the locker');
  const before=c.state();
  const receipt=c.order('fitItem',{itemId:stored.id,mountId:'chin'});
  assert.ok(receipt.length>0);
  assert.deepEqual(c.state(),before,'refused: '+receipt);
});

test('a permit-locked drive: not sold at this dock; held, it is refused without the compact and fits with it',()=>{
  const held={id:'held',template:'hardware',outfitId:'phaseDrive',baseOutfitId:'phaseDrive',permit:'shadow',rarity:'Unique',name:'Veil phase drive',category:'outfit',tradeable:true};
  const c=seat('meridian-courier',{compact:'shadow'});
  const unsold=c.state();
  assert.match(c.order('buyOutfit',{outfitId:'phaseDrive'}),/unavailable/i);
  assert.deepEqual(c.state(),unsold,'not sold here: nothing changes, nothing charged');
  const without=seat('meridian-courier');without.pilot.account.items=[{...held}];
  const before=without.state();
  assert.match(without.order('fitItem',{itemId:'held'}),/compact/i);
  assert.deepEqual(without.state(),before,'no compact: refused, nothing changes');
  const withCompact=seat('meridian-courier',{compact:'shadow'});withCompact.pilot.account.items=[{...held}];
  withCompact.order('fitItem',{itemId:'held'});
  assert.equal(withCompact.fit().drive,'phaseDrive');
  assert.equal(withCompact.state().credits,50000,'fitting from the locker is free');
});
