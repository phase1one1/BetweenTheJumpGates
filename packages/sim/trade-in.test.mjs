// Trade-ins (owner 2026-12-03): the hull is credited at the same fraction a dealer pays for a loose outfit, scaled by condition;
// fitted outfits are never part of the price and always go to the locker, even past its capacity (allowed, with a warning).
// Real port, real hulls, real auxiliary design, through the room's serviceOrder entry point.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorld,addPilot} from './flight.mjs';
import {ports,serviceOrder} from './port-services.mjs';
import {stocked,tradeQuote,tradeCredit,tradeLockerOverKg,TRADE_CREDIT_FRACTION} from './ship-shop.mjs';
import {eligibleSale,exchangePrice} from './faction-duty.mjs';
import {shipSales,describeLoadout} from './flight-content.mjs';
import {gearTemplates} from './loot-items.mjs';
import {hardwareInstalled} from './hardware-inventory.mjs';
import {storageStatus,canStore} from './outfit-storage.mjs';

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
const lockerOf=loadoutId=>describeLoadout(loadoutId).hull.salvageCapacityKg;
const tradable=pilot=>shipSales.filter(sale=>!sale.commissionOnly&&sale.hullId!==pilot.hullId&&(!sale.vendor||port.id===sale.vendor+'-port')&&
  stocked(port.services.hangar,'shipyard',sale.hullId)&&eligibleSale(pilot,sale));

test('the trade credit matches the outfit resale fraction and falls with hull condition',()=>{
  const {resaleFraction}=JSON.parse(fs.readFileSync(new URL('../../content/systems/bonded-storage.json',import.meta.url),'utf8'));
  assert.equal(TRADE_CREDIT_FRACTION,resaleFraction,'a hull and a loose outfit sell back at the same fraction');
  const {pilot}=seat(),sale=tradable(pilot)[0];
  assert.ok(sale,'setup: this port sells another hull');
  const full=tradeCredit(pilot);
  assert.ok(full>0);
  assert.equal(tradeQuote(pilot,sale),Math.max(1,exchangePrice(pilot,sale)-full),'the quote is the new price less the credit');
  pilot.hull=pilot.maxHull/2;
  assert.ok(tradeCredit(pilot)<full,'a damaged hull is worth less');
  for(const [hull,maxHull] of [[NaN,100],[10,0],[Infinity,100]]){
    Object.assign(pilot,{hull,maxHull});
    assert.ok(Number.isFinite(tradeCredit(pilot))&&Number.isFinite(tradeQuote(pilot,sale)),'credit stays finite for hull '+hull+'/'+maxHull);
  }
});

test('a trade-in that overfills the locker still goes through, keeps the outfits and says the locker is over',()=>{
  const {pilot,order}=seat();
  const design=gearTemplates.find(g=>g.uniqueName)??gearTemplates[0];
  const aux={id:'aux-trade',template:design.template,name:design.uniqueName??design.name,category:design.category,rarity:'Unique',tradeable:true,stat:design.baseStat,namedId:design.namedId};
  pilot.account.items=[aux];
  order('fitItem',{itemId:aux.id});
  assert.equal(pilot.account.installedItemId,aux.id,'setup: the auxiliary is fitted');
  // Fill the locker to the brim with loose ballast, so the auxiliary has nowhere to go.
  const before=storageStatus(pilot);
  pilot.account.items.push({id:'ballast',template:'test-ballast',name:'Ballast',category:'cargo',massKg:before.remainingKg});
  assert.equal(storageStatus(pilot).remainingKg,0,'setup: the locker is full');
  const sale=tradable(pilot).find(s=>lockerOf(s.loadoutId)<=before.capacityKg&&tradeQuote(pilot,s)<=pilot.account.credits);
  assert.ok(sale,'setup: a hull with a locker no larger than this one');
  const over=tradeLockerOverKg(pilot,sale);
  assert.ok(over>0,'the preview reports the overflow');
  const receipt=order('tradeHull',{hullId:sale.hullId});
  assert.equal(pilot.hullId,sale.hullId,'the trade is allowed: '+receipt);
  assert.match(receipt,/over capacity/);
  assert.ok(pilot.account.items.some(i=>i.id===aux.id),'the auxiliary is still owned');
  assert.equal(hardwareInstalled(pilot.account,aux.id),false);
  assert.ok(Math.abs(storageStatus(pilot).overKg-over)<1e-6,'the locker is over by the previewed amount');
  assert.equal(canStore(pilot,{id:'more',template:'test-ballast',massKg:1}),false,'an over-full locker takes nothing more');
});

test('a trade-in that fits the locker reports no overflow',()=>{
  const {pilot,order}=seat(),sale=tradable(pilot).find(s=>tradeQuote(pilot,s)<=pilot.account.credits);
  assert.equal(tradeLockerOverKg(pilot,sale),0);
  assert.doesNotMatch(order('tradeHull',{hullId:sale.hullId}),/over capacity/);
  assert.equal(pilot.hullId,sale.hullId);
});
