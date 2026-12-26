import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {createRegion} from './regional.mjs';
import {describeLoadout,shipSales} from './flight-content.mjs';
import {eligibleSale,exchangePrice,variantReason} from './faction-duty.mjs';
import {factionShips} from './faction-ships.mjs';
import {hardwareInstalled} from './hardware-inventory.mjs';
import {pilotTrainingXpForLevel} from './pilot-training.mjs';
import {portById,serviceOrder} from './port-services.mjs';
import {outfitAvailable,tradeCredit,tradeQuote} from './ship-shop.mjs';
import {outfitResaleQuote} from './bonded-storage.mjs';

function yard(sale,region=createRegion()){
  const portId=sale.ports[0],world=region.get(portById.get(portId).systemId);
  const id=sale.variantId;
  addPilot(world,id,id,'meridian-courier');
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{portId,docked:true});
  const a=pilot.account;
  Object.assign(a,{credits:10000,missionStanding:{[sale.faction]:sale.minStanding},
    missionLicenses:sale.vendor?{[sale.vendor]:sale.level}:{},
    missionReceipts:sale.faction==='ranger'?[{missionId:'ranger-long-watch',outcome:'success',choices:['hold']}]:[]});
  a.training={xp:pilotTrainingXpForLevel(sale.minPilotLevel??1),ranks:{}};
  const buy=(fields={})=>serviceOrder(pilot,{action:'buyFleetHull',id:(a.lastOrder??0)+1,hullId:sale.hullId,variantId:id,...fields},world);
  return {world,pilot,a,buy};
}

test('every home yard sells the quoted package at its threshold and the ordinary hull below it',()=>{
  const region=createRegion();
  assert.equal(new Set(factionShips.map(s=>s.loadoutId)).size,factionShips.length);
  for(const sale of factionShips){
    const {pilot,a,buy,world}=yard(sale,region);
    const base=shipSales.find(s=>s.hullId===sale.hullId);
    assert.notEqual(base.loadoutId,sale.loadoutId);
    a.missionStanding[sale.faction]--;
    assert.equal(eligibleSale(pilot,sale),false);
    assert.match(variantReason(pilot,sale),/standing/);
    const start=a.credits;
    buy();
    assert.equal(a.credits,start);
    assert.equal(a.parkedShips?.length??0,0);
    buy({variantId:undefined});
    assert.equal(a.parkedShips?.[0].loadoutId,base.loadoutId,a.receipt);
    a.missionStanding[sale.faction]++;
    const due=exchangePrice(pilot,sale),before=a.credits;
    const delta=due-exchangePrice(pilot,base);
    assert.ok(delta>0&&delta<sale.components.reduce((sum,item)=>sum+item.price,0));
    const port=portById.get(pilot.portId);
    for(const part of sale.components)assert.ok(outfitAvailable(pilot,port.services.hangar,port.systemId,part,{}),part.name);
    buy();
    assert.equal(before-a.credits,due,sale.name+' · '+a.receipt);
    const parked=a.parkedShips[1];
    assert.equal(parked.loadoutId,sale.loadoutId);
    assert.notEqual(pilot.hullId,sale.hullId);
    assert.equal(Object.keys(parked.hardwareMounts).length,sale.components.length);
    for(const part of sale.components){
      const slot=describeLoadout(parked.loadoutId).fit.find(m=>m.outfit===part.id);
      const key=parked.hardwareMounts[slot.mount].itemId;
      assert.ok(hardwareInstalled(a,key));
      assert.equal(a.items.find(i=>i.id===key).outfitId,part.id);
    }
    a.missionStanding[sale.faction]=-100;
    serviceOrder(pilot,{id:a.lastOrder+1,action:'switchHull',shipId:parked.id},world);
    assert.equal(pilot.loadoutId,sale.loadoutId,a.receipt);
    assert.deepEqual(a.hardwareMounts,parked.hardwareMounts);
  }
});

test('even the best exchange terms leave no profit on the hull or reselling its kit',()=>{
  const region=createRegion();
  for(const sale of factionShips){
    const {pilot,a,buy,world}=yard(sale,region);
    a.missionStanding[sale.faction]=100;
    a.missionStanding.minbari=100;
    if(sale.hullId==='nial'){
      serviceOrder(pilot,{id:1,action:'tradeHull',hullId:'flyer'},world);
      assert.equal(pilot.hullId,'flyer',a.receipt);
    }
    const price=exchangePrice(pilot,sale);
    buy({action:'tradeHull'});
    assert.equal(pilot.loadoutId,sale.loadoutId,a.receipt);
    const hullValue=tradeCredit(pilot);
    const ids=Object.values(a.hardwareMounts).map(row=>row.itemId);
    serviceOrder(pilot,{id:a.lastOrder+1,action:'tradeHull',hullId:'meridian'},world);
    assert.equal(pilot.hullId,'meridian',a.receipt);
    const buyback=ids.map(id=>outfitResaleQuote(pilot,a.items.find(item=>item.id===id)).priceCr);
    assert.ok(buyback.every(n=>n>0),sale.name);
    const kitValue=buyback.reduce((sum,n)=>sum+n,0);
    assert.ok(kitValue<sale.gearPrice && hullValue+kitValue<price,sale.name);
  }
});

test('a package never bypasses licence, training, commission or issuing port',()=>{
  const region=createRegion();
  for(const sale of factionShips){
    const {pilot,a,buy}=yard(sale,region);
    const start=a.credits;
    assert.equal(eligibleSale({...pilot,portId:'station'},sale),false);
    buy({hullId:'meridian'});
    buy({variantId:'unknown'});
    buy({action:'purchaseHull'});
    if(sale.minPilotLevel){a.training.xp=0;buy();a.training.xp=pilotTrainingXpForLevel(sale.minPilotLevel);}
    if(sale.faction==='ranger'){a.rangerCommissionWithdrawn=true;buy();}
    if(sale.level>2){a.missionLicenses={};buy();}// a Trusted pilot already holds the basic licence
    assert.equal(a.credits,start,sale.name);
    assert.equal(a.parkedShips?.length??0,0);
  }
});

test('trade respects component and hull limits, preserves the installed kit and allows unfitting',()=>{
  const sale=factionShips.find(s=>s.faction==='earth');
  const {pilot,a,buy,world}=yard(sale);
  const [first,second]=sale.components;
  world.missionStock={hulls:{[sale.hullId]:1},outfits:{[first.id]:1,[second.id]:0}};
  const start=a.credits,due=tradeQuote(pilot,sale);
  buy({action:'tradeHull'});
  assert.equal(a.credits,start);
  assert.equal(world.missionStock.outfits[first.id],1);
  world.missionStock.outfits[second.id]=1;
  buy({action:'tradeHull'});
  assert.equal(start-a.credits,due,a.receipt);
  assert.equal(pilot.loadoutId,sale.loadoutId);
  assert.equal(world.missionStock.hulls[sale.hullId],0);
  for(const part of sale.components)assert.equal(world.missionStock.outfits[part.id],0);
  const item=a.items.find(i=>i.outfitId===first.id);
  assert.ok(hardwareInstalled(a,item.id));
  serviceOrder(pilot,{action:'storeItem',id:a.lastOrder+1,itemId:item.id},world);
  assert.ok(!hardwareInstalled(a,item.id),a.receipt);
  assert.ok(describeLoadout(pilot.loadoutId).fit.some(m=>m.outfit===second.id));
});
