// Bigger holds and the Mass expansion outfit (owner request 2026-11-27), checked against real hulls, real outfits and the real shop path.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {combatSystems} from './loadout-swap.mjs';
import {describeLoadout,replacementFit,replacementPreview,resolvePilotLoadout,shipSales,outfitStock,trainingHull} from './flight-content.mjs';
import {shipShopOrder,dealerOutfits,testHangar} from './ship-shop.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {holdConversionEfficiency,holdConversionGain,holdUnitKg,fittingKgPerHoldUnit} from './hold-conversion.mjs';
import {describeCatalogItem} from './catalog-presentation.mjs';
import {restoreHardwarePreview} from './flight-content.mjs';

const expansions=['massExpansionS','massExpansionM','massExpansionL'];
const hold=id=>shipSales.find(sale=>sale.hullId===id).cargoCrates;

test('every purchasable hull holds at least 5 units, and haulers hold far more than combat ships',()=>{
  for(const sale of shipSales)assert.ok(sale.cargoCrates>=5,sale.hullId+' hold '+sale.cargoCrates);
  const fighters=['aurora','sentri','frazi','sky_serpent','kestrel','nial','flyer','vorlon-fighter','shadow-fighter'];
  const haulers=['frontier','lantern','gantry','caravan'];
  for(const id of haulers)for(const fighter of fighters)assert.ok(hold(id)>=3*hold(fighter),id+' against '+fighter);
  for(const id of ['frontier','lantern','gantry','sun-hawk','white-star','technomage'])assert.ok(hold(id)>hold('meridian'),id);
  // The Caravan is the clear cargo king.
  const others=shipSales.filter(sale=>sale.hullId!=='caravan').map(sale=>sale.cargoCrates);
  assert.ok(hold('caravan')>=3*Math.max(...others),'caravan '+hold('caravan'));
  // Each hull is at least double what it carried before this change (5-unit minimum aside).
  const before={meridian:5,kestrel:2,frontier:10,lantern:11,gantry:9,swift:3,caravan:40,'white-star':7,technomage:6,'sun-hawk':12};
  for(const [id,old] of Object.entries(before))assert.ok(hold(id)>=2*old,id);
});

test('conversion maths: about 55 percent of a hold unit becomes fitting capacity, never 1 to 1',()=>{
  assert.ok(holdConversionEfficiency>=.5&&holdConversionEfficiency<=.6);
  assert.equal(fittingKgPerHoldUnit,holdUnitKg*holdConversionEfficiency);
  assert.equal(holdConversionGain(5),550);assert.equal(holdConversionGain(15),1650);assert.equal(holdConversionGain(40),4400);
  for(const id of expansions){
    const item=outfitStock.find(entry=>entry.id===id);
    assert.equal(item.category,'hold');assert.equal(item.tier,'Regular');
    assert.ok(holdConversionGain(item.holdUnits)<item.holdUnits*holdUnitKg,id+' loses mass in conversion');
    assert.ok(holdConversionGain(item.holdUnits)-item.massKg<item.holdUnits*holdUnitKg*holdConversionEfficiency,id+' keeps the module mass');
    const stats=describeCatalogItem(item.id).stats;
    assert.ok(stats.some(row=>/Cargo hold given up/.test(row.label)),id);
    assert.ok(stats.some(row=>/Fitting capacity added/.test(row.label)),id);
  }
});

test('a fitted expansion moves units from the hold to the fitting capacity and the fit id survives a reload',()=>{
  const base=describeLoadout('meridian-courier');
  const fit=replacementFit(base,'massExpansionS');
  assert.ok(fit,'a Meridian can give up 5 of its 14 units');
  assert.equal(fit.hull.cargoCrates,base.hull.cargoCrates-5);
  assert.equal(fit.hull.outfitMassKg,base.hull.outfitMassKg+550);
  assert.equal(fit.hull.baseCargoCrates,base.hull.cargoCrates);
  assert.equal(fit.massKg,base.massKg+outfitStock.find(item=>item.id==='massExpansionS').massKg);
  assert.equal(describeLoadout(fit.id).hull.cargoCrates,fit.hull.cargoCrates);
  assert.equal(describeLoadout(fit.id).hull.outfitMassKg,fit.hull.outfitMassKg);
  // A hold of 14 cannot give up 15 or 40.
  assert.equal(replacementFit(base,'massExpansionM'),undefined);
  assert.equal(replacementFit(base,'massExpansionL'),undefined);
  // The Caravan can give up 40.
  const caravan=describeLoadout('caravan-hauler'),big=replacementFit(caravan,'massExpansionL');
  assert.equal(big.hull.cargoCrates,160-40);assert.equal(big.hull.outfitMassKg,caravan.hull.outfitMassKg+4400);
  // The shared hull data is untouched.
  assert.equal(describeLoadout('meridian-courier').hull.cargoCrates,14);
  // Ids written before the slot existed still resolve.
  assert.ok(describeLoadout('meridian-courier~precisionEmitter~compactScreen'));
});

// Any expansion fits any hull that can spare the units; none is sold with a hull-specific rule.
test('every hull that can spare the units can take each expansion, and no hull is allowed to go negative',()=>{
  const seen=new Set();
  for(const sale of shipSales){
    const base=describeLoadout(sale.loadoutId);
    for(const id of expansions){
      const units=outfitStock.find(item=>item.id===id).holdUnits,fit=replacementFit(base,id);
      if(base.hull.cargoCrates>=units){assert.ok(fit,sale.hullId+' '+id);seen.add(id);assert.ok(fit.hull.cargoCrates>=0);}
      else assert.equal(fit,undefined,sale.hullId+' '+id);
    }
  }
  assert.equal(seen.size,expansions.length);
});

function shopper(loadout='meridian-courier',portId='station'){
  const world=createWorld();addPilot(world,'p','Shopper',loadout);
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId});
  pilot.account.credits=5000;
  let id=0;
  const order=(action,fields={},hangar={})=>shipShopOrder(pilot,{action,id:++id,...fields},{hangar},'epsilon',world);
  const testOrder=(action,fields={})=>shipShopOrder(pilot,{action,id:++id,...fields},testHangar({hangar:{}}),'epsilon',world);
  const item=outfitId=>pilot.account.items.find(entry=>entry.outfitId===outfitId);
  return {world,pilot,order,testOrder,item};
}

test('training scales remaining cargo and original fitting mass separately, without changing actual weight',()=>{
  const ranks={'cargo-1':5,'mass-1':5};
  const base=describeLoadout('meridian-courier');
  const plain=replacementFit(replacementFit(base,'massExpansionS'),'regimePlating_e');
  const fit=replacementFit(replacementFit(describeLoadout(base.id,ranks),'massExpansionS'),'regimePlating_e');
  assert.equal(plain.id,fit.id);
  assert.equal(fit.hull.cargoCrates,plain.hull.cargoCrates+Math.round(plain.hull.cargoCrates*.25));
  assert.equal(fit.hull.outfitMassKg,plain.hull.outfitMassKg+base.hull.outfitMassKg*.1);
  assert.equal(fit.hull.salvageCapacityKg,plain.hull.salvageCapacityKg);
  assert.equal(fit.massKg,plain.massKg);
  assert.deepEqual(fit.drive,plain.drive);
  assert.equal(trainingHull(fit.hull,ranks),fit.hull);
  assert.equal(trainingHull(fit.hull,{}).cargoCrates,plain.hull.cargoCrates);
  assert.equal(combatSystems(fit,{}).cargoCapacity,plain.hull.cargoCrates);
  assert.equal(combatSystems(plain,{training:{ranks}}).cargoCapacity,fit.hull.cargoCrates);
  assert.equal(trainingHull({...base.hull,cargoCrates:1},{'cargo-1':1}).cargoCrates,2);
  assert.equal(trainingHull({...base.hull,cargoCrates:0},ranks).cargoCrates,0);
  assert.equal(replacementFit(describeLoadout(base.id,ranks),'massExpansionM'),undefined,'bonus space cannot itself be converted');
});

test('a heavier fit is legal only for the trained pilot, including shop, previews, join and ship switching',()=>{
  const {pilot,testOrder,world}=shopper('meridian-surveyor');
  const ranks={'mass-1':5,'cargo-1':5};
  pilot.account.training={ranks};
  const before=resolvePilotLoadout(pilot);
  const preview=replacementPreview(before,'heavyLauncher');
  assert.ok(preview.fit);
  testOrder('buyOutfit',{outfitId:'heavyLauncher'});
  assert.equal(pilot.loadoutId,preview.fit.id,pilot.account.receipt);
  assert.equal(resolvePilotLoadout(pilot),preview.fit);
  assert.equal(describeLoadout(pilot.loadoutId),undefined);
  ranks['mass-1']=1;
  assert.equal(describeLoadout(pilot.loadoutId,ranks),undefined);
  assert.ok(replacementFit(before,'heavyLauncher'),'cache kept its own rank snapshot');
  ranks['mass-1']=5;
  addPilot(world,'returning','Returning',pilot.loadoutId,ranks);
  assert.equal(world.pilots.get('returning').cargoCapacity,before.hull.cargoCrates);
  testOrder('buyFleetHull',{hullId:'frontier'});
  const shipId=pilot.account.parkedShips[0].id;
  testOrder('switchHull',{shipId});
  assert.equal(pilot.hullId,'frontier');
  pilot.account.crates=before.hull.cargoCrates;
  testOrder('switchHull',{shipId:pilot.account.parkedShips.find(ship=>ship.loadoutId===preview.fit.id).id});
  assert.equal(pilot.loadoutId,preview.fit.id,pilot.account.receipt);
  assert.equal(pilot.cargoCapacity,before.hull.cargoCrates);
});

test('market and hold converters honor the trained limit and refuse overflow',()=>{
  const {pilot,order,world}=shopper();
  pilot.account.training={ranks:{'cargo-1':5}};
  order('buyOutfit',{outfitId:'massExpansionS'});
  const capacity=resolvePilotLoadout(pilot).hull.cargoCrates;
  assert.ok(capacity>describeLoadout(pilot.loadoutId).hull.cargoCrates);
  assert.equal(pilot.cargoCapacity,capacity);
  pilot.account.crates=capacity-1;
  serviceOrder(pilot,{id:2,action:'buy'},world);
  assert.equal(pilot.account.crates,capacity);
  serviceOrder(pilot,{id:3,action:'buy'},world);
  assert.equal(pilot.account.crates,capacity);
});

test('ordinary outfitters sell the expansions and the real shop path fits and unfits them',()=>{
  for(const portId of ['station','harbor','spur']){
    const {pilot}=shopper('meridian-courier',portId);
    const offered=dealerOutfits(pilot,portById.get(portId).services.hangar,'epsilon').map(item=>item.id);
    for(const id of expansions)assert.ok(offered.includes(id),portId+' sells '+id);
  }
  const {pilot,order,item}=shopper();
  const credits=pilot.account.credits,price=outfitStock.find(entry=>entry.id==='massExpansionS').price;
  assert.equal(pilot.cargoCapacity,14);assert.equal(resolvePilotLoadout(pilot).hull.outfitMassKg,2050);
  order('buyOutfit',{outfitId:'massExpansionS'});
  assert.equal(pilot.account.credits,credits-price,pilot.account.receipt);
  assert.equal(pilot.cargoCapacity,9);
  assert.equal(resolvePilotLoadout(pilot).hull.outfitMassKg,2600);
  assert.equal(item('massExpansionS').rarity,'Regular');
  order('storeItem',{itemId:item('massExpansionS').id});
  assert.match(pilot.account.receipt,/returned to inventory/);
  assert.equal(pilot.cargoCapacity,14,'unfitting restores the hold');
  assert.equal(resolvePilotLoadout(pilot).hull.outfitMassKg,2050,'and the fitting capacity');
  // Fitting it again from inventory works the same way.
  order('fitItem',{itemId:item('massExpansionS').id});
  assert.equal(pilot.cargoCapacity,9);
});

test('fitting is refused, and nothing is charged, while cargo aboard would no longer fit',()=>{
  const {pilot,order}=shopper();
  pilot.account.crates=12;
  const credits=pilot.account.credits;
  order('buyOutfit',{outfitId:'massExpansionS'});
  assert.match(pilot.account.receipt,/would not fit the converted hold/);
  assert.equal(pilot.cargoCapacity,14);assert.equal(pilot.account.credits,credits);
  assert.equal(pilot.account.items?.length??0,0);
  assert.equal(pilot.account.crates,12);
  pilot.account.crates=9; // exactly the 9 units that remain
  order('buyOutfit',{outfitId:'massExpansionS'});
  assert.equal(pilot.cargoCapacity,9,pilot.account.receipt);
  // Mission cargo and ordinary goods count too.
  const second=shopper();second.pilot.account.commodityCargo={'machine-spares':5}; // 10 units
  second.order('buyOutfit',{outfitId:'massExpansionS'});
  assert.equal(second.pilot.cargoCapacity,14);
  // A 15-unit conversion is refused on a 14-unit hold, with a reason.
  const third=shopper();
  third.order('buyOutfit',{outfitId:'massExpansionM'});
  assert.equal(third.pilot.cargoCapacity,14);assert.equal(third.pilot.account.credits,5000);
});

test('unfitting is refused while the remaining equipment would exceed the smaller fitting capacity',()=>{
  const {pilot,testOrder,item}=shopper();
  testOrder('buyOutfit',{outfitId:'massExpansionS'});
  for(const outfitId of ['surveyLance','regimePlating','houseDrive','gimbalJets','houseReactor','gateScanner'])testOrder('buyOutfit',{outfitId});
  const heavy=resolvePilotLoadout(pilot);
  assert.ok(heavy.massKg>2050&&heavy.massKg<=2600,'fitted mass '+heavy.massKg+' needs the expansion');
  assert.equal(pilot.cargoCapacity,9);
  const loadout=pilot.loadoutId,mounts=structuredClone(pilot.account.hardwareMounts);
  testOrder('storeItem',{itemId:item('massExpansionS').id});
  assert.match(pilot.account.receipt,/Cannot unfit/);
  assert.match(pilot.account.receipt,/Mass exceeds capacity/);
  assert.equal(pilot.loadoutId,loadout);assert.equal(pilot.cargoCapacity,9);
  assert.deepEqual(pilot.account.hardwareMounts,mounts);
  // Take the weight off first and the hold comes back.
  testOrder('storeItem',{itemId:item('regimePlating').id});
  testOrder('storeItem',{itemId:item('surveyLance').id});
  testOrder('storeItem',{itemId:item('gateScanner').id});
  testOrder('storeItem',{itemId:item('massExpansionS').id});
  assert.match(pilot.account.receipt,/returned to inventory/);
  assert.equal(pilot.cargoCapacity,14);
  const slot=restoreHardwarePreview(heavy,{mount:'hold'});
  assert.ok(slot.limits.length,'the fit-level preview reports why');
});
