import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,flightLoadouts,getFittingOutfit,replacementFit,replacementPreview,resolvePilotLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {bondedStorageOrder,bondedStorageView} from './bonded-storage.mjs';
import {hardwareGrades,hardwareInstance,hardwareInstalled} from './hardware-inventory.mjs';
import {eliteInstanceForBase} from './elite-instances.mjs';
import {eliteSystemCapacitorFactor,stepEliteSystemTraits} from './elite-system-traits.mjs';
import {ownedTraits,stepUniqueTraits,traitCapacitorFactor} from './unique-traits.mjs';
import {driveCapability,poweredShieldRecharge} from './outfit-performance.mjs';
import {auxiliaryReactorSlot as auxiliary} from './systems-stock.mjs';
import {storageStatus} from './outfit-storage.mjs';

function seat(loadoutId='omega-fleet'){
  const world=createWorld('epsilon');
  addPilot(world,'captain','Captain',loadoutId);
  const pilot=world.pilots.get('captain');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.account.credits=1000;
  pilot.account.items=[];
  let id=0;
  const order=(action,fields)=>{
    serviceOrder(pilot,{id:++id,action,...fields},world);
    return pilot.account.receipt;
  };
  const bonded=(action,itemId,fields)=>{
    const {lastSeq=0,revision=0}=pilot.account.bondedStorage??{};
    return bondedStorageOrder(world,pilot,{action,seq:lastSeq+1,revision,itemIds:[itemId],...fields});
  };
  return {pilot,world,order,bonded};
}

test('only capital player hulls get an empty auxiliary bay and each takes a reactor upgrade there',()=>{
  const capitals=['omega','omega-hybrid','nova','gquan','octurion','sharlin','shadow-vessel'];
  for(const stock of flightLoadouts){
    const eligible=capitals.includes(stock.hullId);
    assert.equal(stock.hull.mounts.some(m=>m.id===auxiliary),eligible,stock.id);
    assert.ok(stock.installed.some(m=>m.mountId==='reactor'),stock.id+' keeps its stock core');
    assert.ok(!stock.installed.some(m=>m.mountId===auxiliary),stock.id+' starts with an empty auxiliary bay');
    const fit=replacementFit(stock,'fusionReactor',auxiliary);
    assert.equal(Boolean(fit),eligible,stock.id);
    if(!fit)continue;
    assert.equal(fit.drive.reactorAvailableW-stock.drive.reactorAvailableW,3e6);
    assert.equal(fit.drive.essentialW,stock.drive.essentialW);
    assert.equal(fit.massKg-stock.massKg,getFittingOutfit('fusionReactor').massKg);
    assert.equal(describeLoadout(fit.id).installed.find(m=>m.mountId===auxiliary)?.id,'fusionReactor');
  }
});

test('Epsilon dealer charges full price and routes both reactors into the same power budget',()=>{
  const {pilot,order}=seat();
  const factory=resolvePilotLoadout(pilot),outfit=getFittingOutfit('fusionReactor');
  assert.match(order('buyOutfit',{outfitId:outfit.id}),/ installed for 70 cr/);
  const primary=resolvePilotLoadout(pilot),mainItem=pilot.account.hardwareMounts.reactor.itemId;
  assert.equal(primary.drive.reactorAvailableW-factory.drive.reactorAvailableW,outfit.reactorBonusW);
  assert.match(order('fitItem',{itemId:mainItem,mountId:auxiliary}),/compatible free or replaceable mount/);
  assert.equal(pilot.account.hardwareMounts[auxiliary],undefined);
  assert.match(order('buyOutfit',{outfitId:outfit.id,mountId:auxiliary}),/ installed for 70 cr/);
  const both=resolvePilotLoadout(pilot),auxBinding=pilot.account.hardwareMounts[auxiliary];
  assert.equal(pilot.account.credits,1000-2*outfit.price);
  assert.equal(pilot.account.hardwareMounts.reactor.itemId,mainItem);
  assert.notEqual(auxBinding.itemId,mainItem);
  assert.equal(pilot.account.installedItemId,undefined);
  assert.equal(both.massKg-primary.massKg,outfit.massKg);
  assert.equal(both.drive.loadedMassKg-primary.drive.loadedMassKg,outfit.massKg);
  assert.equal(both.drive.reactorAvailableW-primary.drive.reactorAvailableW,outfit.reactorBonusW/2);
  assert.ok(driveCapability(pilot.allocation,both.drive).ratedAcceleration>driveCapability(pilot.allocation,primary.drive).ratedAcceleration);
  assert.ok(poweredShieldRecharge(both,pilot)>poweredShieldRecharge(primary,pilot));
  assert.match(order('storeItem',{itemId:mainItem}),/core system/);
  assert.match(order('storeItem',{itemId:auxBinding.itemId}),/returned to inventory/);
  assert.equal(pilot.loadoutId,primary.id);
  assert.equal(hardwareInstalled(pilot.account,auxBinding.itemId),false);
  assert.equal(storageStatus(pilot).usedKg,outfit.massKg);
});

test('auxiliary reactors can be stored and refitted from Bonded Storage without disturbing the main core',()=>{
  const {pilot,world,order,bonded}=seat();
  const factory=resolvePilotLoadout(pilot);
  assert.match(order('buyOutfit',{outfitId:'fusionReactor',mountId:auxiliary}),/installed/);
  const {itemId}=pilot.account.hardwareMounts[auxiliary];
  const stored=bonded('unfitDeposit',itemId);
  assert.ok(stored.ok,stored.reason);
  assert.equal(pilot.loadoutId,factory.id);
  assert.equal(pilot.account.bondedStorage.items[0].id,itemId);
  // With the same reactor in the main bay the default replacement is already fitted.
  // Bonded Storage must still find the free auxiliary position.
  assert.match(order('buyOutfit',{outfitId:'fusionReactor'}),/installed/);
  const mainItem=pilot.account.hardwareMounts.reactor.itemId;
  assert.equal(bondedStorageView(world,pilot).options[itemId].install.enabled,true);
  const installed=bonded('install',itemId,{mountId:auxiliary});
  assert.ok(installed.ok,installed.reason);
  assert.equal(pilot.account.hardwareMounts.reactor.itemId,mainItem);
  assert.equal(pilot.account.hardwareMounts[auxiliary].itemId,itemId);
  assert.equal(pilot.account.bondedStorage.items.length,0);
});

test('Unique and Elite auxiliary reactors supply their graded watts without activating signatures',()=>{
  const {pilot,world,order}=seat();
  const grade=hardwareGrades().find(outfit=>outfit.id==='houseReactor_u');
  const unique=hardwareInstance(grade,'unique-house');
  const elite=eliteInstanceForBase('fusionReactor','elite-fusion');
  pilot.account.items.push(unique,elite);
  const stock=resolvePilotLoadout(pilot);
  assert.match(order('fitItem',{itemId:unique.id,mountId:auxiliary}),/fitted from inventory/);
  assert.equal(resolvePilotLoadout(pilot).drive.reactorAvailableW-stock.drive.reactorAvailableW,getFittingOutfit(unique.outfitId).reactorBonusW/2);
  assert.ok(!ownedTraits(pilot).includes('houseReactor'));
  assert.match(order('fitItem',{itemId:elite.id,mountId:auxiliary}),/fitted from inventory/);
  assert.equal(resolvePilotLoadout(pilot).drive.reactorAvailableW-stock.drive.reactorAvailableW,getFittingOutfit(elite.outfitId).reactorBonusW/2);
  assert.match(order('fitItem',{itemId:unique.id,mountId:'reactor'}),/fitted from inventory/);
  assert.deepEqual(ownedTraits(pilot),['houseReactor']);
  Object.assign(pilot,{docked:false,power:'balanced',capacitor:20});
  stepEliteSystemTraits(world,pilot,1/30);
  pilot.power='weapons';
  stepEliteSystemTraits(world,pilot,1/30);
  assert.equal(eliteSystemCapacitorFactor(pilot),1);
});

test('illegal or overweight auxiliary orders leave fitting and credits unchanged',()=>{
  const {pilot,order}=seat();
  const fit=resolvePilotLoadout(pilot),credits=pilot.account.credits;
  assert.match(replacementPreview(fit,'omegaFactoryReactor',true,auxiliary).limits.join(' '),/requires a reactor upgrade/);
  assert.equal(replacementFit(fit,'surveyLance',auxiliary),undefined);
  assert.equal(replacementFit(fit,'fusionReactor','auxiliary'),undefined);
  const crystal=hardwareInstance(getFittingOutfit('crystalReactor'),'restricted-core');
  pilot.account.items.push(crystal);
  assert.match(order('fitItem',{itemId:crystal.id,mountId:auxiliary}),/compact .* required/);
  assert.equal(pilot.loadoutId,fit.id);
  assert.equal(pilot.account.credits,credits);

  let packed=replacementFit(describeLoadout('nova-fleet'),'sheathShield');
  for(const mount of packed.hull.mounts.filter(m=>m.offset))packed=replacementFit(packed,'heavyLauncher',mount.id);
  for(const id of ['regimePlating','phaseDrive','regimeMarines','listeningArray','gimbalJets','houseReactor_e'])
    packed=replacementFit(packed,id);
  const forecast=replacementPreview(packed,'fusionReactor',true,auxiliary);
  assert.equal(forecast.fit,undefined);
  assert.match(forecast.limits.join(' '),/Mass exceeds capacity/);
  const nova=seat(packed.id);
  assert.match(nova.order('buyOutfit',{outfitId:'fusionReactor',mountId:auxiliary}),/cannot replace a compatible installed mount/);
  assert.equal(nova.pilot.account.credits,1000);
  assert.equal(nova.pilot.loadoutId,packed.id);
});

test('moving a Unique reactor to its auxiliary bay ends its active main-reactor perk',()=>{
  const {pilot,world,order}=seat();
  const fusion=hardwareInstance(hardwareGrades().find(outfit=>outfit.id==='fusionReactor_u'),'night-bus');
  const shield=hardwareInstance(hardwareGrades().find(outfit=>outfit.id==='courierScreen_u'),'last-ferry');
  pilot.account.items.push(fusion,shield);
  assert.match(order('fitItem',{itemId:fusion.id}),/fitted from inventory/);
  assert.match(order('fitItem',{itemId:shield.id}),/fitted from inventory/);
  Object.assign(pilot,{docked:false,capacitor:0,weaponPower:.3});
  stepUniqueTraits(world,pilot,1/30);
  assert.ok(traitCapacitorFactor(pilot)>1);
  pilot.docked=true;
  assert.match(order('buyOutfit',{outfitId:'fusionReactor'}),/installed/);
  assert.match(order('fitItem',{itemId:fusion.id,mountId:auxiliary}),/fitted from inventory/);
  pilot.docked=false;
  stepUniqueTraits(world,pilot,1/30);
  assert.deepEqual(ownedTraits(pilot),['courierScreen']);
  assert.equal(traitCapacitorFactor(pilot),1);
});
