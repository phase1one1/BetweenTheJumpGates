import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {describeLoadout} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {dealerOutfits} from './ship-shop.mjs';
import {testHangar} from './ship-shop.mjs';
import {dealerAuxiliaryInstall} from '../../apps/client/outfitter-slot-actions.mjs';
import {compatibleWithOutfitterSlot} from '../../apps/client/outfitter-fit-filter.mjs';

// Owner 2026-11-28: an auxiliary part at the Dealer could only be bought into inventory, then installed from the locker.
function whiteStarAtEpsilon(){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain','white-star-ranger');
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.items??=[];
  let id=0;
  return {world,pilot,order:(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields},world)};
}

test('the Dealer offers Buy and install for a White Star auxiliary item by the same rule as the locker, and the order installs it',()=>{
  const {pilot,order}=whiteStarAtEpsilon();
  const fit=describeLoadout(pilot.loadoutId);
  const stock=dealerOutfits(pilot,testHangar().hangar,'epsilon').filter(item=>item.category==='auxiliary');
  assert.ok(stock.length>=3,'real auxiliary stock is listed');
  const unique=stock.find(item=>item.rarity==='Unique');
  assert.ok(unique);
  for(const item of stock)assert.equal(dealerAuxiliaryInstall(fit,pilot,item),compatibleWithOutfitterSlot(fit,pilot,item,'auxiliary'),item.id);
  assert.equal(dealerAuxiliaryInstall(fit,pilot,unique),true);
  order('buyOutfit',{outfitId:unique.id,install:true});
  const a=pilot.account,bought=a.items.find(item=>item.id===a.installedItemId);
  assert.ok(bought&&bought.name===unique.name,'installed '+a.receipt);
  // The plain order still goes to inventory only.
  const second=stock.find(item=>item.rarity==='Regular');
  order('buyOutfit',{outfitId:second.id});
  assert.equal(a.installedItemId,bought.id);
  assert.ok(a.items.some(item=>item.baseName===second.baseName&&item.id!==bought.id));
});
