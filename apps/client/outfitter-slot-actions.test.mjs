import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {describeLoadout,replacementFit} from '../../packages/sim/flight-content.mjs';
import {noFreeMountReason,slotFitCheck,unfitPlan} from './outfitter-slot-actions.mjs';

const pilotFor=loadoutId=>{
  const world=createWorld();addPilot(world,'p','Tester',loadoutId);
  const pilot=world.pilots.get('p');pilot.loadoutId=loadoutId;return pilot;
};
const lumen=(id='lumen-1')=>({id,template:'hardware',category:'weapon',outfitId:'laserHead',name:'Lumen pulse laser',massKg:320});

test('a Meridian with every weapon mount taken has no free mount for another weapon, with a real reason',()=>{
  const stock=describeLoadout('meridian-courier');
  const full=stock; // the stock Meridian has two mounts (chin, flank), both holding a weapon
  const reason=noFreeMountReason(full,'laserHead');
  assert.match(reason,/^No free weapon mount/);
  assert.match(reason,/chin holds/i);
  assert.match(reason,/hardpoint retrofit/);
  assert.match(noFreeMountReason(full,'railgun'),/^No free weapon mount/,'one pool of mounts for every weapon');
});

test('any hardpoint retrofit frame makes any weapon purchasable once the other mounts are taken',()=>{
  const full=describeLoadout('meridian-courier');
  assert.match(noFreeMountReason(full,'laserHead'),/No free weapon mount/);
  for(const id of ['meridian-courier@retrofit-port=primary-gun:frame-primary','meridian-courier@retrofit-port=gun:frame','meridian-courier@retrofit-port=rack:frame-rack']){
    const retro=describeLoadout(id);
    assert.ok(retro,id);
    for(const outfitId of ['laserHead','railgun','lightLauncher'])assert.equal(noFreeMountReason(retro,outfitId),undefined,id+' '+outfitId);
  }
});

test('non-weapons never report a missing weapon mount',()=>{
  assert.equal(noFreeMountReason(describeLoadout('meridian-courier'),'courierScreen'),undefined);
});

test('slotFitCheck explains wrong group, wrong kind and accepts a matching free frame',()=>{
  const pilot=pilotFor('meridian-courier@retrofit-port=primary-gun:frame-primary');
  const fit=describeLoadout(pilot.loadoutId);
  assert.equal(slotFitCheck(fit,pilot,lumen(),'retrofit-port').ok,true);
  // Every weapon mount takes every weapon: a primary-kind laser fits the former secondary mount.
  assert.equal(slotFitCheck(fit,pilot,lumen(),'flank').ok,true);
  const onBay=slotFitCheck(fit,pilot,lumen(),'drive');
  assert.match(onBay.reason,/weapon mount/);
  const aux=slotFitCheck(fit,pilot,lumen(),'auxiliary');
  assert.match(aux.reason,/auxiliary/);
});

test('unfitPlan: factory gear cannot move; a bound item moves when the locker has room, else a clear error',()=>{
  const pilot=pilotFor('meridian-courier@retrofit-port=primary-gun:frame-primary');
  const fit=describeLoadout(pilot.loadoutId);
  const stock=unfitPlan(pilot,fit,'chin');
  const fitted=describeLoadout('meridian-courier@retrofit-port=primary-gun:laserHead');
  assert.ok(fitted,'retrofit frame with a Lumen resolves');
  // Changed: the hull's own gun can now be unfitted; it moves to the locker and the hardpoint stays empty.
  assert.equal(stock.kind,'factory');assert.equal(stock.enabled,true);assert.equal(stock.mountId,'chin');assert.ok(stock.massKg>0);
  // The drive, reactor and thrusters are factory parts and core systems: never unfitted to empty, and the UI says why.
  for(const slot of ['drive','reactor','thrusters']){
    const core=unfitPlan(pilot,fit,slot);
    assert.equal(core.kind,'core');assert.equal(core.enabled,false);assert.match(core.reason,/core system that cannot be left empty/);assert.match(core.reason,/Swap.*keep, sell or store/);
  }
  // Scanner is optional: nothing fitted, nothing to unfit.
  assert.equal(unfitPlan(pilot,fit,'scanner').kind,'empty');
  const item=lumen();
  pilot.account.items=[item];
  pilot.account.hardwareMounts={'retrofit-port':{itemId:item.id,mount:'retrofit-port'}};
  const roomy=unfitPlan(pilot,fitted,'retrofit-port');
  assert.equal(roomy.kind,'item');assert.equal(roomy.enabled,true);assert.equal(roomy.itemId,item.id);
  // Fill the locker with loose stored items so the 320 kg weapon will not fit.
  const capacity=fit.hull.salvageCapacityKg;
  const ballast=Array.from({length:Math.floor((capacity-100)/480)},(_,i)=>({id:'ballast-'+i,template:'hardware',category:'weapon',outfitId:'railgun',name:'Ballast'}));
  pilot.account.items=[item,...ballast];
  const full=unfitPlan(pilot,fitted,'retrofit-port');
  assert.equal(full.enabled,false);assert.match(full.reason,/locker is full.*320 kg/);
});

test('unfitPlan handles the auxiliary interface',()=>{
  const pilot=pilotFor('meridian-courier');
  const fit=describeLoadout(pilot.loadoutId);
  assert.equal(unfitPlan(pilot,fit,'auxiliary').kind,'empty');
  pilot.account.items=[{id:'aux-1',template:'aux',category:'auxiliary',name:'Sealed relay',massKg:12}];
  pilot.account.installedItemId='aux-1';
  const plan=unfitPlan(pilot,fit,'auxiliary');
  assert.equal(plan.kind,'item');assert.equal(plan.enabled,true);
});

// Owner decision 2026-11-25: unfitting leaves the hardpoint empty; the hull's own weapon becomes a locker item.
test('an empty hardpoint plans as empty with a fit-a-weapon hint, and takes a matching weapon',()=>{
  const pilot=pilotFor('meridian-courier~laserHead~courierScreen~-');
  const fit=describeLoadout(pilot.loadoutId);
  assert.equal(fit.secondary,undefined);
  const plan=unfitPlan(pilot,fit,'flank');
  assert.equal(plan.kind,'empty');assert.equal(plan.enabled,false);assert.match(plan.reason,/Empty hardpoint\. Fit a weapon/);
  assert.equal(noFreeMountReason(fit,'railgun'),undefined,'the empty stock hardpoint counts as free');
  const rail={id:'r1',template:'hardware',category:'weapon',outfitId:'railgun',name:'Railgun'};
  assert.equal(slotFitCheck(fit,pilot,rail,'flank').ok,true);
});

test('unfitting hull-issued gear is a factory plan that needs locker room for the gun',()=>{
  const pilot=pilotFor('meridian-courier');
  const fit=describeLoadout(pilot.loadoutId);
  const roomy=unfitPlan(pilot,fit,'flank');
  assert.equal(roomy.kind,'factory');assert.equal(roomy.enabled,true);assert.equal(roomy.mountId,'flank');
  const capacity=fit.hull.salvageCapacityKg;
  pilot.account.items=Array.from({length:Math.floor((capacity-50)/480)},(_,i)=>({id:'ballast-'+i,template:'hardware',category:'weapon',outfitId:'railgun',name:'Ballast'}));
  const full=unfitPlan(pilot,fit,'flank');
  assert.equal(full.enabled,false);assert.match(full.reason,/locker is full: the factory Coil accelerator moves there/);
});

test('fitting over the hull-issued gun is predicted as blocked when the locker cannot take that gun',()=>{
  const pilot=pilotFor('meridian-courier');
  const fit=describeLoadout(pilot.loadoutId);
  const guardian={id:'g1',template:'hardware',category:'weapon',outfitId:'defenseLaser',name:'Guardian'};
  pilot.account.items=[guardian];
  assert.equal(slotFitCheck(fit,pilot,guardian,'flank').ok,true);
  const capacity=fit.hull.salvageCapacityKg;
  pilot.account.items=[guardian,...Array.from({length:Math.floor((capacity-50)/480)},(_,i)=>({id:'ballast-'+i,template:'hardware',category:'weapon',outfitId:'railgun',name:'Ballast'}))];
  const check=slotFitCheck(fit,pilot,guardian,'flank');
  assert.equal(check.ok,false);assert.match(check.reason,/factory Coil accelerator moves there/);
});
