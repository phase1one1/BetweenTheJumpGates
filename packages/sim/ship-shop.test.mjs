import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout,outfitStock,replacementFit,replacementPreview,flightLoadouts} from './flight-content.mjs';
import {shipShopOrder,tradeQuote} from './ship-shop.mjs';

test('blocked purchases preview the replacement and explain the limiting mount or capacity',()=>{
  // No internal slot size rule (owner 2026-11-28): a size 2 shield is limited only by the slot type and fitting mass.
  assert.doesNotMatch(replacementPreview(describeLoadout('meridian-courier'),'escortScreen').limits?.join(' ') ?? '',/size/);
  for(const [loadout,outfit,reason] of [
    ['meridian-surveyor','heavyLauncher',/Mass exceeds capacity by \d+ kg/],
  ]){
    const current=describeLoadout(loadout),preview=replacementPreview(current,outfit);
    assert.equal(replacementFit(current,outfit),undefined);
    assert.equal(preview.fit,undefined);
    assert.ok(preview.projected.installed.some(i=>i.id===outfit));
    assert.match(preview.limits.join(' '),reason);
  }
});

test('legacy volume metadata does not restrict fitting',()=>{
  const preview=replacementPreview(describeLoadout('mage-mirage'),'mediumLauncher');
  assert.ok(preview.projected);
  assert.doesNotMatch(preview.limits.join(' '),/Volume|m³/);
  assert.match(preview.limits.join(' '),/Mass exceeds capacity/);
});

function setup() {
  const w=createWorld();addPilot(w,'p','Shopper','meridian-courier');
  const p=w.pilots.get('p');Object.assign(p,{docked:true,portId:'station'});
  p.account.credits=1000;
  let id=0;
  const order=(action,fields={},hangar={})=>shipShopOrder(p,{action,id:++id,...fields},{hangar},'epsilon');
  return {p,order};
}
test('parked ships retain their fit, ammunition, location and damage across switching and account serialization',()=>{
  const {p,order}=setup();p.hull=7;p.ammo=2;p.account.crates=1;
  order('buyOutfit',{outfitId:'pulseHead'});
  order('buyFleetHull',{hullId:'frontier',price:0});
  assert.equal(p.account.credits,760);
  assert.equal(p.hullId,'meridian');
  const source=p.loadoutId;
  const shipId=p.account.parkedShips[0].id;
  p.portId='harbor';order('switchHull',{shipId});assert.equal(p.hullId,'meridian');
  p.portId='station';order('switchHull',{shipId});assert.equal(p.hullId,'frontier');
  p.hull=17;p.account=JSON.parse(JSON.stringify(p.account));
  const returningId=p.account.parkedShips.find(ship=>ship.loadoutId===source).id;
  order('switchHull',{shipId:returningId});
  assert.equal(p.loadoutId,source);assert.equal(p.ammo,2);assert.equal(p.hull,7);
  assert.equal(p.account.parkedShips[0].hull,17);assert.equal(p.account.crates,1);
});
test('component swaps change firing and shield parameters while preserving condition, auxiliary loot and ammo',()=>{
  const {p,order}=setup();p.account.installedItemId='loot-1';p.shield=p.maxShield/2;p.ammo=4;
  order('buyOutfit',{outfitId:'pulseHead'});
  order('buyOutfit',{outfitId:'compactScreen'});
  const fit=describeLoadout(p.loadoutId);
  assert.equal(fit.primary.id,'pulse');assert.equal(fit.recharge,13);
  assert.equal(p.maxShield,53);assert.equal(p.shield,26.5);assert.equal(p.ammo,4);
  assert.equal(p.account.installedItemId,'loot-1');assert.equal(p.account.credits,886);
  // No internal size rule (owner 2026-11-28): the size 2 Escort shield now fits the size 1 shield slot.
  order('buyOutfit',{outfitId:'escortScreen'});assert.equal(p.account.credits,816);
  order('buyOutfit',{outfitId:'escortScreen'});assert.equal(p.account.credits,816,'the installed outfit is not sold twice');
});
test('every offered replacement resolves to the same fit from its persisted ID',()=>{
  for(const base of flightLoadouts) for(const first of outfitStock) {
    const fit=replacementFit(base,first.id);
    if(!fit)continue;
    for(const second of outfitStock) {
      const next=replacementFit(fit,second.id);
      if(next)assert.equal(describeLoadout(next.id).id,next.id);
    }
  }
  assert.ok(describeLoadout('meridian-courier~precisionEmitter~compactScreen'));
  assert.equal(describeLoadout('meridian-courier~missingWeapon~compactScreen'),undefined);
});
test('local stock, warrants and faction eligibility bind server orders including legacy purchases',()=>{
  const {p,order}=setup();
  order('buyFleetHull',{hullId:'nial'});order('buyOutfit',{outfitId:'pulseHead'},{outfitter:false});
  order('buyFleetHull',{hullId:'frontier'},{shipyard:{stock:['lantern']}});
  assert.equal(order('purchaseHull',{hullId:'frontier'},{shipyard:false}),true);
  assert.equal(order('refit',{loadoutId:'meridian-courier~pulseHead~compactScreen'}),true);
  p.account.localHeat={epsilon:2};order('buyFleetHull',{hullId:'frontier'});
  assert.equal(p.account.credits,1000);assert.equal(p.account.parkedShips,undefined);
});
test('trade-ins take condition into account and enforce cargo capacity',()=>{
  const {p,order}=setup();p.hull=p.maxHull/2;p.account.crates=8; // more than the Kestrel's 6-unit hold
  order('tradeHull',{hullId:'kestrel'});assert.equal(p.account.credits,1000);
  p.account.crates=0;
  const quote=tradeQuote(p,{price:470,hullId:'kestrel'});
  order('tradeHull',{hullId:'kestrel'});
  assert.equal(p.account.credits,1000-quote);assert.equal(p.hull,p.maxHull/2);
  assert.equal(p.hullId,'kestrel');assert.equal(p.account.parkedShips,undefined);
});

test('starter and freight corridor dealers carry distinct valid stock and all civilian warrants have a delivery berth',async()=>{
  const {portById}=await import('./port-services.mjs');
  const {shipSales}=await import('./flight-content.mjs');
  const station=portById.get('station').services.hangar;
  const harbor=portById.get('harbor').services.hangar;
  const spur=portById.get('spur').services.hangar;
  for(const hangar of [station,harbor,spur]) {
    for(const id of hangar.shipyard.stock) assert.ok(shipSales.some(sale=>sale.hullId===id));
    for(const id of hangar.outfitter.stock) assert.ok(outfitStock.some(item=>item.id===id));
  }
  for(const id of ['swift','gantry','lantern']) assert.ok(station.shipyard.stock.includes(id));
  assert.ok(harbor.shipyard.stock.includes('lantern') && !spur.shipyard.stock.includes('lantern'));
  assert.ok(spur.outfitter.stock.includes('surveyLance') && !harbor.outfitter.stock.includes('surveyLance'));
});

test('a hull broker accepts stocked delivery warrants and blocks workshop actions, while a workshop refuses hull orders',async()=>{
  const {portById,serviceOrder}=await import('./port-services.mjs');
  const {p}=setup();const hangar=portById.get('station').services.hangar;
  const original={...hangar};let id=0;
  const submit=(action,extra={})=>serviceOrder(p,{id:++id,action,...extra});
  try {
    Object.assign(hangar,{shipyard:{stock:['swift']},outfitter:false});
    p.account.items=[{category:'certificate',id:'w',template:'swift'},{category:'weapon',id:'gun',template:'focus'}];
    p.account.installedItemId='gun';p.ammo=0;p.hull=1;
    for(const action of ['repair','rearm','refit','fitItem','storeItem'])submit(action,{loadoutId:'meridian-surveyor',itemId:'gun'});
    assert.equal(p.hull,1);assert.equal(p.ammo,0);assert.equal(p.account.installedItemId,'gun');assert.equal(p.account.credits,1000);
    Object.assign(hangar,{outfitter:{},shipyard:false});
    submit('purchaseHull',{hullId:'swift'});submit('redeemCertificate',{itemId:'w'});
    assert.equal(p.hullId,'meridian');assert.equal(p.account.items.length,2);
    Object.assign(hangar,{outfitter:false,shipyard:{stock:['swift']}});
    submit('redeemCertificate',{itemId:'w'});
    assert.equal(p.hullId,'meridian');assert.deepEqual(p.account.parkedShips.map(ship=>ship.loadoutId),['swift-standard']);assert.deepEqual(p.account.items.map(i=>i.id),['gun']);
  } finally {Object.assign(hangar,original);}
});

test('Nial sales require both pilot level and advanced Minbari licence',async()=>{
  const {portById,serviceOrder}=await import('./port-services.mjs');
  const {shipSales}=await import('./flight-content.mjs');
  const {eligibleSale}=await import('./faction-duty.mjs');
  const sale=shipSales.find(row=>row.hullId==='nial');assert.equal(sale.minPilotLevel,10);
  assert.ok(portById.get('minbar-port').services.hangar);
  for(const action of ['buyFleetHull','purchaseHull']){
    const {p}=setup();p.portId='minbar-port';p.account.credits=100000;p.account.missionLicenses={minbar:4};
    const order=(id)=>serviceOrder(p,{id,action,hullId:'nial'});
    assert.equal(eligibleSale(p,sale),false);order(1);assert.equal(p.hullId,'meridian');assert.equal(p.account.parkedShips?.length??0,0);
    p.account.training={xp:539};assert.equal(eligibleSale(p,sale),false);
    p.account.training.xp=540;p.account.missionLicenses.minbar=0;assert.equal(eligibleSale(p,sale),false);order(2);assert.equal(p.hullId,'meridian');
    p.account.missionLicenses.minbar=4;assert.equal(eligibleSale(p,sale),true);order(3);
    if(action==='buyFleetHull')assert.ok(p.account.parkedShips.some(ship=>ship.loadoutId===sale.loadoutId));
    else assert.equal(p.hullId,'nial');
  }
});

test('an order for a ship is honoured by any shipyard, licence or not, and a choice order delivers only a listed hull within its value',async()=>{
  const {serviceOrder}=await import('./port-services.mjs');
  const {shipOrderItem,shipChoiceOrderItem,orderHulls}=await import('./ship-orders.mjs');
  const {p}=setup();const flown=p.hullId;let id=0;
  const redeem=(itemId,hullId)=>serviceOrder(p,{id:++id,action:'redeemCertificate',itemId,...(hullId&&{hullId})});
  // Babylon 5 sells neither the Nial nor the Starfury, and this pilot holds no licence.
  p.account.items=[shipOrderItem('nial','n'),shipOrderItem('starfury','s')];
  redeem('n');redeem('s');
  assert.deepEqual(p.account.parkedShips.map(ship=>ship.loadoutId),['nial-retrofit','starfury-fleet']);
  assert.equal(new Set(p.account.parkedShips.map(ship=>ship.id)).size,2);assert.equal(p.hullId,flown);assert.equal(p.account.items.length,0);
  assert.throws(()=>shipChoiceOrderItem({hulls:['hyperion','omega'],maxValueCr:7200},'c'),/worth more/);
  assert.throws(()=>shipChoiceOrderItem({hulls:['white-star'],maxValueCr:7200},'c'),/commission/);
  const choice=shipChoiceOrderItem({hulls:['hyperion','tloth','vorchan'],maxValueCr:7200},'c');
  p.account.items=[choice];
  assert.deepEqual(orderHulls(choice),['hyperion','tloth','vorchan']);
  for(const wrong of [undefined,'omega','aurora']){redeem('c',wrong);assert.equal(p.account.items.length,1);assert.equal(p.account.parkedShips.length,2);assert.match(p.account.receipt,/Choose one/);}
  redeem('c','tloth');assert.equal(p.account.items.length,0);assert.equal(p.account.parkedShips.at(-1).loadoutId,'tloth-fleet');
});

test('unfitting a bought outfit returns it to the locker, and a full locker refuses without changing anything',()=>{
  const {p,order}=setup();
  order('buyOutfit',{outfitId:'pulseHead'});
  const bought=p.account.items.find(item=>item.outfitId==='pulseHead');
  assert.ok(bought,'bought outfit is an instance');
  assert.equal(Object.values(p.account.hardwareMounts).some(binding=>binding.itemId===bought.id),true);
  const capacity=describeLoadout(p.loadoutId).hull.salvageCapacityKg;
  const ballast=Array.from({length:Math.floor((capacity-100)/480)},(_,i)=>({id:'ballast-'+i,template:'hardware',category:'weapon',outfitId:'railgun',name:'Ballast'}));
  p.account.items.push(...ballast);
  const before=structuredClone({loadoutId:p.loadoutId,mounts:p.account.hardwareMounts,items:p.account.items});
  order('storeItem',{itemId:bought.id});
  assert.deepEqual({loadoutId:p.loadoutId,mounts:p.account.hardwareMounts,items:p.account.items},before,'refused unfit changes nothing');
  assert.match(p.account.receipt,/allowance|capacity|full/i);
  p.account.items.splice(p.account.items.indexOf(ballast[0]),ballast.length);
  order('storeItem',{itemId:bought.id});
  assert.equal(Object.values(p.account.hardwareMounts??{}).some(binding=>binding.itemId===bought.id),false,'unfit succeeds once the locker has room');
  assert.match(p.account.receipt,/returned to inventory/);
});
