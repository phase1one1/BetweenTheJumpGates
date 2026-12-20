// The fitted auxiliary belongs to its hull (owner bug 2026-11-28: a Sun-Hawk bought at the Shipyard showed the old ship's
// Unique auxiliary as installed). Real ports, real hulls, real auxiliary designs, through the room's serviceOrder entry point.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {ports,serviceOrder} from './port-services.mjs';
import {stocked,tradeQuote} from './ship-shop.mjs';
import {eligibleSale} from './faction-duty.mjs';
import {shipSales,describeLoadout} from './flight-content.mjs';
import {gearTemplates,installedItem} from './loot-items.mjs';
import {hardwareInstalled} from './hardware-inventory.mjs';
import {settleInstalledAuxiliaries} from '../../apps/server/sortie-save.mjs';

const port=ports.find(p=>stocked(p.services.hangar,'shipyard')&&stocked(p.services.hangar,'outfitter')&&!p.services.hangar.testMode);
function seat(){
  const world=createWorld(port.systemId);addPilot(world,'p','Pilot','meridian-courier');
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:port.id});pilot.account.credits=1_000_000;
  let id=0;
  const order=(action,fields={})=>{pilot.account.receipt='';
    serviceOrder(pilot,{id:++id,action,expectedShipId:pilot.account.activeShipId,expectedShipGeneration:pilot.account.activeShipGeneration,
      expectedRevision:pilot.account.activeRetrofit?.revision??0,...fields},world);return pilot.account.receipt;};
  return {pilot,order};
}
const design=gearTemplates.find(g=>g.uniqueName)??gearTemplates[0];
const unique={id:'aux-unique',template:design.template,name:design.uniqueName??design.name,category:design.category,rarity:'Unique',tradeable:true,stat:design.baseStat,namedId:design.namedId};
function fittedShip(){
  const s=seat();
  s.pilot.account.items=[structuredClone(unique)];
  s.order('fitItem',{itemId:unique.id});
  assert.equal(s.pilot.account.installedItemId,unique.id,'setup: the auxiliary is installed');
  return s;
}
const other=pilot=>shipSales.find(sale=>!sale.commissionOnly&&sale.hullId!==pilot.hullId&&(!sale.vendor||port.id===sale.vendor+'-port')&&
  stocked(port.services.hangar,'shipyard',sale.hullId)&&eligibleSale(pilot,sale)&&tradeQuote(pilot,sale)<=pilot.account.credits);

test('trading in a hull sends the fitted auxiliary to the locker; the new ship starts bare',()=>{
  const {pilot,order}=fittedShip(),sale=other(pilot);
  const r=order('tradeHull',{hullId:sale.hullId});
  assert.equal(pilot.hullId,sale.hullId,r);
  assert.equal(pilot.account.installedItemId,undefined);
  assert.equal(installedItem(pilot),undefined);
  assert.ok(pilot.account.items.some(i=>i.id===unique.id),'the auxiliary is still owned, in the locker');
  assert.equal(hardwareInstalled(pilot.account,unique.id),false);
});

test('buying a fleet hull and boarding it leaves the auxiliary with the old hull, and it comes back on return',()=>{
  const {pilot,order}=fittedShip(),sale=other(pilot),oldId=pilot.account.activeShipId,oldLoadout=pilot.loadoutId;
  order('buyFleetHull',{hullId:sale.hullId});
  const parked=pilot.account.parkedShips.find(s=>s.id!==oldId&&s.loadoutId===sale.loadoutId);
  assert.ok(parked,'new hull parked');
  const r=order('switchHull',{shipId:parked.id});
  assert.equal(pilot.hullId,describeLoadout(sale.loadoutId).hullId,r);
  assert.equal(pilot.account.installedItemId,undefined,'nothing from the old ship is installed on the new one');
  assert.equal(installedItem(pilot),undefined);
  assert.equal(pilot.account.parkedShips.find(s=>s.loadoutId===oldLoadout).installedItemId,unique.id,'the old hull keeps its auxiliary');
  const back=pilot.account.parkedShips.find(s=>s.loadoutId===oldLoadout);
  order('switchHull',{shipId:back.id});
  assert.equal(pilot.loadoutId,oldLoadout);
  assert.equal(pilot.account.installedItemId,unique.id,'the auxiliary returns with its hull');
  assert.equal(pilot.account.parkedShips.some(s=>s.installedItemId),false);
});

test('the Hull exchange (purchaseHull) also leaves the auxiliary in the locker',()=>{
  const {pilot,order}=fittedShip(),sale=other(pilot);
  const r=order('purchaseHull',{hullId:sale.hullId});
  assert.equal(pilot.hullId,sale.hullId,r);
  assert.equal(pilot.account.installedItemId,undefined);
  assert.ok(pilot.account.items.some(i=>i.id===unique.id));
});

test('save compatibility: old accounts with one account-wide installedItemId load unchanged; dangling and duplicate claims are dropped',()=>{
  const old={account:{items:[{id:'a'},{id:'b'}],installedItemId:'a',parkedShips:[{id:'s1',loadoutId:'meridian-courier'}]}};
  settleInstalledAuxiliaries(old);
  assert.equal(old.account.installedItemId,'a');
  const dangling={account:{items:[{id:'a'}],installedItemId:'gone',parkedShips:[{id:'s1',installedItemId:'a'},{id:'s2',installedItemId:'a'},{id:'s3',installedItemId:'zzz'}]}};
  settleInstalledAuxiliaries(dangling);
  assert.equal(dangling.account.installedItemId,undefined);
  assert.deepEqual(dangling.account.parkedShips.map(s=>s.installedItemId),['a',undefined,undefined]);
  const both={account:{items:[{id:'a'}],installedItemId:'a',parkedShips:[{id:'s1',installedItemId:'a'}]}};
  settleInstalledAuxiliaries(both);
  assert.equal(both.account.parkedShips[0].installedItemId,undefined);assert.equal(both.account.installedItemId,'a');
  assert.doesNotThrow(()=>settleInstalledAuxiliaries({}));
});
