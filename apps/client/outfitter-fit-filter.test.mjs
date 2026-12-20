import test from 'node:test';
import assert from 'node:assert/strict';
import {describeLoadout,outfitStock,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {compatibleWithOutfitterSlot} from './outfitter-fit-filter.mjs';

const fit=describeLoadout('meridian-courier');
const pilot={loadoutId:'meridian-courier',account:{items:[],hardwareMounts:{}}};
const item=id=>({...outfitStock.find(entry=>entry.id===id),id});

test('outfitter mount filter accepts a weapon for any weapon mount, and no weapon for an internal slot',()=>{
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('pulseHead'),'chin'),true);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('pulseHead'),'flank'),true);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('pulseHead'),'drive'),false);
});

// Owner report 2026-11-27: the Meridian's retrofit hardpoint showed "No dealer stock fits the selected slot" in Test mode.
test('every Dealer weapon fits every weapon mount of the Meridian and of each retrofit frame',()=>{
  const weapons=outfitStock.filter(entry=>entry.weapon);
  assert.ok(weapons.length>=8);
  for(const id of ['meridian-courier','meridian-courier@retrofit-port=primary-gun:frame-primary','meridian-courier@retrofit-port=gun:frame','meridian-courier@retrofit-port=rack:frame-rack']){
    const loadout=describeLoadout(id);
    const mounts=loadout.hull.mounts.filter(mount=>Array.isArray(mount.offset));
    assert.ok(mounts.length>=2,id);
    // Mass, the fitting budget and power are the only limits left: a refusal must be the mass check, never the mount.
    for(const mount of mounts)for(const weapon of weapons){
      const preview=replacementPreview(loadout,weapon.id,true,mount.id);
      assert.ok(preview.fit||preview.limits.every(limit=>/^Mass exceeds capacity/.test(limit)),id+' '+mount.id+' '+weapon.id+' '+preview.limits);
      if(preview.fit&&!preview.installed)assert.equal(compatibleWithOutfitterSlot(loadout,pilot,weapon,mount.id),true,id+' '+mount.id+' '+weapon.id);
    }
    // The light weapons fit everywhere.
    for(const mount of mounts)for(const weaponId of ['laserHead','pulseHead','railgun','lightLauncher','defenseLaser','defenseMinigun']){
      if(replacementPreview(loadout,weaponId,true,mount.id).installed)continue; // already fitted there
      assert.equal(compatibleWithOutfitterSlot(loadout,pilot,item(weaponId),mount.id),true,id+' '+mount.id+' '+weaponId);
    }
  }
});

test('outfitter mount filter uses sim default-mount projection for shield and drive slots',()=>{
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('compactScreen'),'utility'),true);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('compactScreen'),'drive'),false);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('courierDrive'),'drive'),true);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('courierDrive'),'utility'),false);
});

test('auxiliary interface filter keeps only loose auxiliary-compatible personal outfits',()=>{
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,{id:'stored-weapon',category:'weapon'},'auxiliary'),true);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,{id:'mounted-weapon',category:'weapon',outfitId:'laserHead'},'auxiliary'),false);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,{id:'dealer-aux',category:'auxiliary'},'auxiliary'),true);
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('courierDrive'),'auxiliary'),false);
  // Owner report 2026-11-27: the Auxiliary slot listed the Lumen pulse laser from Dealer stock.
  assert.equal(compatibleWithOutfitterSlot(fit,pilot,item('pulseHead'),'auxiliary'),false,'a Dealer weapon is not an auxiliary component');
  assert.equal(compatibleWithOutfitterSlot(fit,{...pilot,account:{...pilot.account,installedItemId:'installed-aux'}},{id:'installed-aux',category:'weapon'},'auxiliary'),false);
});

// Owner report (2026-11-26): Meridian with a hardpoint retrofit, Test mode, Gorash 2260. Clicking the Drive mount showed
// nothing: the Ship locker was open (nothing owned fits), and a category left over from earlier hid the Dealer's drives.
import {retrofitLoadoutId} from '../../packages/sim/flight-content.mjs';
import {dealerOutfits,testHangar} from '../../packages/sim/ship-shop.mjs';
import {lockerItems,slotAmmo,slotChoiceView} from './outfitter-fit-filter.mjs';
import {ammunition,replacementFit} from '../../packages/sim/flight-content.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';

test('with the owner\u2019s retrofit setup the Dealer lists every drive for the drive slot, beside the installed factory drive',()=>{
  const id=retrofitLoadoutId('meridian-courier','frame-primary','primary-gun','retrofit-port');
  const retro=describeLoadout(id);
  const owner={loadoutId:id,hullId:'meridian',portId:'gorash-port',account:{items:[],hardwareMounts:{},patrons:{}}};
  assert.equal(retro.installed.find(entry=>entry.mountId==='drive').id,'meridianFactoryDrive','the drive slot starts with the factory drive');
  const stock=dealerOutfits(owner,testHangar({}).hangar,'gorash');
  const drives=stock.filter(entry=>compatibleWithOutfitterSlot(retro,owner,entry,'drive'));
  assert.equal(drives.length,11,'courier, house and phase drives with their grades');
  for(const family of ['courierDrive','houseDrive','phaseDrive'])assert.ok(drives.some(entry=>entry.id===family),family);
  assert.ok(drives.every(entry=>entry.category==='drive'));
  assert.ok(!drives.some(entry=>entry.id==='meridianFactoryDrive'),'the installed part is not offered again');
  assert.ok(!stock.some(entry=>/^kestrelFactory/.test(entry.id)),'no other hull\u2019s factory parts');
});

test('choosing a slot opens the Dealer for an empty slot and drops a leftover category',()=>{
  const selection={mountFilter:undefined,category:'primary',source:'ship'};
  assert.deepEqual(slotChoiceView(selection,'scanner',{kind:'empty'}),{mountFilter:'scanner',category:'all',source:'dealer'});
  assert.deepEqual(slotChoiceView(selection,'drive',{kind:'core',enabled:false}),{mountFilter:'drive',category:'all',source:'fitted'});
  assert.deepEqual(slotChoiceView({...selection,mountFilter:'drive'},'drive',{kind:'core'}),{mountFilter:undefined,category:'all',source:'ship'},'choosing it again clears the filter');
});

test('an ammo mount opens only its own rounds, including The Long Night, while energy opens Fitted',()=>{
  for(const id of ['heavyLauncher','heavyLauncher_u','railgun','lightLauncher']){
    const ship=replacementFit(describeLoadout('kestrel-interceptor'),id);
    const gun=ship.secondary,slot=gun.mountId;
    assert.ok(gun.ammo);
    if(id==='heavyLauncher_u')assert.equal(gun.ammo,'heavyMissile');
    assert.deepEqual(slotChoiceView({source:'ship',category:'drive'},slot,{kind:'item'},ship),{mountFilter:slot,category:'ammunition',source:'dealer'});
    assert.deepEqual(Object.values(ammunition).filter(round=>compatibleWithOutfitterSlot(ship,pilot,round,slot)).map(round=>round.id),[gun.ammo]);
    assert.equal(slotAmmo(ship,ship.primary.mountId),undefined);
    assert.equal(slotChoiceView({},ship.primary.mountId,{kind:'factory'},ship).source,'fitted');
  }
});

test('locker hides exact active, auxiliary and parked instances and restores them when unfitted',()=>{
  const grade=hardwareGrades().find(entry=>entry.id==='heavyLauncher_u');
  const items=['active','spare','parked'].map(id=>hardwareInstance(grade,id));
  items.push({id:'aux'},{id:'parked-aux'});
  const account={items,hardwareMounts:{rack:{itemId:'active'}},installedItemId:'aux',parkedShips:[{hardwareMounts:{rack:{itemId:'parked'}},installedItemId:'parked-aux'}]};
  const options=Object.fromEntries(items.map(item=>[item.id,{source:'ship'}]));
  assert.deepEqual(lockerItems(account,options).map(item=>item.id),['spare']);
  account.hardwareMounts={};delete account.installedItemId;
  assert.deepEqual(lockerItems(account,options).map(item=>item.id),['active','spare','aux']);
});

// Owner report 2026-11-28: an upgraded Meridian (heavy shield, reactor, drive, about 195 kg free) saw "No dealer stock fits the selected
// slot" on its retrofit mount, because every Dealer weapon (lightest 300 kg) was over the mass budget and the filter hid them all.
// Earlier tests only used stock ships with about 685 kg free. A slot lists everything that fits the MOUNT; the card explains the mass.
test('an upgraded ship short on fitting mass still lists every Dealer weapon for its retrofit mount, with the mass reason',()=>{
  let heavy=describeLoadout(retrofitLoadoutId('meridian-courier','frame-primary','primary-gun','retrofit-port'));
  const mountId=heavy.retrofitMount.mountId;
  for(const kind of ['shield','reactor','drive','armor']){
    for(const candidate of outfitStock.filter(entry=>entry.category===kind).sort((a,b)=>b.massKg-a.massKg)){
      const preview=replacementPreview(heavy,candidate.id,true);if(preview.fit){heavy=preview.fit;break;}
    }
  }
  const owner={loadoutId:heavy.id,account:{items:[],hardwareMounts:{}}};
  const weapons=outfitStock.filter(entry=>entry.category==='weapon');
  assert.ok(weapons.some(weapon=>!replacementPreview(heavy,weapon.id,true,mountId).fit),'the upgraded ship really is short on mass for some weapon');
  assert.equal(weapons.filter(weapon=>compatibleWithOutfitterSlot(heavy,owner,{...weapon},mountId)).length,weapons.length,'every Dealer weapon is listed');
  const blocked=weapons.map(weapon=>replacementPreview(heavy,weapon.id,true,mountId)).find(preview=>!preview.fit);
  assert.match(blocked.limits.join(' '),/Mass exceeds capacity by [\d,.]+ kg/,'the card gets the kg to free up');
});
