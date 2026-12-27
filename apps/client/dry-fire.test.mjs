import test from 'node:test';
import assert from 'node:assert/strict';
import {messageAgainSeconds,createDryFire,dryFireDecision,dryFireReasons} from './dry-fire.mjs';

const rail={id:'railgun',name:'Railgun',mountId:'s1',ammo:'sabot',energyCost:0};
const coil={id:'coil',name:'Coilgun',mountId:'s2',ammo:'sabot',energyCost:0};
const charge={id:'accel',name:'Accelerator',mountId:'s3',energyCost:40,chargeSeconds:2};
const cordon={id:'cordon',name:'Cordon',mountId:'s4',ammo:'pointDefenseRounds',pointDefense:true,energyCost:0};
const fit=(...secondary)=>({secondary:secondary[0],weaponGroups:{secondary}});
const down={down:true,wasDown:false,now:10,lastClickAt:-Infinity};

test('empty railgun clicks and names the weapon',()=>{
  const result=dryFireDecision({ammo:0,capacitor:100},fit(rail),down);
  assert.deepEqual(result,{click:true,message:'Railgun empty · buy rounds at an outfitter'});
});

// Only the active secondary type fires (the first fitted by default), so only it can be dry.
test('names the empty active weapon, not the put-away one',()=>{
  const result=dryFireDecision({ammo:0,mountAmmo:{s2:0},capacitor:100},fit(rail,coil),down);
  assert.equal(result.message,'Railgun empty · buy rounds at an outfitter');
  const cycled=dryFireDecision({ammo:0,mountAmmo:{s2:0},capacitor:100,secondaryChoice:{x:'coil'}},{...fit(rail,coil),id:'x'},down);
  assert.equal(cycled.message,'Coilgun empty · buy rounds at an outfitter');
});

test('silent when an active secondary can fire',()=>{
  const twin={...rail,mountId:'s5'};
  assert.equal(dryFireDecision({ammo:0,mountAmmo:{s5:3},capacitor:100},fit(rail,twin),down),null,'same-type mounts fire together');
  assert.equal(dryFireDecision({ammo:5,capacitor:0},fit(rail),down),null);
  // A loaded coilgun does not help while the empty railgun is the active type.
  assert.equal(dryFireDecision({ammo:0,mountAmmo:{s2:3},capacitor:100},fit(rail,coil),down).message,'Railgun empty · buy rounds at an outfitter');
});

test('point defense is ignored',()=>{
  assert.equal(dryFireReasons({ammo:0,capacitor:100},fit(cordon)),null);
  const result=dryFireDecision({ammo:0,mountAmmo:{s4:0},capacitor:100},fit(rail,cordon),down);
  assert.equal(result.message,'Railgun empty · buy rounds at an outfitter');
});

test('charge weapon below its cost reports low capacitor',()=>{
  const result=dryFireDecision({capacitor:10},fit(charge),down);
  assert.equal(result.message,'Low capacitor');
  assert.equal(dryFireDecision({capacitor:40},fit(charge),down),null);
});

test('mixed empty and low capacitor within one active type',()=>{
  const dry={...charge,mountId:'s6'};
  const result=dryFireDecision({ammo:0,capacitor:10},fit(charge,dry),down);
  assert.equal(result.message,'Low capacitor');
  assert.equal(dryFireDecision({ammo:0,capacitor:10},fit(rail,charge),down).message,'Railgun empty · buy rounds at an outfitter');
});

test('no feedback with the trigger up, docked, or no pilot',()=>{
  assert.equal(dryFireDecision({ammo:0},fit(rail),{...down,down:false}),null);
  assert.equal(dryFireDecision({ammo:0,docked:true},fit(rail),down),null);
  assert.equal(dryFireDecision(null,fit(rail),down),null);
});

// Changed: a squeezed trigger with no weapon of that group used to be silent. Unfitting a stock hardpoint now
// leaves it empty, so the pilot is told why nothing fires.
test('an empty secondary or primary group says no weapon is fitted',()=>{
  assert.deepEqual(dryFireDecision({ammo:0},fit(),down),{click:true,message:'No secondary weapon fitted · fit one at an outfitter'});
  const allEmpty={weaponGroups:{primary:[],secondary:[]}};
  assert.equal(dryFireDecision({capacitor:100},allEmpty,down,'primary').message,'No primary weapon fitted · fit one at an outfitter');
  // A fitted primary never clicks, and point defense alone is not an empty secondary.
  assert.equal(dryFireDecision({capacitor:100},{weaponGroups:{primary:[{id:'p',name:'Lumen'}],secondary:[]}},down,'primary'),null);
  assert.equal(dryFireDecision({ammo:0},fit(cordon),down),null);
  const tracker=createDryFire();
  assert.equal(tracker.update({capacitor:100},allEmpty,true,10,'primary').click,true);
  assert.equal(tracker.update({capacitor:100},allEmpty,true,10.2,'primary'),null,'a held trigger repeats no faster than the repeat interval');
});

test('held trigger repeats at most every 0.6 s',()=>{
  const dry=createDryFire(),pilot={ammo:0,capacitor:100},loadout=fit(rail);
  assert.ok(dry.update(pilot,loadout,true,10));
  assert.equal(dry.update(pilot,loadout,true,10.3),null);
  assert.equal(dry.update(pilot,loadout,true,10.59),null);
  assert.ok(dry.update(pilot,loadout,true,10.61));
  assert.equal(dry.update(pilot,loadout,true,11.0),null);
  assert.ok(dry.update(pilot,loadout,true,11.25));
});

test('a new press after release clicks again, but not instantly',()=>{
  const dry=createDryFire(),pilot={ammo:0,capacitor:100},loadout=fit(rail);
  assert.ok(dry.update(pilot,loadout,true,10));
  dry.update(pilot,loadout,false,10.05);
  assert.equal(dry.update(pilot,loadout,true,10.08),null);
  dry.update(pilot,loadout,false,10.1);
  assert.ok(dry.update(pilot,loadout,true,10.3));
});

test('loading rounds mid-hold stops the clicks',()=>{
  const dry=createDryFire(),loadout=fit(rail);
  assert.ok(dry.update({ammo:0,capacitor:100},loadout,true,10));
  assert.equal(dry.update({ammo:4,capacitor:100},loadout,true,11),null);
});

test('the same line shows once and then not for a while; the click goes on, and another reason is told at once',()=>{
  const dry=createDryFire(),loadout=fit(rail),pilot={ammo:0,capacitor:100};
  assert.match(dry.update(pilot,loadout,true,10).message,/Railgun empty/);
  const again=dry.update(pilot,loadout,true,11);assert.equal(again.click,true);assert.equal(again.message,undefined);
  assert.match(dry.update(pilot,fit(coil),true,12).message,/Coilgun empty/);
  assert.match(dry.update(pilot,fit(coil),true,12+messageAgainSeconds).message,/Coilgun empty/);
});
