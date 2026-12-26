import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {unlinkSync} from 'node:fs';
import test from 'node:test';
import {advanceBoarding,boardPirate,BOARDING_CHANNEL_MS,resolvePrizeDamage} from '../../packages/sim/boarding.mjs';
import {lootOrder} from '../../packages/sim/boarding-loot.mjs';
import {createRegion,locate,regionalState} from '../../packages/sim/regional.mjs';
import {attachRewardLedger} from './reward-ledger.mjs';
import {openSortieSave,saveSeatKey} from './sortie-save.mjs';

test('legacy campaigns add the Harbor runner and keep saved attempts and one conserved payout across restart',t=>{
  const name='boarding-test-'+randomBytes(6).toString('hex');
  const filename=new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url);
  let save=openSortieSave(name),region=createRegion();
  t.after(()=>{save.close();unlinkSync(filename);});
  save.restore(region);

  // Reproduce the authored roster and prize fields from before the boarding update.
  const spur=region.get('meridian_spur').targets.find(target=>target.boardable);
  for (const key of Object.keys(spur)) if (key.startsWith('boarding') || key.startsWith('prize') || key==='disableAttempts') delete spur[key];
  Object.assign(spur,{hp:1,hull:1,disabled:true,plundered:true,stock:0});
  region.get('new_harbor').targets=[];
  save.commit(region);

  function restart() {
    save.close();
    save=openSortieSave(name);
    region=createRegion();
    // This test seed awards the lead pilot the Salt Jackal's signature.
    attachRewardLedger(region,Buffer.alloc(32,4));
    save.restore(region);
    return region.get('new_harbor');
  }

  const keys=['ab','ac','ad','ae'].map(prefix=>saveSeatKey(prefix.repeat(32)));
  const ids=['lead','docked','transit','remote'];
  function join() {
    ids.forEach((id,index)=>save.join(region,id,keys[index],id,'meridian-courier'));
  }
  let world=restart();
  assert.equal(region.get('meridian_spur').targets.find(target=>target.boardable).boardingState,'plundered');
  join();
  for (const id of ids.slice(0,3)) {
    const source=locate(region,id);
    world.pilots.set(id,source.pilots.get(id));
    source.pilots.delete(id);
  }
  let target=world.targets.find(target=>target.id==='harbor-pirate'),lead=world.pilots.get('lead');
  let docked=world.pilots.get('docked');
  Object.assign(lead,{x:target.x,y:target.y,z:target.z-55});
  Object.assign(docked,{docked:true,portId:'harbor',x:20000});
  const order={action:'plunder',targetId:target.id,attempt:1};
  const commit=()=>save.commit(region);
  const oldHull=target.hull;
  world.randomPrize=()=>0;
  target.hull=target.hp=target.maxHull*.10;
  assert.equal(resolvePrizeDamage(world,target,oldHull),true);
  boardPirate(world,lead,order,0);
  commit();

  world=restart();
  join();
  target=world.targets.find(target=>target.boardable);lead=world.pilots.get('lead');
  assert.equal(target.boardingState,'disabled');
  assert.equal(target.disableAttempts,1);
  // Simulate a saved pre-scuttle campaign whose original second attempt was still available.
  const retryAt=9010;
  Object.assign(target,{boardingState:'repelled',boardingAttempts:1,boardingRetryAt:retryAt});
  commit();

  world=restart();
  join();
  target=world.targets.find(target=>target.boardable);lead=world.pilots.get('lead');
  docked=world.pilots.get('docked');
  const transit=world.pilots.get('transit');
  transit.jump={destination:'epsilon',remaining:1};
  assert.equal(target.boardingState,'repelled');
  assert.equal(target.boardingRetryAt,retryAt);
  world.randomPrize=()=>.3299;
  boardPirate(world,lead,{...order,attempt:2},retryAt);
  advanceBoarding(world,commit,retryAt+BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  const items=target.lootManifest.items;
  assert.equal(items.length,2);
  assert.equal(lead.account.rewardLedger.pending.length,0);
  assert.equal((lead.account.items || []).length,0);
  assert.equal((docked.account.items || []).length,0);
  assert.equal(items[0].namedId,'redshift-drive-governor');
  assert.match(items[0].acquisition,/Salt Jackal recovery · Captain Tavi Lorne/);
  assert.equal(items[0].rarity,'Unique');
  assert.notEqual(items[0].id,items[1].id);
  assert.equal(target.prizeDestination,'harbor');
  assert.equal(lead.account.crates+docked.account.crates,0);
  assert.equal((lead.account.recoverySeals || 0)+(docked.account.recoverySeals || 0),0);
  assert.deepEqual(target.lootManifest.cargo,[{commodityId:'pressure-seals',quantity:5}]);
  const lootOwners={...target.lootOwners};
  // Boarding credits scale by hull class and champion (owner 2026-11-27): (150 light bonus + 40 purse) x 2.5 champion = 475, split two ways.
  const manifest=[{name:'lead',crates:3,credits:238},{name:'docked',crates:2,credits:237}];
  assert.deepEqual(target.prizeManifest,manifest);
  assert.equal(transit.account.rewardLedger,undefined);
  assert.equal(locate(region,'remote').pilots.get('remote').account.rewardLedger,undefined);

  world=restart();
  join();
  target=world.targets.find(target=>target.boardable);lead=world.pilots.get('lead');
  world.randomPrize=()=>{throw new Error('Replay must not roll');};
  boardPirate(world,lead,{...order,attempt:2},retryAt);
  advanceBoarding(world,commit,retryAt+2*BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  assert.equal(target.stock,0);
  assert.deepEqual(target.prizeManifest,manifest);
  assert.deepEqual(target.lootManifest.items,items);
  assert.deepEqual(target.lootOwners,lootOwners);
  assert.equal(lead.account.rewardLedger.pending.length,0);
  assert.equal((world.pilots.get('docked').account.items || []).length,0);
  const accountView=regionalState(region,'lead').pilots.find(ship=>ship.id==='lead').account;
  assert.equal((accountView.pendingLoot || []).length,0);
  assert.equal(accountView.lastLootDelivery,undefined);

  // A docked recipient receives no automatic equipment. Both pilots must
  // physically collect from the same finite persisted manifest.
  docked=world.pilots.get('docked');
  assert.equal(lootOrder(world,docked,{action:'takeLoot',targetId:target.id,revision:0,itemId:items[1].id},commit),false);
  Object.assign(docked,{docked:false,x:lead.x,y:lead.y,z:lead.z,speed:0});
  assert.equal(lootOrder(world,lead,{action:'takeLoot',targetId:target.id,revision:0,itemId:items[1].id},commit),false);
  assert.equal(lootOrder(world,lead,{action:'takeLoot',targetId:target.id,revision:0,itemId:items[0].id},commit),true);
  assert.equal(lootOrder(world,docked,{action:'takeLoot',targetId:target.id,revision:1,itemId:items[1].id},commit),true);
  assert.equal(lootOrder(world,lead,{action:'takeLoot',targetId:target.id,revision:2,commodityId:'pressure-seals',quantity:1},commit),true);
  assert.equal(target.lootManifest.cargo[0].quantity+lead.account.crates+docked.account.crates,5);
  const stored=items.map(({eligibleName,...item})=>item);
  assert.deepEqual(lead.account.items,[stored[0]]);
  assert.deepEqual(docked.account.items,[stored[1]]);

  world=restart();join();
  target=world.targets.find(ship=>ship.boardable);lead=world.pilots.get('lead');
  assert.deepEqual(target.lootManifest.items,[]);
  assert.equal(target.lootManifest.cargo[0].quantity,4);
  assert.deepEqual(lead.account.items,[stored[0]]);
  assert.deepEqual(world.pilots.get('docked').account.items,[stored[1]]);
});
