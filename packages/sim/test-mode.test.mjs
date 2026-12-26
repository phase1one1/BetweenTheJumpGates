import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {dealerOutfits,testHangar} from './ship-shop.mjs';
import {testShipSales,flightLoadouts,describeLoadout,replacementPreview} from './flight-content.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {activateMageTool} from './mage-tools.mjs';
import {eliteDesigns,eliteDesignOfItem} from './elite-uniques.mjs';
import {getFittingOutfit} from './flight-content.mjs';

test('test shops supply every flyable hull and catalog outfit at a restricted landing with zero credits',()=>{
  const world=createWorld();
  addPilot(world,'review','Review','meridian-courier');
  const pilot=world.pilots.get('review');
  const port=[...portById.values()].find(p=>p.systemId==='epsilon' && p.id!=='station');
  Object.assign(pilot,{portId:port.id,docked:true});
  Object.assign(world,{testMode:true,tradeRestricted:true});
  Object.assign(pilot.account,{credits:0,localHeat:{epsilon:5}});
  let id=100;
  const buy=(action,fields)=>serviceOrder(pilot,{action,id:++id,...fields},world);
  assert.deepEqual(new Set(testShipSales.map(s=>s.hullId)),new Set(flightLoadouts.map(f=>f.hullId)));
  for(const sale of testShipSales)buy('buyFleetHull',{hullId:sale.hullId});
  assert.equal(pilot.account.parkedShips.length,testShipSales.length);
  const items=dealerOutfits(pilot,testHangar(port.services).hangar,world.systemId);
  assert.ok(items.some(i=>i.rarity==='Unique'));
  let auxiliary;
  for(const item of items){
    pilot.account.items=[];delete pilot.account.hardwareMounts;pilot.loadoutId='meridian-courier';
    assert.equal(item.price,0);
    // Fitting a weapon over the hull's own gun also moves that gun into the locker as a factory-issue item.
    const owned=()=>pilot.account.items.filter(i=>!i.factoryIssue);
    const count=owned().length;
    buy('buyOutfit',{outfitId:item.id});
    if(owned().length===count){assert.match(pilot.account.receipt,/mass/);continue;}
    assert.equal(owned().length,count+1,item.id+' '+pilot.account.receipt);
    if(item.template==='focus' && item.rarity==='Unique')auxiliary=owned().at(-1);
    assert.equal(pilot.account.credits,0);
  }
  const aux=auxiliary;pilot.account.items=[aux];
  buy('fitItem',{itemId:aux.id});
  assert.equal(pilot.account.installedItemId,aux.id);
  world.testMode=false;
  buy('buyFleetHull',{hullId:'frontier',testMode:true});
  assert.equal(pilot.account.parkedShips.length,testShipSales.length);
});

test('each dealer hull can fly, fit and remove compatible test stock without spending credits',t=>{
  const port=[...portById.values()].find(p=>p.systemId==='epsilon' && p.id!=='station');
  const store=dealerOutfits({},testHangar(port.services).hangar,'epsilon');
  const totals={installed:0,factoryEquipped:0,incompatible:0,auxiliary:0,storageLimited:0};
  const reachable=new Set();let weaponsEmptied=0;
  for(const sale of testShipSales){
    const world=createWorld();
    assert.equal(world.testMode,false);
    world.testMode=true;
    addPilot(world,'buyer','Buyer');
    const pilot=world.pilots.get('buyer');
    Object.assign(pilot,{portId:port.id,docked:true});
    pilot.account.credits=0;
    let seq=0;
    const order=(action,fields)=>serviceOrder(pilot,{action,id:++seq,...fields},world);
    order('buyFleetHull',{hullId:sale.hullId});
    order('switchHull',{shipId:pilot.account.parkedShips[0].id});
    const stock=describeLoadout(pilot.loadoutId);
    assert.equal(stock.hullId,sale.hullId);
    for(const item of store){
      pilot.account.items=[];delete pilot.account.hardwareMounts;delete pilot.account.factoryIssued;
      Object.assign(pilot,{loadoutId:stock.id,maxAmmo:stock.secondary?.rounds??0});
      const pair=sale.hullId+' / '+item.id;
      // A weapon fitted over the hull's own gun also puts that gun in the locker (factory-issue item).
      const owned=()=>pilot.account.items.filter(i=>!i.factoryIssue);
      const count=owned().length;
      order('buyOutfit',{outfitId:item.id});
      const instance=owned().at(-1);
      if(owned().length===count){assert.match(pilot.account.receipt,/mass/,pair);totals.storageLimited++;continue;}
      assert.equal(owned().length,count+1,pair);
      assert.equal(pilot.account.credits,0,pair);
      if(item.category==='auxiliary'){
        order('fitItem',{itemId:instance.id});
        assert.equal(pilot.account.installedItemId,instance.id,pair);
        order('storeItem',{itemId:instance.id});
        totals.auxiliary++;
      }else{
        // A Rare or Unique grade bought here rolled boosts, so it is fitted under its boosted outfit id.
        const fitted=instance.outfitId??item.id;
        const preview=replacementPreview(stock,fitted);
        if(preview.fit){
          assert.equal(pilot.loadoutId,preview.fit.id,pair);
          assert.ok(describeLoadout(pilot.loadoutId).installed.some(i=>i.id===fitted),pair);
          order('storeItem',{itemId:instance.id});
          // Unfitting a weapon leaves its stock hardpoint empty (never refused for mass). The drive, reactor and thrusters are core
          // systems that are never left empty: unfitting them is refused and the replacement stays fitted.
          if(['drive','reactor','thrusters'].includes(item.category)){
            assert.equal(pilot.loadoutId,preview.fit.id,pair+' core system stays fitted');
            assert.match(pilot.account.receipt,/core system/,pair);
          }else if(pilot.loadoutId!==stock.id){
            assert.ok(item.weapon,pair+' only weapons leave an empty hardpoint');
            assert.ok(describeLoadout(pilot.loadoutId).installed.filter(i=>i.id===fitted).length<preview.fit.installed.filter(i=>i.id===fitted).length,pair+' unfitted');
            weaponsEmptied++;
          }
          order('fitItem',{itemId:instance.id});
          assert.equal(pilot.loadoutId,preview.fit.id,pair+' reinstall');
          if(pilot.maxAmmo>0){
            pilot.ammo=0;
            order('rearm',{});
            assert.equal(pilot.ammo,pilot.maxAmmo,pair+' rearm');
            assert.equal(pilot.account.credits,0,pair+' free ammunition');
          }
          if(item.category==='mage-utility'&&item.rarity!=='Elite Unique'){// elite-utilities.test.mjs activates the Elite tools
            pilot.docked=false;
            pilot.hull=pilot.maxHull-1;
            assert.equal(activateMageTool(pilot),false,pair+' normal authorization');
            assert.equal(activateMageTool(pilot,Date.now(),world.testMode),true,pair+' test activation');
            pilot.docked=true;
          }
          order('storeItem',{itemId:instance.id});
          totals.installed++;
        }else if(preview.installed){
          assert.ok(stock.installed.some(i=>i.id===item.id),pair);
          totals.factoryEquipped++;
        }else{
          assert.ok(preview.limits.length,pair+' must explain why');
          order('fitItem',{itemId:instance.id});
          assert.equal(pilot.loadoutId,stock.id,pair);
          totals.incompatible++;
          continue;
        }
      }
      reachable.add(item.id);
      if(!item.weapon&&!['drive','reactor','thrusters'].includes(item.category))assert.equal(pilot.loadoutId,stock.id,pair+' returned to factory fit');
    }
  }
  assert.ok(weaponsEmptied>0);
  assert.deepEqual(store.filter(item=>!reachable.has(item.id)).map(item=>item.id),[]);
  t.diagnostic(JSON.stringify({hulls:testShipSales.length,outfits:store.length,...totals}));
});

test('test mode sells every Elite Unique as the real item, and no ordinary dealer does',()=>{
  const world=createWorld();addPilot(world,'review','Review','meridian-courier');
  const pilot=world.pilots.get('review'),port=[...portById.values()].find(p=>p.systemId==='epsilon'&&p.id!=='station');
  Object.assign(pilot,{portId:port.id,docked:true});pilot.account.credits=0;world.testMode=true;
  const hangar=testHangar(port.services).hangar;let id=500;
  for(const design of eliteDesigns){
    pilot.account.items=[];delete pilot.account.hardwareMounts;pilot.loadoutId='meridian-courier';
    // A part built for one hull is listed only while that hull is flown.
    const hullId=design.kind==='hardware'&&getFittingOutfit(design.id).factoryHull;
    if(hullId){assert.ok(dealerOutfits({hullId},hangar,'epsilon').some(item=>item.id===design.id),design.id);continue;}
    const item=dealerOutfits(pilot,hangar,'epsilon').find(row=>row.id===design.id);
    assert.equal(item?.price,0,design.id);assert.equal(item.name,design.name);
    serviceOrder(pilot,{action:'buyOutfit',id:++id,outfitId:design.id},world);
    const bought=pilot.account.items.filter(row=>!row.factoryIssue);
    if(!bought.length){assert.match(pilot.account.receipt,/mass/,design.id);continue;}
    assert.equal(eliteDesignOfItem(bought[0])?.id,design.id,pilot.account.receipt);assert.equal(bought[0].testModePurchase,true);
  }
  assert.ok(!dealerOutfits(pilot,{...hangar,testMode:false},'epsilon').some(item=>item.rarity==='Elite Unique'));
});
