import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {allItems} from './systems-stock.mjs';
import {hardwareGrades,hardwareInstance,hardwareInstalled} from './hardware-inventory.mjs';
import {addPilot,createWorld} from './flight.mjs';
import {serviceOrder,portById} from './port-services.mjs';
import {weapons,ammunition,describeLoadout,flightLoadouts,replacementFit} from './flight-content.mjs';
import {qualityGrades} from './hardware-quality.mjs';
import {applyHit} from './flight-combat.mjs';

function artwork(path){
  assert.match(path,/^outfit-art\/[\w-]+\.(webp|png|jpe?g)$/);
  return readFileSync(new URL('../../apps/client/public/'+path,import.meta.url));
}

test('factory fitting and ammunition requirements leave every retail item usable',()=>{
  for(const item of allItems){
    if(item.category==='auxiliary')continue;
    if(item.category==='ammunition'){
      // Nav beacons (hyperspace-beacons.mjs) are the one ammunition no weapon fires: the nav beacon launcher launches them.
      assert.ok(Object.values(weapons).some(w=>w.ammo===item.id) || (item.id==='navBeacon' && allItems.some(other=>other.navBeacons)),item.id);
      continue;
    }
    assert.ok(flightLoadouts.some(f=>f.installed.some(m=>m.id===item.id)||replacementFit(f,item.id)),item.id);
  }
});

test('the particle lance has a sustained armor role and the pulse cannon retains its shield role',()=>{
  function layerRate(weapon,layer){
    const target={shield:0,armor:0,hull:0,[layer]:1000};
    applyHit(target,weapon,150);
    return (1000-target[layer])/weapon.cooldown;
  }
  assert.ok(layerRate(weapons.lance,'armor')>layerRate(weapons.pulse,'armor')*1.1);
  assert.ok(layerRate(weapons.pulse,'shield')>layerRate(weapons.lance,'shield')*1.5);
  assert.ok(weapons.lance.energyCost>weapons.pulse.energyCost);
});

test('even the lowest Rare transit drive improves powered cruise speed by at least five percent over its standard counterpart',()=>{
  for(const id of ['houseDrive','courierDrive']){
    const ship=flightLoadouts.find(f=>replacementFit(f,id));
    const base=replacementFit(ship,id),rare=replacementFit(ship,id+'_r1');
    assert.ok(rare.drive.driveSupportedSpeedMps/base.drive.driveSupportedSpeedMps>=1.05,id);
    assert.equal(base.jumpHops,rare.jumpHops);
  }
});

test('every outfit and round names its origin, loads its art and resolves its mechanical references',()=>{
  for(const item of allItems){
    assert.ok(item.name && item.faction && item.description,item.id);
    assert.ok(artwork(item.art).length>100,item.id);
    if(item.quality){
      assert.ok(item.uniqueDescription,item.id);
      assert.ok(!artwork(item.uniqueArt).equals(artwork(item.art)),item.id);
    }
    if(item.weapon){
      assert.ok(weapons[item.weapon],item.id);
      if(weapons[item.weapon].ammo)assert.ok(ammunition[weapons[item.weapon].ammo],item.id);
    }
    for(const port of item.ports ?? []) assert.ok(portById.has(port) || ['vorlon_homeworld-port','zhadum-port'].includes(port),port);
    if(item.permit)assert.equal(hardwareGrades().some(entry=>entry.baseOutfitId===item.id),false);
  }
});

test('a new shield uses only supplied quality settings and retains the same art for rare rolls',()=>{
  const sample={id:'testScreen',name:'Sample screen',shield:42,art:'outfit-art/example.webp',quality:{
    property:'shield',label:'Shield capacity',unit:' HP',rareBonuses:[2,4,7],uniqueBonus:12,uniqueName:'Sample flagship screen'}};
  assert.deepEqual(qualityGrades(sample).map(entry=>entry.shield),[42,44,46,49,54]);
  assert.equal(qualityGrades(sample)[3].art,sample.art);
});

test('all randomized hardware can fly, their Rare rolls vary and every signature is better',()=>{
  const pool=hardwareGrades(),regular=pool.filter(item=>!item.qualityIndex);
  for(const base of regular){
    const grades=pool.filter(item=>item.baseOutfitId===base.id);
    assert.equal(grades.length,5,base.id);
    assert.ok(grades[4].stat>Math.max(...grades.slice(1,4).map(item=>item.stat)));
    for(const grade of grades.slice(1))assert.ok(flightLoadouts.some(fit=>replacementFit(fit,grade.id)),grade.id);
  }
});

test('bought and recovered equipment keeps custody across swaps, removal, reinstall and a parked hull',()=>{
  const world=createWorld();addPilot(world,'pilot','Test Pilot');
  const p=world.pilots.get('pilot');Object.assign(p,{docked:true,portId:'station'});
  const a=p.account;a.credits=3000;
  let id=0;
  const order=(action,fields)=>serviceOrder(p,{id:++id,action,...fields},world);
  order('buyOutfit',{outfitId:'courierDrive'});
  const regular=a.items.find(i=>i.outfitId==='courierDrive');
  assert.ok(hardwareInstalled(a,regular.id));
  const rare=hardwareInstance(hardwareGrades().find(i=>i.id==='courierDrive_r2'),'mission-grade');
  a.items.push(rare);
  order('fitItem',{itemId:rare.id});assert.ok(hardwareInstalled(a,rare.id));assert.ok(!hardwareInstalled(a,regular.id));
  assert.equal(describeLoadout(p.loadoutId).drive.driveSupportedSpeedMps,describeLoadout('meridian-courier').drive.driveSupportedSpeedMps*rare.stat);
  order('buyFleetHull',{hullId:'frontier'});const parked=a.parkedShips[0].id;
  order('switchHull',{shipId:parked});assert.ok(hardwareInstalled(a,rare.id));
  order('storeItem',{itemId:rare.id});assert.ok(hardwareInstalled(a,rare.id));
  assert.match(a.receipt,/Switch to the ship carrying this fitted equipment/i);
  const fittedShip=a.parkedShips.find(ship=>ship.hardwareMounts&&Object.values(ship.hardwareMounts).some(binding=>binding.itemId===rare.id));
  assert.ok(fittedShip);order('switchHull',{shipId:fittedShip.id});
  // The drive is a core system: it cannot be unfitted to nothing, only replaced (the replaced part becomes loose).
  order('storeItem',{itemId:rare.id});assert.ok(hardwareInstalled(a,rare.id));assert.match(a.receipt,/core system/);
  order('fitItem',{itemId:regular.id});assert.ok(hardwareInstalled(a,regular.id));assert.ok(!hardwareInstalled(a,rare.id));
  order('fitItem',{itemId:rare.id});assert.ok(hardwareInstalled(a,rare.id));assert.ok(!hardwareInstalled(a,regular.id));
  assert.equal(a.items.filter(i=>i.id===rare.id).length,1);
});
