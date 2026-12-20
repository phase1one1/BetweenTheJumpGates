import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {isWeaponMount,resolvePilotLoadout,shipSales} from './flight-content.mjs';
import {serviceOrder} from './port-services.mjs';
import {bondedStorageOrder,outfitResaleQuote} from './bonded-storage.mjs';
import {factoryWeaponAt} from './ship-shop.mjs';

// Owner bug 2026-11-28: the White Star's hull-issued dorsal defenseLaser offered "Unfit" but the server refused it
// ("holds no factory weapon"), because the rule skipped extra (turret) mounts. Real content, real actions.
function captain(fitId,{retrofits=false}={}){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain',fitId);
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=900000;
  let id=0;
  const order=(action,fields={})=>serviceOrder(pilot,{id:++id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  if(retrofits){
    order('installRetrofit',{optionId:'gun'});order('installRetrofit',{optionId:'gun-2'});
    order('buyOutfit',{outfitId:'railgun',mountId:'retrofit-white-star-port'});
  }
  return {world,pilot,order};
}
const factoryMounts=pilot=>{
  const current=resolvePilotLoadout(pilot);
  return current.hull.mounts.filter(m=>isWeaponMount(m)&&factoryWeaponAt(pilot.account,current,m.id)).map(m=>m.id);
};
for(const retrofits of [false,true])
  test('White Star hull-issued weapons unfit, sell and get replaced'+(retrofits?' with paid retrofit positions':''),()=>{
    const probe=captain('white-star-ranger',{retrofits});
    const mounts=factoryMounts(probe.pilot);
    assert.ok(mounts.includes('dorsal-turret'),'the dorsal turret holds a factory weapon: '+mounts);
    for(const mountId of mounts){
      // Unfit to the locker; the hardpoint stays empty and the fit still resolves.
      let {pilot,order,world}=captain('white-star-ranger',{retrofits});
      const kept=Object.keys(pilot.account.hardwareMounts??{});
      const receipt=order('storeFactory',{mountId});
      assert.match(pilot.account.receipt,/moved to the ship locker/,mountId+': '+pilot.account.receipt);
      assert.ok(resolvePilotLoadout(pilot),mountId+': fit resolves');
      assert.equal(resolvePilotLoadout(pilot).fit.some(m=>m.mount===mountId),false,mountId+' left empty');
      assert.deepEqual(Object.keys(pilot.account.hardwareMounts??{}),kept,'bound retrofit weapons stay fitted');
      const stored=pilot.account.items.find(i=>i.factoryIssue&&i.id.includes(mountId));
      assert.ok(stored,mountId+': stored as an ordinary item');
      const credits=pilot.account.credits,{priceCr}=outfitResaleQuote(pilot,stored);
      if(mountId==='dorsal-turret')assert.ok(priceCr>0,'the dorsal laser retains its buyback value');
      if(mountId==='neutron-beam')assert.equal(priceCr,0,'unpriced factory stock pays nothing');
      const sold=bondedStorageOrder(world,pilot,{action:'sell',seq:1,revision:0,itemIds:[stored.id],source:'ship'},{});
      assert.equal(sold.ok,true,mountId+' sell: '+sold.reason);
      assert.equal(pilot.account.items.some(i=>i.id===stored.id),false);
      assert.equal(pilot.account.credits,credits+priceCr);
      assert.ok(resolvePilotLoadout(pilot),mountId+': fit resolves after sale');
    }
    // Replace the dorsal laser with another weapon, in one step (Dealer buy over the hull-issued gun).
    const {pilot,order}=captain('white-star-ranger',{retrofits});
    order('buyOutfit',{outfitId:'railgun',mountId:'dorsal-turret'});
    assert.equal(pilot.account.hardwareMounts?.['dorsal-turret']?!!pilot.account.hardwareMounts['dorsal-turret']:false,true,pilot.account.receipt);
    assert.ok(pilot.account.items.some(i=>i.factoryIssue&&i.outfitId==='defenseLaser'),'the old laser moved to the locker');
    assert.ok(resolvePilotLoadout(pilot));
  });

test('every hull with a stock turret weapon can unfit it',()=>{
  let checked=0;
  for(const fitId of new Set(['white-star-ranger',...shipSales.map(s=>s.loadoutId)])){
    const {pilot}=captain(fitId);
    if(!resolvePilotLoadout(pilot))continue;
    for(const mountId of factoryMounts(pilot)){
      const {pilot:p,order:o}=captain(fitId);
      o('storeFactory',{mountId});
      assert.match(p.account.receipt,/moved to the ship locker|locker is full/,fitId+' '+mountId+': '+p.account.receipt);
      checked++;
    }
  }
  assert.ok(checked>=5,'checked '+checked);
});
