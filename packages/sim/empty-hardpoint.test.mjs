import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {describeLoadout,getFittingOutfit,replacementPreview,resolvePilotLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {hardwareInstalled} from './hardware-inventory.mjs';
import {storageStatus,itemMass} from './outfit-storage.mjs';
import {outfitResaleQuote} from './bonded-storage.mjs';
import {mountMagazine} from './mount-controls.mjs';
import {combatSystems} from './flight-combat.mjs';

// Owner decision 2026-11-25: Unfit leaves a stock hardpoint EMPTY. The hull's own weapon is not discarded: when it is
// displaced (fitted over, or unfitted) it becomes an ordinary ship-locker item (flag factoryIssue).
function dock(loadoutId='meridian-courier'){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain',loadoutId);
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;pilot.account.items??=[];
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields},world);
  return {world,pilot,order};
}
const factoryItems=pilot=>pilot.account.items.filter(item=>item.factoryIssue);
const fillLocker=(pilot,leaveKg)=>{
  const status=storageStatus(pilot),free=status.capacityKg-status.usedKg-leaveKg;
  pilot.account.items.push({id:'ballast-big',template:'hardware',category:'outfit',name:'Ballast',massKg:free});
};

test('buying a Guardian over the factory flank Coil puts the Coil in the locker; unfit leaves flank empty',()=>{
  const {pilot,order}=dock();
  order('buyOutfit',{outfitId:'defenseLaser'});
  const guardianId=pilot.account.hardwareMounts.flank.itemId;
  assert.equal(factoryItems(pilot).length,1);
  const coil=factoryItems(pilot)[0];
  assert.equal(coil.outfitId,'coilgun');assert.equal(coil.template,'hardware');assert.equal(coil.category,'weapon');
  assert.equal(coil.tradeable,true);assert.ok(!coil.bound&&!coil.sealed&&!coil.missionBound,'a normal, unbound item');
  assert.equal(hardwareInstalled(pilot.account,coil.id),false);
  assert.ok(itemMass(coil)>0,'its mass counts in the locker');
  order('storeItem',{itemId:guardianId});
  const fit=resolvePilotLoadout(pilot);
  assert.equal(fit.installed.some(entry=>entry.mountId==='flank'),false);
  assert.equal(fit.secondary,undefined);assert.equal(fit.weaponGroups.secondary.length,0);
  assert.ok(pilot.account.items.some(item=>item.id===guardianId));
  assert.equal(factoryItems(pilot).length,1,'unfitting a bound item issues no second Coil');
});

test('fitting into the empty slot works with a named mount, with no mount, and by buying from the dealer',()=>{
  const {pilot,order}=dock();
  order('buyOutfit',{outfitId:'defenseLaser'});
  const guardianId=pilot.account.hardwareMounts.flank.itemId;
  order('storeItem',{itemId:guardianId});
  order('fitItem',{itemId:guardianId,mountId:'flank'});
  assert.equal(resolvePilotLoadout(pilot).weaponGroups.secondary[0].mountId,'flank','drag-and-drop path: a named empty mount');
  assert.equal(pilot.account.hardwareMounts.flank.itemId,guardianId);
  order('storeItem',{itemId:guardianId});
  order('fitItem',{itemId:guardianId});
  assert.equal(resolvePilotLoadout(pilot).weaponGroups.secondary[0].id,'laserPointDefense','no mount named: the empty stock hardpoint of its group');
  order('storeItem',{itemId:guardianId});
  order('buyOutfit',{outfitId:'railgun'});
  assert.equal(resolvePilotLoadout(pilot).secondary.id,'tungstenRail','buying into an empty hardpoint');
  assert.equal(factoryItems(pilot).length,1,'still only the one displaced Coil');
});

test('fitting over the hull gun needs locker room for it and says so; a refused order changes nothing',()=>{
  const {pilot,order}=dock();
  order('buyOutfit',{outfitId:'defenseLaser'});
  order('storeItem',{itemId:pilot.account.hardwareMounts.flank.itemId});
  const coil=factoryItems(pilot)[0];
  order('fitItem',{itemId:coil.id,mountId:'flank'});
  assert.equal(describeLoadout(pilot.loadoutId).secondary.id,'rail');
  const guardian=pilot.account.items.find(item=>item.outfitId==='defenseLaser');
  // Back on flank, the Coil is bound to its item, so a Guardian displaces an item, not the hull gun: that always fits.
  order('fitItem',{itemId:guardian.id,mountId:'flank'});
  assert.equal(pilot.account.hardwareMounts.flank.itemId,guardian.id);
  // A fresh hull still carries its own Coil. Fill its locker so the Coil has nowhere to go.
  const second=dock();
  second.pilot.account.items.push({id:'g1',template:'hardware',category:'weapon',outfitId:'defenseLaser',name:'Guardian point-defense laser'});
  // Mounting the Guardian frees its own mass, so leave room for the Coil minus that, less 20 kg.
  const coilKg=itemMass({template:'hardware',category:'weapon',outfitId:'coilgun'}),guardianKg=itemMass({template:'hardware',category:'weapon',outfitId:'defenseLaser'});
  assert.ok(coilKg>guardianKg+20);
  fillLocker(second.pilot,coilKg-guardianKg-20);
  const before=structuredClone({loadoutId:second.pilot.loadoutId,items:second.pilot.account.items,mounts:second.pilot.account.hardwareMounts,credits:second.pilot.account.credits});
  second.order('fitItem',{itemId:'g1',mountId:'flank'});
  assert.match(second.pilot.account.receipt,/locker is full\. Free \d+(\.\d)? kg before fitting over the factory Coil accelerator/);
  second.order('buyOutfit',{outfitId:'defenseMinigun',mountId:'flank'});
  assert.match(second.pilot.account.receipt,/locker is full/);
  assert.deepEqual({loadoutId:second.pilot.loadoutId,items:second.pilot.account.items,mounts:second.pilot.account.hardwareMounts,credits:second.pilot.account.credits},before,'a refused order changes nothing');
});

test('unfitting the hull gun moves it to the locker; a full locker refuses it; it fits back and nothing duplicates',()=>{
  const {pilot,order}=dock();
  const stock=pilot.loadoutId,itemsBefore=pilot.account.items.length;
  order('storeFactory',{mountId:'flank'});
  assert.match(pilot.account.receipt,/Coil accelerator moved to the ship locker\. The flank hardpoint is empty/);
  assert.equal(resolvePilotLoadout(pilot).secondary,undefined);
  assert.equal(pilot.maxAmmo,0);assert.equal(pilot.ammo,0);
  assert.equal(factoryItems(pilot).length,1);assert.equal(pilot.account.items.length,itemsBefore+1);
  order('storeFactory',{mountId:'flank'});
  assert.match(pilot.account.receipt,/no factory weapon/,'nothing left to unfit');
  assert.equal(factoryItems(pilot).length,1);
  // Fit it back, unfit it as bound hardware, fit it again: the same single item every time.
  const coil=factoryItems(pilot)[0];
  order('fitItem',{itemId:coil.id,mountId:'flank'});
  assert.equal(pilot.loadoutId,stock,'the stock fit is restored exactly');
  assert.equal(pilot.account.hardwareMounts.flank.itemId,coil.id);
  order('storeItem',{itemId:coil.id});
  assert.equal(resolvePilotLoadout(pilot).secondary,undefined);
  order('fitItem',{itemId:coil.id,mountId:'flank'});
  assert.equal(pilot.loadoutId,stock);
  assert.equal(pilot.account.items.filter(item=>item.outfitId==='coilgun').length,1,'restore, unfit, restore leaves exactly one Coil');
  assert.equal(pilot.account.factoryIssued[pilot.account.activeShipId],1);
  // Locker full: unfitting the hull gun is refused and changes nothing.
  const full=dock();fillLocker(full.pilot,10);
  const before=structuredClone({loadoutId:full.pilot.loadoutId,items:full.pilot.account.items});
  full.order('storeFactory',{mountId:'chin'});
  assert.match(full.pilot.account.receipt,/locker is full/);
  assert.deepEqual({loadoutId:full.pilot.loadoutId,items:full.pilot.account.items},before);
});

test('a hull gun displaced by a purchase is issued once, and whole-ship refit is closed after that',()=>{
  const {pilot,order}=dock();
  order('buyOutfit',{outfitId:'defenseLaser'});
  order('buyOutfit',{outfitId:'defenseMinigun',mountId:'flank'});
  order('buyOutfit',{outfitId:'defenseLaser',mountId:'flank'});
  assert.equal(factoryItems(pilot).length,1,'only the first displacement issues the hull gun; later ones displace bound items');
  const credits=pilot.account.credits;
  order('refit',{loadoutId:'meridian-surveyor'});
  assert.match(pilot.account.receipt,/refit is closed for this ship/);
  assert.equal(pilot.account.credits,credits);
});

test('hull-issued items follow the existing resale rules: 50 percent of the catalog price; factory parts have none',()=>{
  const {pilot,order}=dock();
  order('storeFactory',{mountId:'flank'});order('storeFactory',{mountId:'chin'});
  const coil=pilot.account.items.find(item=>item.outfitId==='coilgun'),lumen=pilot.account.items.find(item=>item.outfitId==='laserHead');
  assert.equal(outfitResaleQuote(pilot,coil).priceCr,0,'a hull-issued factory part has no buyback value');
  const base=getFittingOutfit('laserHead');
  assert.equal(outfitResaleQuote(pilot,lumen).priceCr,Math.max(1,Math.floor(base.price*.5)));
  order('fitItem',{itemId:lumen.id,mountId:'chin'});
  assert.equal(outfitResaleQuote(pilot,lumen).priceCr,0,'fitted items cannot be sold');
});

test('old saves load unchanged; unfitting an old binding empties the slot and grants no item for the past',()=>{
  const {pilot,order}=dock();
  // A save written before this change: Guardian bound on flank, previousOutfit the Coil, no factory item anywhere.
  order('buyOutfit',{outfitId:'defenseLaser'});
  pilot.account.items=pilot.account.items.filter(item=>!item.factoryIssue);delete pilot.account.factoryIssued;
  assert.ok(resolvePilotLoadout(pilot),'the old fit resolves');
  assert.equal(describeLoadout('meridian-courier').secondary.id,'rail','stock ids are untouched');
  order('storeItem',{itemId:pilot.account.hardwareMounts.flank.itemId});
  assert.equal(resolvePilotLoadout(pilot).secondary,undefined);
  assert.equal(factoryItems(pilot).length,0,'the Coil displaced in the past is not recovered retroactively');
});

test('all primaries and secondaries empty: firing does nothing, nothing throws, snapshot and combat systems stay sane',()=>{
  const {world,pilot,order}=dock();
  order('storeFactory',{mountId:'chin'});order('storeFactory',{mountId:'flank'});
  const fit=resolvePilotLoadout(pilot);
  assert.equal(fit.primary,undefined);assert.equal(fit.secondary,undefined);
  assert.deepEqual(fit.weaponGroups,{primary:[],secondary:[]});
  assert.ok(fit.massKg<describeLoadout('meridian-courier').massKg);
  const systems=combatSystems(fit);
  assert.equal(systems.maxAmmo,0);assert.deepEqual(systems.mountAmmo,{});
  pilot.docked=false;pilot.portId=undefined;pilot.capacitor=100;
  const shotsBefore=world.shots.length;
  for(let i=0;i<30;i++){setInput(world,'c',{seq:i+1,fire:true,kinetic:true});tick(world,1/30);}
  assert.equal(world.shots.length,shotsBefore,'no shot leaves an empty ship');
  assert.equal(pilot.ammo,0);
  const view=snapshot(world).pilots.find(entry=>entry.id==='c');
  assert.equal(view.maxAmmo,0);assert.equal(view.loadoutId,pilot.loadoutId);
  assert.equal(describeLoadout(view.loadoutId).weaponGroups.secondary.length,0);
  assert.equal(mountMagazine(pilot,fit,{mountId:'x',ammo:'sabot'}),0);
});

test('an empty stock hardpoint beside a retrofit weapon keeps that weapon on its own magazine',()=>{
  const {pilot,order}=dock();
  order('installRetrofit',{optionId:'gun',expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:0});
  order('buyOutfit',{outfitId:'railgun',mountId:'retrofit-port'});
  order('rearm',{quantity:5,mountId:'retrofit-port'});
  const rounds=pilot.mountAmmo['retrofit-port'];assert.ok(rounds>0);
  order('storeFactory',{mountId:'flank',expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit.revision});
  const fit=resolvePilotLoadout(pilot);
  assert.equal(fit.secondary,undefined,'the stock secondary is gone');
  assert.equal(fit.weaponGroups.secondary.length,1);
  assert.equal(pilot.mountAmmo['retrofit-port'],rounds,'the retrofit rack keeps its rounds');
  assert.equal(mountMagazine(pilot,fit,fit.weaponGroups.secondary[0]),rounds);
  assert.equal(pilot.ammo,0);
});

test('previews and projections of fits with an empty stock hardpoint never throw (the outfitter probes every outfit)',()=>{
  const fit=describeLoadout('meridian-courier~laserHead~courierScreen~-');
  assert.ok(fit);
  const outfits=['railgun','defenseLaser','rangerNeutronHead','coilgun','laserHead','missileRack'];
  for(const outfitId of outfits)for(const mountId of [undefined,'chin','flank'])
    assert.doesNotThrow(()=>replacementPreview(fit,outfitId,true,mountId),outfitId+' '+mountId);
  const bare=describeLoadout('meridian-courier~-~courierScreen~-@retrofit-port=gun:frame');
  assert.ok(bare,'both stock hardpoints empty beside an empty retrofit frame');
  for(const outfitId of outfits)assert.doesNotThrow(()=>replacementPreview(bare,outfitId,true,'retrofit-port'));
});
