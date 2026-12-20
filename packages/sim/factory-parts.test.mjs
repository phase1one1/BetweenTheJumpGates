import assert from 'node:assert/strict';
import test from 'node:test';
import equipment from './flight-equipment.json' with {type:'json'};
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,factoryOutfits,fitLoadout,flightLoadouts,getFittingOutfit,resolvePilotLoadout,retrofitLoadoutId} from './flight-content.mjs';
import {coreSlots,factoryPartId,isFactoryPart} from './factory-parts.mjs';
import {serviceOrder} from './port-services.mjs';
import {hardwareInstalled} from './hardware-inventory.mjs';
import {dealerOutfits,testHangar} from './ship-shop.mjs';
import {outfitResaleQuote} from './bonded-storage.mjs';
import {storageStatus} from './outfit-storage.mjs';
import {hyperLaneOfFit,hyperRatingOfFit,noTraits,transitSeconds} from './hyperspace.mjs';
import {lockRangeOf} from './hyperspace-lane.mjs';

const hullsWithLoadouts=[...new Set(flightLoadouts.map(fit=>fit.hullId))];
const stripFactory=fit=>fitLoadout({...fit,fit:fit.fit.filter(entry=>!isFactoryPart(getFittingOutfit(entry.outfit)))});

test('every hull with a factory loadout gets a generated drive, reactor and thrusters, and starts with them fitted',()=>{
  assert.deepEqual([...coreSlots],['drive','reactor','thrusters']);
  assert.ok(hullsWithLoadouts.length>=12);
  for(const hullId of hullsWithLoadouts){
    for(const slot of coreSlots){
      const id=factoryPartId(hullId,slot),part=getFittingOutfit(id);
      assert.ok(part,id+' exists');
      assert.equal(part.factory,true);assert.equal(part.factoryHull,hullId);assert.equal(part.category,slot);assert.equal(part.socket,slot);
      assert.equal(part.massKg,0,id+' is part of the hull dry mass');
      assert.ok(equipment.outfits[id],id+' is a real catalog outfit');
      assert.ok(factoryOutfits.some(item=>item.id===id),id+' is in the factory outfit list');
    }
    for(const fit of flightLoadouts.filter(entry=>entry.hullId===hullId)){
      for(const slot of coreSlots)assert.equal(fit.installed.find(item=>item.mountId===slot)?.id,factoryPartId(hullId,slot),fit.id+' '+slot);
    }
  }
  const meridian=['Drive','Reactor','Thrusters'].map(kind=>getFittingOutfit('meridianFactory'+kind).name);
  assert.deepEqual(meridian,['Meridian factory drive','Meridian factory reactor','Meridian factory thrusters']);
  const drive=getFittingOutfit('meridianFactoryDrive');
  assert.equal(drive.hyperRating,1);assert.equal(drive.hyperTraits,undefined);assert.equal(drive.thrustMultiplier,1);assert.equal(drive.speedMultiplier,1);
  assert.equal(getFittingOutfit('meridianFactoryReactor').reactorBonusW,0);
  assert.equal(getFittingOutfit('meridianFactoryThrusters').turnBonusPercent,0);
  // No hull is built with a scanner, so none is generated and the slot stays optional.
  assert.equal(getFittingOutfit('meridianFactoryScanner'),undefined);
  assert.equal(describeLoadout('meridian-courier').installed.some(item=>item.mountId==='scanner'),false);
  // Listed so a reviewer can see the whole set.
  const ids=factoryOutfits.filter(item=>item.factory).map(item=>item.id);
  assert.equal(ids.length,hullsWithLoadouts.length*3);
  assert.ok(ids.includes('kestrelFactoryDrive')&&ids.includes('skySerpentFactoryThrusters')&&ids.includes('whiteStarFactoryReactor'));
});

test('balance: a ship with its factory parts behaves exactly as the same ship without them',()=>{
  for(const fit of flightLoadouts){
    const before=stripFactory(fit);
    assert.equal(fit.massKg,before.massKg,fit.id+' fitted mass');
    assert.deepEqual(fit.drive,before.drive,fit.id+' speed, thrust, reactor and handling');
    for(const key of ['shield','recharge','armor','scanHops','scanLimit','jumpHops','marineBonusPoints'])assert.equal(fit[key],before[key],fit.id+' '+key);
    assert.deepEqual(fit.weaponGroups,before.weaponGroups,fit.id+' weapons');
    assert.equal(hyperRatingOfFit(fit),hyperRatingOfFit(before),fit.id+' hyper rating');
    assert.deepEqual(hyperLaneOfFit(fit),hyperLaneOfFit(before),fit.id+' lock range and traits');
    for(const lengthMilli of [4000,9000,20000,57000])
      assert.equal(transitSeconds(lengthMilli,hyperRatingOfFit(fit)),transitSeconds(lengthMilli,hyperRatingOfFit(before)),fit.id+' transit '+lengthMilli);
  }
  const meridian=describeLoadout('meridian-courier');
  assert.equal(meridian.drive.driveSupportedSpeedMps,390.625,'Meridian speed is the hull 250 m/s times the 1.25 powered factor and the 1.25 speed increase');
  assert.equal(meridian.drive.driveRatedThrustN,20500000*1.25);
  assert.equal(meridian.drive.reactorAvailableW,30000000);
  assert.equal(meridian.massKg,1365);
  assert.equal(hyperLaneOfFit(meridian).range,1200,'factory lock range 1,200 m');
  assert.equal(hyperLaneOfFit(meridian).range,lockRangeOf());
  assert.deepEqual(hyperLaneOfFit(meridian).traits,noTraits,'no hyper traits');
  assert.equal(hyperRatingOfFit(meridian),Math.sqrt(250/250)*1,'rating 1.0 times the Meridian trim');
});

test('a factory part built for another hull is refused with a reason',()=>{
  const kestrel=describeLoadout('kestrel-interceptor');
  assert.throws(()=>fitLoadout({...kestrel,fit:[...kestrel.fit.filter(entry=>entry.mount!=='drive'),{mount:'drive',outfit:'meridianFactoryDrive'}]}),/belongs to another hull/);
});

// ---- the owner's setup: Meridian, hardpoint retrofit installed, Test mode, Gorash 2260 ----------------------------

function ownerSetup(){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain','meridian-courier');
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  order('installRetrofit',{optionId:'gun'});
  return {world,pilot,order};
}
const installedAt=(pilot,mount)=>resolvePilotLoadout(pilot).installed.find(item=>item.mountId===mount);

test('a new pilot with the retrofit has the factory drive, reactor and thrusters fitted',()=>{
  const {pilot}=ownerSetup();
  assert.ok(pilot.account.activeRetrofit,'retrofit installed');
  assert.equal(installedAt(pilot,'drive').id,'meridianFactoryDrive');
  assert.equal(installedAt(pilot,'reactor').id,'meridianFactoryReactor');
  assert.equal(installedAt(pilot,'thrusters').id,'meridianFactoryThrusters');
});

test('replacing the drive puts the factory drive in the locker, and refitting it puts the replacement back, with no copies',()=>{
  const {pilot,order}=ownerSetup();
  const factoryCount=()=>(pilot.account.items??[]).filter(item=>item.outfitId==='meridianFactoryDrive').length+(installedAt(pilot,'drive').id==='meridianFactoryDrive'&&!pilot.account.hardwareMounts?.drive?1:0);
  assert.equal(factoryCount(),1);
  order('buyOutfit',{outfitId:'courierDrive'});
  assert.equal(installedAt(pilot,'drive').id,'courierDrive');
  const stored=pilot.account.items.find(item=>item.outfitId==='meridianFactoryDrive');
  assert.ok(stored,'the replaced factory drive is in the ship locker');
  assert.equal(stored.factoryIssue,true);assert.equal(stored.name,'Meridian factory drive');
  assert.equal(factoryCount(),1,'still exactly one factory drive');
  assert.equal(storageStatus(pilot).usedKg,0,'built-in parts add no locker mass');
  // The replaced part in turn: fit the factory drive again.
  order('fitItem',{itemId:stored.id});
  assert.equal(installedAt(pilot,'drive').id,'meridianFactoryDrive');
  assert.equal(factoryCount(),1,'refitting does not duplicate it');
  assert.ok(pilot.account.items.some(item=>item.outfitId==='courierDrive'&&!hardwareInstalled(pilot.account,item.id)),'the Courier drive went to the locker');
  // The whole-ship refit stays closed once a factory part was issued, so it cannot be re-issued.
  order('refit',{loadoutId:'meridian-courier'});
  assert.match(pilot.account.receipt,/refit is closed/);
});

test('core slots are never left empty: unfitting the replacement is refused, the factory part cannot be removed',()=>{
  const {pilot,order}=ownerSetup();
  for(const [outfit,slot] of [['courierDrive','drive'],['fusionReactor','reactor'],['vernierJets','thrusters']]){
    order('buyOutfit',{outfitId:outfit});
    const binding=pilot.account.hardwareMounts[slot];
    assert.ok(binding,slot+' is bound');
    const before=pilot.loadoutId;
    order('storeItem',{itemId:binding.itemId});
    assert.match(pilot.account.receipt,/core system that cannot be left empty/,slot);
    assert.equal(pilot.loadoutId,before,slot+' unchanged');
    assert.equal(installedAt(pilot,slot).id,outfit);
  }
  // The hull's own part is not a stored item and the factory-weapon removal does not apply to it.
  const fresh=ownerSetup();
  fresh.order('storeFactory',{mountId:'drive'});
  assert.equal(installedAt(fresh.pilot,'drive').id,'meridianFactoryDrive');
  // Optional slots may stay empty: a scanner can be fitted and unfitted.
  fresh.order('buyOutfit',{outfitId:'gateScanner'});
  const scanner=fresh.pilot.account.hardwareMounts.scanner;
  fresh.order('storeItem',{itemId:scanner.itemId});
  assert.equal(installedAt(fresh.pilot,'scanner'),undefined);
});

test('factory parts are storable but have no dealer buyback value, so swapping parts never earns credits',()=>{
  const {pilot,order}=ownerSetup();
  order('buyOutfit',{outfitId:'houseDrive'});
  const stored=pilot.account.items.find(item=>item.outfitId==='meridianFactoryDrive');
  const quote=outfitResaleQuote(pilot,stored,'ship');
  assert.equal(quote.priceCr,0);
  assert.equal(quote.reason,'','an eligible factory part can be sold for zero credits');
  const credits=pilot.account.credits;
  for(let i=0;i<3;i++){order('buyOutfit',{outfitId:'courierDrive'});order('fitItem',{itemId:stored.id});}
  assert.equal(pilot.account.credits,credits,'Test mode purchases cost nothing and the parts earn nothing');
});

test('the dealer lists the active hull’s own factory parts in Test mode and no other hull’s',()=>{
  const {pilot}=ownerSetup();
  pilot.hullId='meridian';
  const items=dealerOutfits(pilot,testHangar({}).hangar,'gorash');
  const ids=new Set(items.map(item=>item.id));
  assert.ok(ids.has('meridianFactoryDrive'));
  assert.ok(![...ids].some(id=>/^(kestrel|frontier|whiteStar)Factory/.test(id)));
  assert.ok(['courierDrive','houseDrive','phaseDrive'].every(id=>ids.has(id)),'all three drive families are listed');
});

// ---- saves --------------------------------------------------------------------------------------------------------

test('old saves load with the factory parts fitted, without resetting anything',()=>{
  // Loadout ids written before factory parts existed: a stock fit, one with a bought drive, and a retrofit.
  const legacy=['meridian-courier','meridian-courier~laserHead~courierScreen~~~~~courierDrive','meridian-courier~laserHead~courierScreen~~~~~courierDrive~fusionReactor',
    retrofitLoadoutId('meridian-courier','frame-primary','primary-gun','retrofit-port'),'kestrel-interceptor','meridian-courier~laserHead~courierScreen~~~~~~~vernierJets'];
  for(const id of legacy){
    const fit=describeLoadout(id);
    assert.ok(fit,id+' still resolves');
    assert.equal(fit.id,id,id+' keeps its id');
    for(const slot of coreSlots)assert.ok(fit.installed.some(item=>item.mountId===slot),id+' has a '+slot);
  }
  const bought=describeLoadout(legacy[1]);
  assert.equal(bought.installed.find(item=>item.mountId==='drive').id,'courierDrive');
  assert.equal(bought.installed.find(item=>item.mountId==='reactor').id,'meridianFactoryReactor');
  assert.equal(describeLoadout(legacy[2]).installed.find(item=>item.mountId==='reactor').id,'fusionReactor');
  assert.equal(describeLoadout(legacy[5]).installed.find(item=>item.mountId==='thrusters').id,'vernierJets');
  // An old pilot record: Courier drive bound before the change (no previous part recorded), credits and items intact.
  const world=createWorld('epsilon');world.targets=[];
  addPilot(world,'old','Old','meridian-courier');
  const pilot=world.pilots.get('old');Object.assign(pilot,{docked:true,portId:'station'});
  pilot.loadoutId=legacy[1];pilot.account.credits=777;
  pilot.account.items=[{id:'old-drive',template:'hardware',name:'Courier vector drive',outfitId:'courierDrive',baseOutfitId:'courierDrive',category:'outfit',rarity:'Regular',tradeable:true}];
  pilot.account.hardwareMounts={drive:{itemId:'old-drive',mount:'drive',previousFitId:'meridian-courier'}};
  const fit=resolvePilotLoadout(pilot);
  assert.ok(fit,'the saved pilot resolves');
  assert.equal(fit.installed.find(item=>item.mountId==='drive').id,'courierDrive');
  assert.equal(pilot.account.credits,777);assert.equal(pilot.account.items.length,1);
  serviceOrder(pilot,{id:1,action:'storeItem',itemId:'old-drive'},world);
  assert.match(pilot.account.receipt,/core system/,'an old bound drive is now replaced, not unfitted to nothing');
});

test('a part list that names a core slot twice keeps the replacement',()=>{
  const base=describeLoadout('meridian-courier');
  const fit=fitLoadout({...base,id:'double',fit:[...base.fit,{mount:'drive',outfit:'courierDrive'}]});
  assert.equal(fit.installed.filter(item=>item.mountId==='drive').length,1);
  assert.equal(fit.installed.find(item=>item.mountId==='drive').id,'courierDrive');
  assert.equal(fit.fit.filter(entry=>entry.mount==='drive').length,1);
});
