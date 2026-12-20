import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {hardwareInstalled} from './hardware-inventory.mjs';
import {storageStatus} from './outfit-storage.mjs';

// Owner report (2026-11-25): Meridian with the stock Lumen on the chin, a bought Guardian
// point-defense laser on flank, a hardpoint retrofit with a railgun, fitting mass at the cap.
function reported(extra=()=>{}) {
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain','meridian-courier');
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  order('buyOutfit',{outfitId:'defenseLaser'});
  order('installRetrofit',{optionId:'gun'});
  order('buyOutfit',{outfitId:'railgun',mountId:'retrofit-port'});
  extra(pilot,order);
  return {world,pilot,order};
}

test('the Guardian on flank can be unfit to the locker beside a retrofit railgun',()=>{
  const {pilot,order}=reported();
  const guardian=pilot.account.hardwareMounts.flank;assert.ok(guardian,'Guardian is a bound item on flank');
  const before=resolvePilotLoadout(pilot);
  assert.equal(before.weaponGroups.secondary.find(w=>w.mountId==='flank').id,'laserPointDefense');
  order('storeItem',{itemId:guardian.itemId});
  assert.equal(pilot.account.hardwareMounts.flank,undefined,'flank binding released: '+pilot.account.receipt);
  assert.equal(hardwareInstalled(pilot.account,guardian.itemId),false);
  assert.ok(pilot.account.items.some(item=>item.id===guardian.itemId),'item is back in the locker');
  const after=resolvePilotLoadout(pilot);
  assert.ok(after,'the retrofit ship still resolves');
  assert.equal(after.weaponGroups.secondary.find(w=>w.mountId==='retrofit-port').id,'tungstenRail');
  assert.ok(storageStatus(pilot).usedKg<=storageStatus(pilot).capacityKg+1e-6);
});

// Owner report (2026-11-25), root cause: unfitting used to return the factory flank Coilgun, heavier than the
// Guardian, so a ship near the fitting cap could not unfit. Owner decision: Unfit leaves the hardpoint EMPTY, so
// removing mass can never overload (these two tests replaced the old "refusal explains itself" tests).
const nearCap=(p,o)=>{
  o('buyOutfit',{outfitId:'regimePlating'});o('buyOutfit',{outfitId:'gateScanner'});o('rearm',{quantity:20,mountId:'retrofit-port'});
};
test('at the reported near-cap fit the Guardian unfits and flank is left empty',()=>{
  const {pilot,order}=reported(nearCap);
  const fit=resolvePilotLoadout(pilot),guardian=pilot.account.hardwareMounts.flank;
  assert.ok(fit.massKg>fit.hull.outfitMassKg-100&&fit.massKg<=fit.hull.outfitMassKg,'fitted '+fit.massKg);
  order('storeItem',{itemId:guardian.itemId});
  assert.equal(pilot.account.hardwareMounts.flank,undefined,pilot.account.receipt);
  assert.match(pilot.account.receipt,/returned to inventory/);
  const after=resolvePilotLoadout(pilot);
  assert.ok(after,'the retrofit ship still resolves');
  assert.equal(after.installed.some(entry=>entry.mountId==='flank'),false,'flank is empty');
  assert.equal(after.weaponGroups.secondary.some(w=>w.mountId==='flank'),false);
  assert.ok(after.massKg<fit.massKg,'unfitting removed mass');
  assert.ok(pilot.account.items.some(item=>item.id===guardian.itemId),'the Guardian is in the locker');
  assert.equal(pilot.account.items.filter(item=>item.factoryIssue).length,1,'the displaced factory Coil is a locker item, issued once');
});
test('the client plan no longer predicts a mass refusal: near the cap Unfit is enabled',async()=>{
  const {unfitPlan}=await import('../../apps/client/outfitter-slot-actions.mjs');
  const {describeLoadout}=await import('./flight-content.mjs');
  const {pilot}=reported(nearCap);
  const plan=unfitPlan(pilot,describeLoadout(pilot.loadoutId),'flank');
  assert.equal(plan.kind,'item');assert.equal(plan.enabled,true);
});
