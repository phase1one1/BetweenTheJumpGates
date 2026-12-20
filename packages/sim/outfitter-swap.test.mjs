import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,resolvePilotLoadout,shipSales,replacementPreview} from './flight-content.mjs';
import {serviceOrder,portById} from './port-services.mjs';
import {hardwareInstalled,hardwareGrades,hardwareInstance} from './hardware-inventory.mjs';
import {storageStatus,itemMass} from './outfit-storage.mjs';
import {bondedStorageOrder,bondedStorageView} from './bonded-storage.mjs';
import {factoryPartId,coreSlots} from './factory-parts.mjs';

// Owner report (2026-11-27): a fitted Unique reactor could not be unfitted (core slots are never left empty) and the panel offered no
// way out. Swap is one atomic order: fit the replacement, send the old part to the locker (or sell or store it in the same order).
// The fitting-mass rule under test: replacing a part counts the NET change (new minus old), never the new part on top of the old.
function seat(hullLoadout='meridian-courier',portId='station'){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain',hullLoadout);
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId});pilot.account.credits=50000;
  let id=0;
  const order=(action,fields={})=>{pilot.account.receipt='';serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);return pilot.account.receipt;};
  let seq=0;
  const bonded=(action,itemIds,extra={})=>{const storage=pilot.account.bondedStorage;return bondedStorageOrder(world,pilot,{action,seq:++seq+(storage?.lastSeq??0),revision:storage?.revision??0,itemIds,...extra});};
  return {world,pilot,order,bonded};
}
const grade=id=>hardwareGrades().find(g=>g.id===id);
const fitted=(pilot,slot)=>resolvePilotLoadout(pilot).installed.find(entry=>entry.mountId===slot);
const boundItem=(pilot,slot)=>pilot.account.items.find(item=>item.id===pilot.account.hardwareMounts?.[slot]?.itemId);
// Meridian courier at 1475 kg fitted with the 110 kg House twin core, then packed to 15 kg under its 2050 kg fitting cap.
function nearCap(ctx){
  const {order,pilot}=ctx;
  // The fitted core is the Unique House twin core (an owned item, id houseReactor_u); the Dealer sells the Regular one (id houseReactor), same 110 kg.
  const unique=hardwareInstance(grade('houseReactor_u'),'fitted-unique');(pilot.account.items??=[]).push(unique);
  assert.match(order('fitItem',{itemId:unique.id}),/fitted from inventory/);
  for(const outfitId of ['latticeShield','gimbalJets','regimePlating','regimeMarines','sheathShield'])order('buyOutfit',{outfitId});
  const fit=resolvePilotLoadout(pilot);
  assert.equal(fit.massKg,2035);assert.equal(fit.hull.outfitMassKg,2050);
  assert.match(fitted(pilot,'reactor').id,/^houseReactor_u/);
  return fit;
}

test('net mass: the Dealer buys an equally heavy reactor straight into a ship 15 kg under its cap',()=>{
  const ctx=seat();const before=nearCap(ctx);const old=boundItem(ctx.pilot,'reactor');
  const receipt=ctx.order('buyOutfit',{outfitId:'houseReactor'});
  assert.match(receipt,/installed/);
  const after=resolvePilotLoadout(ctx.pilot);
  assert.equal(after.massKg,before.massKg,'110 kg out and 110 kg in is no net change');
  assert.notEqual(boundItem(ctx.pilot,'reactor').id,old.id);
  assert.ok(ctx.pilot.account.items.some(item=>item.id===old.id)&&!hardwareInstalled(ctx.pilot.account,old.id),'the old core is loose in the locker');
});
test('net mass: fitting an equally heavy reactor from the locker succeeds, and a heavier part is refused only by the net excess',()=>{
  const ctx=seat();nearCap(ctx);const old=boundItem(ctx.pilot,'reactor');
  const spare=hardwareInstance(grade('houseReactor_u'),'spare-house');ctx.pilot.account.items.push(spare);
  assert.match(ctx.order('fitItem',{itemId:spare.id}),/fitted from inventory/);
  assert.ok(hardwareInstalled(ctx.pilot.account,spare.id)&&!hardwareInstalled(ctx.pilot.account,old.id));
  assert.equal(resolvePilotLoadout(ctx.pilot).massKg,2035);
  // The client's projection uses the same rule: replacing the 110 kg core with the 100 kg Harmonic core frees 10 kg, never costs 100.
  const preview=replacementPreview(resolvePilotLoadout(ctx.pilot),'crystalReactor',true);
  assert.ok(preview.fit,'Harmonic core fits: '+preview.limits?.join(' '));
  assert.equal(preview.fit.massKg,2025);
});
test('a part that really is heavier than the slot it replaces is still refused by the net excess, and nothing changes',()=>{
  const ctx=seat();nearCap(ctx);
  // The 140 kg House drive replaces the 0 kg factory drive: net +140 kg on a 15 kg margin.
  assert.ok(!replacementPreview(resolvePilotLoadout(ctx.pilot),'houseDrive',true).fit);
  ctx.order('buyOutfit',{outfitId:'houseDrive'}); // test mode shelves what cannot be fitted; a real dealer refuses it
  assert.ok(!hardwareInstalled(ctx.pilot.account,ctx.pilot.account.items.find(item=>item.outfitId==='houseDrive')?.id));
  assert.equal(resolvePilotLoadout(ctx.pilot).massKg,2035);
  assert.equal(fitted(ctx.pilot,'drive').id,'meridianFactoryDrive');
  assert.match(replacementPreview(resolvePilotLoadout(ctx.pilot),'houseDrive',true).limits.join(' '),/exceeds capacity by 125 kg/,'excess is net: 140 - 15');
});

test('Swap from the locker is one order: the old core goes to the locker and the new one is installed',()=>{
  const {pilot,order}=seat();
  order('buyOutfit',{outfitId:'houseReactor'});const old=boundItem(pilot,'reactor');
  const spare=hardwareInstance(grade('fusionReactor_r1'),'spare-fusion');pilot.account.items.push(spare);
  const before=resolvePilotLoadout(pilot).massKg;
  assert.match(order('fitItem',{itemId:spare.id}),/fitted from inventory/);
  assert.equal(boundItem(pilot,'reactor').id,spare.id);
  assert.equal(resolvePilotLoadout(pilot).massKg,before-45,'net: 65 kg replaces 110 kg');
  assert.ok(pilot.account.items.some(item=>item.id===old.id));
  assert.match(order('storeItem',{itemId:spare.id}),/core system/,'a core slot still cannot be left empty');
});

test('a full locker refuses a swap with a clear reason; Swap and sell old still works',()=>{
  const ctx=seat();const {pilot,order,bonded}=ctx;
  order('buyOutfit',{outfitId:'houseReactor'});const old=boundItem(pilot,'reactor');
  const spare=hardwareInstance(grade('fusionReactor'),'spare-fusion');
  // 65 kg leaves the locker and 110 kg arrives: net +45 kg. Pack the locker to 20 kg free before the swap.
  const room=storageStatus(pilot).capacityKg-itemMass(spare)-20;
  pilot.account.items.push(spare,{id:'junk',template:'cargoJunk',category:'outfit',name:'Salvage',massKg:room,tradeable:true});
  const fullBefore=storageStatus(pilot);assert.ok(fullBefore.remainingKg<45);
  const receipt=order('fitItem',{itemId:spare.id});
  assert.match(receipt,/ship locker is full.*Swap and sell old/);
  assert.equal(boundItem(pilot,'reactor').id,old.id,'nothing changed');assert.equal(storageStatus(pilot).usedKg,fullBefore.usedKg);
  delete old.testModePurchase; // test-mode purchases resell for 0 cr; this one is priced like a real purchase
  const credits=pilot.account.credits,quote=pilot.account.items.length;
  const result=bonded('swapSell',[spare.id]);
  assert.ok(result.ok,result.reason);assert.match(result.receipt,/Swapped .* for .*Sold/);
  assert.equal(boundItem(pilot,'reactor').id,spare.id);
  assert.ok(!pilot.account.items.some(item=>item.id===old.id),'the old core was sold');
  assert.ok(pilot.account.credits>credits,'it paid');assert.equal(pilot.account.items.length,quote-1);
});

test('Swap and store old moves the displaced core into Bonded Storage for the custody fee; a full custody refuses cleanly',()=>{
  const {pilot,order,bonded}=seat();
  order('buyOutfit',{outfitId:'houseReactor'});const old=boundItem(pilot,'reactor');
  const spare=hardwareInstance(grade('fusionReactor'),'spare-fusion');pilot.account.items.push(spare);
  const credits=pilot.account.credits;
  const stored=bonded('swapDeposit',[spare.id]);
  assert.ok(stored.ok,stored.reason);
  assert.equal(boundItem(pilot,'reactor').id,spare.id);
  assert.ok(pilot.account.bondedStorage.items.some(item=>item.id===old.id));assert.ok(!pilot.account.items.some(item=>item.id===old.id));
  assert.equal(pilot.account.credits,credits-1);
  // No credits for custody: the whole order is refused and the fitted core stays.
  const second=hardwareInstance(grade('houseReactor_r1'),'spare-house');pilot.account.items.push(second);pilot.account.credits=0;
  const refused=bonded('swapDeposit',[second.id]);
  assert.equal(refused.ok,false);assert.match(refused.reason,/cr|custody/i);
  assert.equal(boundItem(pilot,'reactor').id,spare.id,'the swap was rolled back');assert.ok(pilot.account.items.some(item=>item.id===second.id));
});

test('Swap from Bonded Storage and a swap that replaces nothing',()=>{
  const {pilot,order,bonded}=seat();
  order('buyOutfit',{outfitId:'fusionReactor'});const old=boundItem(pilot,'reactor');
  const spare=hardwareInstance(grade('houseReactor'),'bank-house');
  pilot.account.bondedStorage={version:1,revision:0,items:[spare],lastSeq:0};
  const result=bonded('swapDeposit',[spare.id]);assert.ok(result.ok,result.reason);
  assert.equal(boundItem(pilot,'reactor').id,spare.id);
  assert.ok(pilot.account.bondedStorage.items.some(item=>item.id===old.id),'old went into custody, new left it');
  const missing=bonded('swapSell',['missing-id']);assert.equal(missing.ok,false);
});
test('an original factory core can be swapped and sold for zero without issuing a spare copy',()=>{
  const {world,pilot,bonded}=seat();
  const spare=hardwareInstance(grade('fusionReactor'),'spare');
  pilot.account.items=[spare];pilot.account.credits=0;
  const mountId='reactor',quote=bondedStorageView(world,pilot).stockOptions[mountId];
  assert.deepEqual(quote.swapSell,{enabled:true,reason:'',priceCr:0});
  const expected={mountId,expectedOutfitId:quote.outfitId,expectedItemId:null};
  assert.equal(bonded('sell',[spare.id],{source:'bonded'}).ok,false);
  const failed=bonded('swapDeposit',[spare.id],expected);
  assert.match(failed.reason,/You need 1 cr/);
  assert.equal(fitted(pilot,mountId).id,quote.outfitId);
  const result=bonded('swapSell',[spare.id],expected);
  assert.equal(result.ok,true,result.reason);
  assert.match(result.receipt,/for 0 cr/);
  assert.equal(boundItem(pilot,mountId).id,spare.id);
  assert.deepEqual(pilot.account.items.map(i=>i.id),[spare.id]);
  assert.equal(pilot.account.credits,0);
});
test('a combined swap can reuse a core from custody and cannot issue a duplicate factory core',()=>{
  const {world,pilot,order,bonded}=seat();
  order('buyOutfit',{outfitId:'fusionReactor'});
  const old=boundItem(pilot,'reactor'),stock=pilot.account.items.find(i=>i.outfitId==='meridianFactoryReactor');
  const expected={mountId:'reactor',expectedItemId:old.id,expectedOutfitId:fitted(pilot,'reactor').id};
  assert.equal(bonded('deposit',[stock.id]).ok,true);
  const issued={...pilot.account.factoryIssued};
  assert.match(order('swapFactory',{mountId:'reactor'}),/Bonded Storage/);
  assert.match(bonded('swapSell',[],{...expected,useFactory:true}).reason,/Bonded Storage/);
  assert.equal(bonded('swapSell',[stock.id],{...expected,expectedItemId:'stale'}).ok,false);
  assert.equal(bonded('swapDeposit',[stock.id],expected).ok,true);
  assert.equal(boundItem(pilot,'reactor').id,stock.id);
  assert.deepEqual(pilot.account.bondedStorage.items.map(i=>i.id),[old.id]);
  assert.deepEqual(pilot.account.factoryIssued,issued);
  const quote=bondedStorageView(world,pilot).options[stock.id];
  assert.equal(quote.unfitSell.enabled,false,'essential core stays fitted');
  assert.equal(quote.swapSell.enabled,true,'the factory core may be sold with a replacement');
});
test('an Outfitter can issue a replacement factory core in the same order as selling the fitted part',()=>{
  const {pilot,order,bonded}=seat();
  order('buyOutfit',{outfitId:'fusionReactor'});
  const old=boundItem(pilot,'reactor'),stock=pilot.account.items.find(i=>i.outfitId==='meridianFactoryReactor');
  const expected={mountId:'reactor',expectedItemId:old.id,expectedOutfitId:fitted(pilot,'reactor').id};
  assert.equal(bonded('sell',[stock.id]).ok,true);
  const result=bonded('swapSell',[],{...expected,useFactory:true});
  assert.equal(result.ok,true,result.reason);
  assert.equal(boundItem(pilot,'reactor').outfitId,stock.outfitId);
  assert.deepEqual(pilot.account.items.map(i=>i.id),[boundItem(pilot,'reactor').id]);
});
test('a swap that replaces nothing is refused and rolled back (use Install)',()=>{
  const {pilot,bonded}=seat();
  const guard=hardwareInstance(hardwareGrades().find(g=>g.baseOutfitId==='defenseLaser'),'free-gun');(pilot.account.items??=[]).push(guard);
  const stockMounts=resolvePilotLoadout(pilot).hull.mounts.filter(m=>m.group==='secondary').map(m=>m.id);
  const result=bonded('swapSell',[guard.id],{mountId:stockMounts[0]});
  // The flank hardpoint holds the hull's own gun (not a bound item), so nothing bound is replaced.
  assert.equal(result.ok,false);assert.match(result.reason,/Nothing was replaced|mount/);
  assert.ok(pilot.account.items.some(item=>item.id===guard.id)&&!hardwareInstalled(pilot.account,guard.id));
});

test('Swap for the factory part: every hull, every core slot',()=>{
  let checked=0;
  for(const sale of shipSales){
    const hullFit=describeLoadout(sale.loadoutId);
    for(const slot of coreSlots){
      const ctx=seat(sale.loadoutId);const {pilot,order}=ctx;
      const base=resolvePilotLoadout(pilot),partId=factoryPartId(base.hullId,slot);
      assert.equal(fitted(pilot,slot)?.id,partId,hullFit.hullId+' '+slot+' starts with its factory part');
      const choice=hardwareGrades().find(g=>g.rarity==='Regular'&&!g.permit&&g.socket===slot&&replacementPreview(base,g.id,false).fit);
      if(!choice)continue;
      order('buyOutfit',{outfitId:choice.baseOutfitId??choice.id});
      const bought=boundItem(pilot,slot);if(!bought)continue;
      const issued=pilot.account.items.filter(i=>i.factoryIssue).length;
      const receipt=order('swapFactory',{mountId:slot});
      assert.match(receipt,/fitted from inventory/,hullFit.hullId+' '+slot+': '+receipt);
      assert.equal(fitted(pilot,slot).id,partId);
      assert.ok(pilot.account.items.some(i=>i.id===bought.id)&&!hardwareInstalled(pilot.account,bought.id),'the bought part is in the locker');
      assert.ok(pilot.account.items.filter(i=>i.factoryIssue).length>=issued);
      // The factory part is now the fitted one: nothing bound to swap out any more.
      assert.match(order('swapFactory',{mountId:slot}),/no bound part/);
      checked++;
    }
  }
  assert.ok(checked>=6,'the sweep reached '+checked+' hull slots');
});

test('Swap for the factory part reuses an unfitted factory part instead of issuing a second',()=>{
  const {pilot,order}=seat();
  order('buyOutfit',{outfitId:'houseReactor'});
  const first=boundItem(pilot,'reactor');
  order('swapFactory',{mountId:'reactor'});
  const issued=pilot.account.items.filter(i=>i.factoryIssue&&i.outfitId==='meridianFactoryReactor');
  assert.equal(issued.length,1);
  order('fitItem',{itemId:first.id});// the factory part goes to the locker (as an issued item)
  assert.equal(pilot.account.items.filter(i=>i.outfitId==='meridianFactoryReactor').length,1);
  order('swapFactory',{mountId:'reactor'});
  assert.equal(pilot.account.items.filter(i=>i.outfitId==='meridianFactoryReactor').length,1,'the factory part is reused');
  assert.equal(fitted(pilot,'reactor').id,'meridianFactoryReactor');
});

test('Swap for the factory part issues a fresh one when the original was sold, on every hull and core slot',()=>{
  let checked=0;
  for(const sale of shipSales)for(const slot of coreSlots){
    const {pilot,order}=seat(sale.loadoutId);
    const base=resolvePilotLoadout(pilot),partId=factoryPartId(base.hullId,slot);
    const choice=hardwareGrades().find(g=>g.rarity==='Regular'&&!g.permit&&g.socket===slot&&replacementPreview(base,g.id,false).fit);
    if(!choice)continue;
    order('buyOutfit',{outfitId:choice.baseOutfitId??choice.id});
    const bought=boundItem(pilot,slot);if(!bought)continue;
    pilot.account.items=pilot.account.items.filter(item=>item.outfitId!==partId); // the displaced factory part was sold
    assert.match(order('swapFactory',{mountId:slot}),/fitted from inventory/,sale.hullId+' '+slot);
    assert.equal(fitted(pilot,slot).id,partId);
    assert.equal(pilot.account.items.filter(item=>item.outfitId===partId).length,1,'exactly one factory part, now fitted');
    assert.ok(pilot.account.items.some(item=>item.id===bought.id),'the bought part is in the locker');
    checked++;
  }
  assert.ok(checked>=6,'reached '+checked);
});

test('Swap for the factory part on a full locker is refused with the reason, and the order rolls back',()=>{
  const {pilot,order}=seat();
  order('buyOutfit',{outfitId:'houseReactor'});const old=boundItem(pilot,'reactor');
  pilot.account.items.push({id:'junk',template:'cargoJunk',category:'outfit',name:'Salvage',massKg:storageStatus(pilot).capacityKg-30,tradeable:true});
  const items=pilot.account.items.length,issued=structuredClone(pilot.account.factoryIssued);
  assert.match(order('swapFactory',{mountId:'reactor'}),/ship locker is full/);
  assert.equal(boundItem(pilot,'reactor').id,old.id);assert.equal(pilot.account.items.length,items,'no factory part was issued');
  assert.deepEqual(pilot.account.factoryIssued,issued);
});
void portById;
