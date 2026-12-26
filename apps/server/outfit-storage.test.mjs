import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {shippingContainers} from '../../packages/sim/loot-sources.mjs';
import {resolvePilotLoadout} from '../../packages/sim/flight-content.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {auxiliaryReactorSlot as auxiliary} from '../../packages/sim/systems-stock.mjs';
import {openMemoryPilotCampaign,saveSeatKey} from './sortie-save.mjs';

test('full outfit mass leaves quest deliveries pending and sends a shipping purchase to Bonded Storage',()=>{
  const region=createRegion(),world=region.get('epsilon');
  addPilot(world,'storage','Storage');const pilot=world.pilots.get('storage');
  Object.assign(pilot,{docked:true,portId:'station'});
  const existing={id:'legacy',massKg:100000,category:'outfit'};
  pilot.account.items=[existing];pilot.account.credits=100000;
  const earned={id:'quest-item',template:'focus',category:'outfit'};
  pilot.account.rewardLedger={sequence:1,issued:{quest:1},pending:[{key:'quest',destination:'station',item:earned}]};
  attachRewardLedger(region,Buffer.alloc(32));
  world.claimLoot(pilot);
  assert.equal(pilot.account.rewardLedger.pending.length,1);
  assert.deepEqual(pilot.account.items,[existing]);
  world.purchaseContainer(pilot,{containerId:shippingContainers[0].id,containerSequence:0});
  assert.equal(pilot.account.credits,100000-shippingContainers[0].price);
  assert.equal(pilot.account.containerSequence,1);
  assert.deepEqual(pilot.account.items,[existing]);
  assert.equal(pilot.account.bondedStorage.items.length,1);
  pilot.account.items=[];world.claimLoot(pilot);
  assert.deepEqual(pilot.account.items,[earned]);
  assert.equal(pilot.account.rewardLedger.pending.length,0);
});

test('a parked capital keeps its auxiliary reactor and ownership through version 7 save and fleet switching',()=>{
  const key=saveSeatKey('97'.repeat(32)),region=createRegion();
  const save=openMemoryPilotCampaign('auxiliary-reactor',undefined,()=>{});
  let checkpoint,fit,capitalId,itemId;
  try{
    save.restore(region);
    assert.ok(save.join(region,'old',key,'Captain','omega-fleet'));
    const world=region.get('epsilon'),pilot=world.pilots.get('old');
    Object.assign(pilot,{docked:true,portId:'station'});
    pilot.account.credits=1000;
    capitalId=pilot.account.activeShipId;
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'fusionReactor',mountId:auxiliary},world);
    assert.match(pilot.account.receipt,/installed/);
    fit=resolvePilotLoadout(pilot);
    itemId=pilot.account.hardwareMounts[auxiliary].itemId;
    pilot.account.parkedShips=[{id:'courier',portId:'station',loadoutId:'meridian-courier'}];
    serviceOrder(pilot,{id:2,action:'switchHull',shipId:'courier'},world);
    assert.equal(pilot.loadoutId,'meridian-courier');
    assert.equal(pilot.account.parkedShips[0].hardwareMounts[auxiliary].itemId,itemId);
    checkpoint=structuredClone(save.snapshot(region));
    assert.equal(checkpoint.version,7);
  }finally{save.close();}

  const restored=createRegion(),reopen=openMemoryPilotCampaign('auxiliary-reactor',checkpoint,()=>{});
  try{
    reopen.restore(restored);
    assert.ok(reopen.join(restored,'new',key,'Captain','meridian-courier'));
    const world=restored.get('epsilon'),pilot=world.pilots.get('new');
    serviceOrder(pilot,{id:3,action:'switchHull',shipId:capitalId},world);
    assert.equal(pilot.loadoutId,fit.id);
    assert.equal(resolvePilotLoadout(pilot).drive.reactorAvailableW,fit.drive.reactorAvailableW);
    assert.equal(pilot.account.hardwareMounts[auxiliary].itemId,itemId);
    serviceOrder(pilot,{id:4,action:'storeItem',itemId},world);
    assert.match(pilot.account.receipt,/returned to inventory/);
    assert.equal(pilot.loadoutId,'omega-fleet');
  }finally{reopen.close();}
});
