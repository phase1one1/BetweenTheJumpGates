import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {resolvePilotLoadout,shipSales,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {hardwareGrades,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {coreSlots,factoryPartId} from '../../packages/sim/factory-parts.mjs';
import {swapChoices} from './outfitter-slot-actions.mjs';

// The Outfitter's Swap list on a core slot, built from real content: owned parts of the slot's kind plus the hull's factory part.
function seat(loadout='meridian-courier'){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain',loadout);
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=50000;
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  return {pilot,order};
}
const grade=id=>hardwareGrades().find(g=>g.id===id);

test('swapChoices lists the owned replacement and the factory part for a fitted Unique reactor, with the net fitted mass',()=>{
  const {pilot,order}=seat();
  const unique=hardwareInstance(grade('houseReactor_u'),'fitted-unique');(pilot.account.items??=[]).push(unique);order('fitItem',{itemId:unique.id});
  const spare=hardwareInstance(grade('fusionReactor_r1'),'spare');pilot.account.items.push(spare);
  const fit=resolvePilotLoadout(pilot);
  // Fitting over the factory reactor already put that part in the locker, so it is an ordinary owned choice.
  const issued=pilot.account.items.find(item=>item.factoryIssue&&item.outfitId===factoryPartId(fit.hullId,'reactor'));
  assert.ok(swapChoices(pilot,fit,'reactor').some(c=>c.item?.id===issued.id&&c.enabled));
  // Once it is sold the Outfitter offers the hull's factory part itself.
  pilot.account.items=pilot.account.items.filter(item=>item.id!==issued.id);
  const choices=swapChoices(pilot,fit,'reactor');
  assert.deepEqual(choices.map(c=>c.kind).sort(),['factory','owned']);
  const owned=choices.find(c=>c.kind==='owned'),factory=choices.find(c=>c.kind==='factory');
  assert.equal(owned.item.id,spare.id);assert.equal(owned.enabled,true);
  assert.equal(owned.preview.fit.massKg,fit.massKg-45,'65 kg replaces 110 kg: the net change, not 65 on top');
  assert.equal(factory.outfitId,factoryPartId(fit.hullId,'reactor'));assert.equal(factory.preview.fit.massKg,fit.massKg-110);
  assert.equal(owned.lockerKg,45,'the old core arrives (110 kg) and the spare leaves (65 kg)');assert.equal(factory.lockerKg,110);
  assert.deepEqual(swapChoices(pilot,fit,'chin'),[],'only core slots swap');
  assert.deepEqual(swapChoices(pilot,fit,'drive').map(c=>c.kind),[],'a factory drive has no bound part to swap out for the factory part, and no spare is owned');
});

test('swapChoices flags a full locker and an overweight part with the reason',()=>{
  const {pilot,order}=seat();
  const unique=hardwareInstance(grade('houseReactor_u'),'fitted-unique');(pilot.account.items??=[]).push(unique);order('fitItem',{itemId:unique.id});
  const spare=hardwareInstance(grade('fusionReactor'),'spare');pilot.account.items.push(spare);
  pilot.account.items.push({id:'junk',template:'cargoJunk',category:'outfit',name:'Salvage',massKg:storageStatus(pilot).remainingKg-10,tradeable:true});
  const fit=resolvePilotLoadout(pilot),choices=swapChoices(pilot,fit,'reactor');
  assert.equal(choices.find(c=>c.item?.id===spare.id).lockerFull,true,'45 kg net needs more than the 10 kg left');
  assert.equal(choices.find(c=>c.item?.factoryIssue).lockerFull,true,'the 0 kg factory part frees nothing; the 110 kg core needs room');
  // An overweight part is disabled with the fit's own reason.
  const heavy=hardwareInstance(grade('houseDrive'),'heavy-drive');pilot.account.items.push(heavy);
  const drive=swapChoices(pilot,fit,'drive').find(c=>c.item?.id===heavy.id);
  assert.ok(drive);assert.equal(drive.enabled,drive.preview.fit!==undefined);
});

test('every hull and core slot with a bound part offers the factory part',()=>{
  let seen=0;
  for(const sale of shipSales){
    for(const slot of coreSlots){
      const {pilot,order}=seat(sale.loadoutId);
      const base=resolvePilotLoadout(pilot);
      const choice=hardwareGrades().find(g=>g.rarity==='Regular'&&!g.permit&&g.socket===slot&&replacementPreview(base,g.id,false).fit);
      if(!choice)continue;
      order('buyOutfit',{outfitId:choice.baseOutfitId??choice.id});
      const bound=pilot.account.hardwareMounts?.[slot];if(!bound)continue;
      const fit=resolvePilotLoadout(pilot),partId=factoryPartId(base.hullId,slot);
      // Buying over the factory part put it in the locker (an owned choice); once sold, the hull's factory part is offered directly.
      assert.ok(swapChoices(pilot,fit,slot).some(c=>c.kind==='owned'&&c.outfitId===partId),sale.hullId+' '+slot+' owned factory part');
      pilot.account.items=pilot.account.items.filter(item=>item.outfitId!==partId);
      assert.ok(swapChoices(pilot,fit,slot).some(c=>c.kind==='factory'&&c.outfitId===partId&&c.enabled),sale.hullId+' '+slot+' factory part');
      seen++;
    }
  }
  assert.ok(seen>=6,'covered '+seen+' hull slots');
});
