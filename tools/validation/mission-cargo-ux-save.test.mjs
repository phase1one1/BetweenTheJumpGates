import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {openSortieSave,saveSeatKey} from '../../apps/server/sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {lootOrder} from '../../packages/sim/boarding-loot.mjs';

test('docked cargo cache and debit survive restart without replay',()=>{
 const name='cargo-ux-'+randomBytes(6).toString('hex'),key=saveSeatKey(randomBytes(32).toString('hex'));
 let region=createRegion(),save=openSortieSave(name);
 try{
  assert.ok(save.join(region,'one',key,'Ada','meridian-courier'));let pilot=locate(region,'one').pilots.get('one'),world=locate(region,'one');
  Object.assign(pilot,{docked:true,portId:'station'});pilot.account.crates=2;save.commit(region);
  assert.ok(lootOrder(world,pilot,{action:'jettison',commodityId:'pressure-seals',quantity:1},()=>save.commit(region)));
  const cache=world.traffic.find(s=>s.kind==='salvage'),id=cache.id;save.leave(region,'one');save.close();
  region=createRegion();save=openSortieSave(name);save.restore(region);assert.ok(save.join(region,'two',key,'Ada','meridian-courier'));pilot=locate(region,'two').pilots.get('two');world=locate(region,'two');
  assert.equal(pilot.account.crates,1);const saved=world.traffic.filter(s=>s.id===id);assert.equal(saved.length,1);assert.deepEqual(saved[0].lootManifest.cargo,[{commodityId:'pressure-seals',quantity:1}]);
 }finally{save.close();}
});
