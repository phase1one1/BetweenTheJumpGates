import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,flightLoadouts,getFittingOutfit,resolvePilotLoadout,weapons} from './flight-content.mjs';
import equipment from './flight-equipment.json' with {type:'json'};
import catalog from './outfit-catalog.json' with {type:'json'};
import {serviceOrder} from './port-services.mjs';
import {mountMagazine} from './mount-controls.mjs';

// Owner 2026-12-03: every missile launcher holds 25 % more rounds (rounded to the nearest whole round, half up).
const grow=old=>Math.round(old*1.25+1e-9);
const fleetRacks=new Map(Object.entries(equipment.outfits).filter(([id,outfit])=>
  id.startsWith('fleet-'+outfit.factoryHull+'-') && weapons[outfit.weapon]?.primitive==='guided_projectile'));
test('launcher magazines are the old capacity plus a quarter, and graded racks scale from the new base',()=>{
  const oldCapacity={lightLauncher:10,mediumLauncher:6,heavyLauncher:3,missileRack:6};
  const expected={lightLauncher:13,mediumLauncher:8,heavyLauncher:4,missileRack:8};
  for(const [id,old] of Object.entries(oldCapacity)){
    assert.equal(getFittingOutfit(id).magazine,expected[id],id);
    assert.equal(grow(old),expected[id],id+' follows the rule');
  }
  // Fleet factory racks use the authored battery counts checked below.
  for(const [id,outfit] of Object.entries({...catalog,...equipment.outfits})){
    if(fleetRacks.has(id))continue;
    if(weapons[outfit.weapon]?.primitive==='guided_projectile'&&outfit.magazine&&oldCapacity[id]===undefined&&!/_(r\d|u)|_e$/.test(id))
      assert.fail(id+' is a missile launcher missing from the capacity table');
  }
  // A Rare "deep rack" launcher scales from the new base, not from the old one and not twice.
  const base=getFittingOutfit('lightLauncher').magazine,deep=getFittingOutfit('lightLauncher_r1_mg100');
  assert.ok(deep,'boosted launcher resolves');
  assert.equal(deep.magazine,Math.max(base+1,Math.round(base*1.1)));
  assert.equal(getFittingOutfit('lightLauncher_r1').magazine,base,'a plain grade keeps the base magazine');
});

test('fleet factory missile mounts carry the player capacity for their ship role',()=>{
  const expected={
    'psi-starfury':[6],olympus:[12],artemis:[12,12],hyperion:[14,14],omega:[16,16],'omega-hybrid':[16,16],
    thentus:[12,12],dagkar:[20,20],tloth:[14,14],gquan:[16,16],maximus:[12,12],vorchan:[22],octurion:[16,16],
  };
  const fitted=new Set(),actual={};
  for(const {id} of flightLoadouts.filter(loadout=>loadout.id.endsWith('-fleet'))){
    const fit=describeLoadout(id);
    const racks=fit.fit.filter(part=>fleetRacks.has(part.outfit));
    if(!racks.length)continue;
    actual[fit.hullId]=racks.map(({mount,outfit,rounds})=>{
      const {magazine}=fleetRacks.get(outfit);
      assert.equal(getFittingOutfit(outfit).magazine,magazine,outfit+' fitting capacity');
      assert.equal(rounds,magazine,id+' '+mount+' starts full');
      fitted.add(outfit);
      return rounds;
    });
  }
  assert.deepEqual(actual,expected);
  assert.deepEqual(fitted,new Set(fleetRacks.keys()),'every factory rack is covered');
});

test('stock hulls start with the new full rack and a version 7 save keeps its rounds until resupply',()=>{
  const world=createWorld('epsilon');world.testMode=true;
  const fitId=equipment.loadouts.find(l=>l.fit?.some(item=>item.outfit==='missileRack')).id;
  addPilot(world,'c','Captain',fitId);
  const pilot=world.pilots.get('c');
  let fit=resolvePilotLoadout(pilot),rack=fit.weaponGroups.secondary.find(w=>w.id==='seeker');
  assert.equal(rack.rounds,8);
  assert.equal(mountMagazine(pilot,fit,rack),8,'a new ship starts with a full rack');
  // An older save: six rounds stored, which was a full rack.
  pilot.docked=true;pilot.portId='station';pilot.account.credits=1000;
  if(fit.secondary?.mountId===rack.mountId)pilot.ammo=6;else (pilot.mountAmmo??={})[rack.mountId]=6;
  fit=resolvePilotLoadout(pilot);
  assert.equal(mountMagazine(pilot,fit,rack),6,'no free refill on load');
  const order=(id,fields)=>serviceOrder(pilot,{id,action:'rearm',...fields,expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  order(1,{});
  fit=resolvePilotLoadout(pilot);
  assert.equal(mountMagazine(pilot,fit,fit.weaponGroups.secondary.find(w=>w.id==='seeker')),8,'resupply fills to the new cap');
});

test('a Vorchan with eleven loaded rounds pays only for the eleven new positions',()=>{
  const world=createWorld('epsilon');
  addPilot(world,'c','Captain','vorchan-fleet');
  const pilot=world.pilots.get('c'),fit=resolvePilotLoadout(pilot),rack=fit.secondary;
  assert.equal(mountMagazine(pilot,fit,rack),22,'fresh factory fit');
  pilot.ammo=11;pilot.docked=true;pilot.portId='station';
  pilot.account.credits=1000;
  serviceOrder(pilot,{id:1,action:'rearm',mountId:rack.mountId,quantity:12},world);
  assert.equal(pilot.ammo,11,'an order cannot overfill the new magazine');
  assert.equal(pilot.account.credits,1000);
  serviceOrder(pilot,{id:2,action:'rearm',mountId:rack.mountId},world);
  assert.equal(pilot.ammo,22);
  assert.equal(pilot.account.credits,1000-11*equipment.ammunition.mediumMissile.price);
});
