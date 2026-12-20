import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {fireMount} from './flight-combat.mjs';
import {advanceBoarding,BOARDING_CHANNEL_MS} from './boarding.mjs';
import {admittedTargets,boardPirate,legalOrder,legalView} from './space-law.mjs';
import {lootOrder} from './boarding-loot.mjs';

function encounter() {
  const world=createWorld('new_harbor');
  addPilot(world,'a','Ada');addPilot(world,'b','Bea');
  const a=world.pilots.get('a'),b=world.pilots.get('b');
  Object.assign(a,{x:300,y:0,z:200,yaw:0});Object.assign(b,{x:300,y:0,z:290,yaw:Math.PI});
  return {world,a,b};
}
const fire=(w,p,g='primary')=>{p.energyCooldown=p.kineticCooldown=0;p.capacitor=100;fireMount(w,p,g,1/30);};
test('disabled pirate retains finite cargo until collection, including docked full holds and escrow',()=>{
  const w=createWorld('meridian_spur');
  addPilot(w,'a','Ada');addPilot(w,'b','Bea');
  const a=w.pilots.get('a'),b=w.pilots.get('b'),pirate=w.targets.find(t=>t.boardable);
  Object.assign(a,{x:pirate.x,y:pirate.y,z:pirate.z-45});
  Object.assign(b,{docked:true,portId:'spur'});b.account.tradeEscrow={crates:b.cargoCapacity};
  w.randomPrize=()=>0;
  pirate.shield=pirate.armor=0;pirate.hull=pirate.hp=pirate.maxHull*.10+1;
  fire(w,a);assert.equal(pirate.disabled,true);
  boardPirate(w,a,'plunder',0);boardPirate(w,a,'plunder',0);
  advanceBoarding(w,undefined,BOARDING_CHANNEL_MS);
  assert.equal(pirate.stock,0);assert.equal(b.account.crates,0);
  assert.equal(a.account.crates,0);
  assert.equal(a.account.recoverySeals ?? 0,0);
  assert.equal(b.account.recoverySeals ?? 0,0);
  assert.deepEqual(pirate.lootManifest.cargo,[{commodityId:'pressure-seals',quantity:7}]);
  const take=()=>lootOrder(w,b,{action:'takeLoot',targetId:pirate.id,revision:pirate.lootManifest.revision,
    commodityId:'pressure-seals',quantity:1});
  assert.equal(take(),false);
  Object.assign(b,{docked:false,x:a.x,y:a.y,z:a.z,speed:0});
  assert.equal(take(),false);
  b.account.tradeEscrow={};
  assert.equal(take(),true);
  assert.equal(b.account.crates,1);
  assert.equal(pirate.lootManifest.cargo[0].quantity,6);
  assert.equal(a.account.crates+b.account.crates+pirate.lootManifest.cargo[0].quantity,7);

});
test('legacy hostility and withdrawal messages never admit fire against a pilot',()=>{
  const {world,a,b}=encounter();
  a.account.relationships={[b.id]:{declared:true}};
  b.account.relationships={[a.id]:{declared:true}};
  for(const action of ['declare','withdraw']){
    legalOrder(world,a,{action,target:b.id});
    legalOrder(world,b,{action,target:a.id});
    assert.deepEqual(admittedTargets(world,a),{});
    assert.equal(legalView(world,a).relationships[0].mode,'safe');
  }
  assert.match(a.account.lawNotice,/Hail/);
  const shield=b.shield;fire(world,a);assert.equal(b.shield,shield);
});
