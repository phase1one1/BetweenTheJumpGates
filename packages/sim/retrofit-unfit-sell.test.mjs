import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {bondedStorageOrder,bondedStorageView} from './bonded-storage.mjs';

// Owner crash 2026-11-28: White Star with two paid positions; unfit-and-sell from a retrofit slot left a fit that no
// longer matched its retrofit record, resolvePilotLoadout returned undefined and the host died in the tick.
function whiteStar(){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain','white-star-ranger');
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=900000;
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  order('installRetrofit',{optionId:'gun'});order('installRetrofit',{optionId:'gun-2'});
  order('buyOutfit',{outfitId:'railgun',mountId:'retrofit-white-star-port'});
  order('buyOutfit',{outfitId:'railgun',mountId:'retrofit-white-star-2'});
  return {world,pilot};
}
for(const mount of ['retrofit-white-star-port','retrofit-white-star-2'])
  for(const action of ['unfitSell','unfitDeposit'])
    test(action+' from '+mount+' keeps the retrofit record and fit consistent',()=>{
      const {world,pilot}=whiteStar(),other=mount==='retrofit-white-star-port'?'retrofit-white-star-2':'retrofit-white-star-port';
      const keep=pilot.account.hardwareMounts[other].itemId,item=pilot.account.hardwareMounts[mount].itemId;
      const result=bondedStorageOrder(world,pilot,{action,seq:1,revision:0,itemIds:[item]},{});
      assert.equal(result.ok,true,result.reason);
      assert.ok(resolvePilotLoadout(pilot),'fit still resolves');
      assert.equal(pilot.account.activeRetrofit.fitId,pilot.loadoutId);
      assert.equal(pilot.account.hardwareMounts[other]?.itemId,keep,'the other retrofit weapon stays fitted');
      assert.equal(pilot.account.hardwareMounts[mount],undefined);
      assert.ok(bondedStorageView(world,pilot).options,'the locker view builds');
    });
