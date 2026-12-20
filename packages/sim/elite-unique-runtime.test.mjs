import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,tick} from './flight.mjs';
import {createDrone} from './loadout-swap.mjs';
import {describeLoadout,getFittingOutfit,replacementFit,weapons,retireNavMountId} from './flight-content.mjs';
import {eliteDesign,eliteDesigns,eliteDesignOfItem} from './elite-uniques.mjs';
import {eliteInstance,eliteInstanceForBase,refreshEliteInstance} from './elite-instances.mjs';
import {eliteReady,sanitizeEliteState,startEliteCooldown,stepEliteCooldowns} from './elite-state.mjs';
import {eliteShieldRecoveryFactor,eliteThrustFactor} from './elite-weapon-runtime.mjs';
import {performEliteIntercept} from './point-defense.mjs';
import {strikeContact} from './combat-strike.mjs';
import {secondaryType} from './secondary-select.mjs';

const fitWith=(base,id,mount)=>replacementFit(describeLoadout(base),id,mount);
const dt=1/30;
function rig(id,mount='keel') {
  const world=createWorld('epsilon');
  const fit=fitWith('kestrel-interceptor',id,mount);
  assert.ok(fit,id+' fits a real Kestrel');
  const craft=addPilot(world,'pilot','Pilot',fit.id) ?? world.pilots.get('pilot');
  const pilot=world.pilots.get('pilot') ?? craft;
  Object.assign(pilot,{x:4900,y:0,z:4900,yaw:0,vx:0,vy:0,vz:0});
  const definition=eliteDesign(id);
  const item=eliteInstanceForBase(definition.baseOutfitId,'physical-1');
  pilot.account.items=[item];
  pilot.account.hardwareMounts={[mount]:{itemId:item.id,mount}};
  const weapon=[...fit.weaponGroups.primary,...fit.weaponGroups.secondary].find((row)=>row.mountId===mount);
  const target=Object.assign(createDrone('other','Other',4900,0,5100,100000,12),{
    shield:500,maxShield:500,armor:500,maxArmor:500,hull:100000,maxHull:100000,
  });
  world.targets=[target];
  function hit(profile=weapon,range=200,shot) {
    strikeContact(world,target,pilot.id,profile,range,{},target,pilot.account,undefined,shot);
  }
  return {world,pilot,fit,weapon,target,item,hit};
}

test('all 59 approved designs build exact instances and every Elite weapon has a distinct non-legacy profile',()=>{
  assert.equal(eliteDesigns.length,59);
  assert.equal(new Set(eliteDesigns.map(({id})=>id)).size,59);
  for (const design of eliteDesigns) {
    const item=eliteInstanceForBase(design.baseOutfitId,'check-'+design.id);
    assert.equal(eliteDesignOfItem(item),design);
    assert.equal(eliteDesignOfItem({...item,eliteId:design.baseOutfitId}),undefined);
    assert.deepEqual(refreshEliteInstance(item),item);
    if (design.kind==='auxiliary') {
      assert.ok(Number.isFinite(item.stat));
      assert.equal(item.namedId,undefined);
      continue;
    }
    const base=getFittingOutfit(design.baseOutfitId);
    const profile=getFittingOutfit(item.outfitId);
    assert.ok(Number.isFinite(profile.massKg),design.id);
    if (!profile.weapon) continue;
    const weapon=weapons[profile.weapon];
    assert.equal(weapon.eliteId,design.id);
    assert.equal(weapon.signatureTrait,undefined);
    assert.equal(weapon.ammo,weapons[base.weapon].ammo);
    assert.equal(secondaryType({id:profile.weapon}),secondaryType({id:base.weapon}));
  }
  assert.ok(weapons.laserHead_uWeapon.signatureTrait);
  assert.equal(eliteInstance({id:'bad',rarity:'Unique',template:'hardware',outfitId:'laserHead_r1'}),undefined);
});

test('lawful landed Prism Lock hits suppress shield recharge once across two copies',()=>{
  const {world,pilot,target,weapon,item,hit}=rig('laserHead_e');
  hit();world.tick+=8;hit();
  assert.equal(eliteShieldRecoveryFactor(target),1);
  world.tick+=8;hit();
  assert.equal(eliteShieldRecoveryFactor(target),.5);
  assert.ok(item.eliteCooldownSeconds>0);
  const other={...weapon,mountId:'rack'};
  hit(other);hit(other);hit(other);
  assert.equal(eliteReady(world,pilot,'laserHead_e','rack'),false);
  world.tick+=91;
  assert.equal(eliteShieldRecoveryFactor(target),1);
});

test('charged Anchor Bolt hits derate thrust and account/item cooldowns survive refit and inventory transfer',()=>{
  const {world,pilot,weapon,target,item,hit}=rig('coilgun_e','rack');
  hit(weapon,200,{eliteFullyCharged:true});
  assert.equal(eliteThrustFactor(target),.75);
  assert.ok(item.eliteCooldownSeconds>0);
  const save=JSON.parse(JSON.stringify(pilot.account));
  const restored={loadoutId:pilot.loadoutId,account:sanitizeEliteState(save)};
  assert.equal(eliteReady(world,restored,'coilgun_e','rack'),false);
  const transferable=JSON.parse(JSON.stringify(item));
  const buyer={account:{items:[transferable],hardwareMounts:{rack:{itemId:item.id}}}};
  assert.equal(eliteReady(world,buyer,'coilgun_e','rack'),false);
  delete buyer.account.hardwareMounts;
  stepEliteCooldowns(buyer,60);
  assert.ok(transferable.eliteCooldownSeconds>0);
  stepEliteCooldowns(restored,20);
  assert.equal(eliteReady(world,restored,'coilgun_e','rack'),true);
});

test('Iron Rain retries through the paid intercept path without granting extra ammunition or energy',()=>{
  const {world,pilot,weapon}=rig('defenseMinigun_e','rack');
  const budget={ammo:5},mounted={...weapon,interceptChance:1};
  pilot.capacitor=20;
  const shot=(id,interceptHealth)=>({id,interceptHealth,weaponId:'seeker'});
  let draws=0;
  for (const id of [1,2]) {
    const missile=shot(id,mounted.damage);
    performEliteIntercept(world,pilot,'rack',mounted,missile,budget,1,()=>draws++);
    assert.equal(missile.interceptHealth,0);
  }
  const next=shot(3,mounted.damage*2);
  performEliteIntercept(world,pilot,'rack',mounted,next,budget,1,()=>draws++);
  assert.equal(next.interceptHealth,0);
  assert.equal(draws,4);
  assert.equal(budget.ammo,1);
  assert.equal(pilot.capacitor,16);
  assert.ok(pilot.account.eliteCooldowns.defenseMinigun_e>0);
});

test('existing customized Nial fit ids and the new physical adapter both roundtrip',()=>{
  const stock=describeLoadout('nial-retrofit');
  const before=replacementFit(stock,'laserHead','keel');
  assert.ok(before);
  assert.equal(before.id.includes('humanBridge'),false);
  const equipped=replacementFit(before,'humanBridge_e');
  assert.ok(equipped);
  assert.equal(describeLoadout(equipped.id).fit.filter((part)=>part.mount==='adapter').length,1);
  assert.ok(equipped.fit.some((part)=>part.outfit==='humanBridge_e'));
  assert.equal(describeLoadout(before.id).fit.find((part)=>part.mount==='adapter').outfit,'humanBridge');
});

test('simulator handles an ordinary tick and sanitizes polluted Elite cooldown bounds',()=>{
  const {world,pilot}=rig('laserHead_e');
  assert.ok(startEliteCooldown(world,pilot,'laserHead_e','keel'));
  pilot.account.eliteCooldowns.invalid=1e9;
  pilot.account.eliteCooldowns.laserHead_e=1e9;
  sanitizeEliteState(pilot.account);
  assert.deepEqual(Object.keys(pilot.account.eliteCooldowns),['laserHead_e']);
  assert.ok(pilot.account.eliteCooldowns.laserHead_e<100);
  tick(world,dt);
});

test('the historical v7 nav field stays in its original position after adding an adapter slot',()=>{
  const old='meridian-courier~laserHead~courierScreen~~~~~~~~~~navBeaconLauncher';
  const retired=retireNavMountId(old);
  assert.equal(retired.launcherId,'navBeaconLauncher');
  assert.equal(retired.toScanner,true);
  assert.ok(describeLoadout(retired.loadoutId).installed.some(({id,mountId})=>id==='navBeaconLauncher' && mountId==='scanner'));
});

test('installed transferred auxiliary cooldown decays on an ordinary fit while stored copies remain frozen',()=>{
  const own=eliteInstanceForBase('focus','transferred-focus');
  const stored=eliteInstanceForBase('screen','stored-screen');
  own.eliteCooldownSeconds=2;stored.eliteCooldownSeconds=2;
  const craft={loadoutId:'meridian-courier',account:{items:[own,stored],installedItemId:own.id}};
  stepEliteCooldowns(craft,3);
  assert.equal(own.eliteCooldownSeconds,undefined);
  assert.equal(stored.eliteCooldownSeconds,2);
});
