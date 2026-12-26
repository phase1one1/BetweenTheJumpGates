import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {standingBand} from './faction-standing.mjs';
import {suppliers,unionQuote,standingNotices} from './faction-benefits.mjs';
import {outfitStock,shipSales} from './flight-content.mjs';
import {exchangePrice} from './faction-duty.mjs';
import {outfitAvailable} from './ship-shop.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {buildMissionResult} from './mission-result.mjs';
import {repairPrice} from './repair-price.mjs';

test('public band edges include their exact thresholds',()=>{
  assert.deepEqual([-60,-59,-30,-29,-15,-14,14,15,39,40,74,75].map(standingBand),
    ['enemy','hostile','hostile','suspicious','suspicious','neutral','neutral','friendly','friendly','trusted','trusted','ally']);
});
test('supplier stock is personal, and never overrules an embargo',()=>{
  for(const [faction,{port,item,required}] of Object.entries(suppliers)){
    const {services,systemId}=portById.get(port),gear=outfitStock.find(row=>row.id===item);
    assert.ok(gear,item);
    const can=(points,hangar=services.hangar)=>outfitAvailable({portId:port,account:{missionStanding:{[faction]:points}}},hangar,systemId,gear,{});
    assert.ok(!can(required-1),faction);
    assert.ok(can(required),faction);
    assert.ok(!can(75,{...services.hangar,missionStock:{outfits:{[item]:0}}}),faction);
  }
});
test('licensed purchases debit the same dealer quote for a parked hull at both extremes',()=>{
  const world=createRegion().get('narn'),sale=shipSales.find(row=>row.hullId==='frazi');
  for(const narn of [-50,50]){
    const id='pilot'+narn;
    addPilot(world,id,id,'aurora-standard');
    const p=world.pilots.get(id);
    Object.assign(p,{docked:true,portId:'narn-port'});
    Object.assign(p.account,{credits:5000,missionLicenses:{narn:2},missionStanding:{narn}});
    const due=exchangePrice(p,sale);
    assert.equal(due<sale.price,narn>0);
    serviceOrder(p,{id:1,action:'buyFleetHull',hullId:'frazi'},world);
    assert.equal(5000-p.account.credits,due,p.account.receipt);
  }
});
test('civilian repair terms apply per pilot through the real berth without touching base prices',()=>{
  const world=createRegion().get('epsilon'),services=portById.get('station').services,base=services.hangar.repair;
  for(const civilian of [-20,0,15,40]){
    const id='pilot'+civilian;
    addPilot(world,id,id);
    const p=world.pilots.get(id);
    Object.assign(p,{docked:true,portId:'station',armor:1,hull:1});
    Object.assign(p.account,{credits:5000,missionStanding:{civilian}});
    const due=repairPrice(p,unionQuote(services,p.account,'station').hangar.repair);
    assert.equal(Math.sign(repairPrice(p,base)-due),Math.sign(civilian));
    serviceOrder(p,{id:1,action:'repair'},world);
    assert.equal(5000-p.account.credits,due,p.account.receipt);
    assert.equal(services.hangar.repair,base);
  }
});
test('journal records only net thresholds and leaves legacy signed deltas intact',()=>{
  const rows=[{faction:'narn',amount:1,before:39,after:40}];
  const result=buildMissionResult({run:{id:'demo',definitionId:'demo',stage:'success'},definition:{},reputation:rows});
  assert.match(result.effects[0],/^Standing · Narn Regime \+1 \(now 40\)\. The Frazi Siege is on sale at Narn\.$/);
  assert.deepEqual(result.reputation,[{faction:'narn',amount:1}]);
  assert.deepEqual(standingNotices([...rows,{faction:'narn',before:40,after:39}]),[]);
});
