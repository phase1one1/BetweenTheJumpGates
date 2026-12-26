import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {describePilotFit,isWeaponMount,resolvePilotLoadout,selectableOutfitMounts,getFittingOutfit,replacementPreview} from '../../packages/sim/flight-content.mjs';
import {dealerOutfits,shipShopOrder,testHangar} from '../../packages/sim/ship-shop.mjs';
import {storageStatus} from '../../packages/sim/outfit-storage.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {dealerAuxiliaryInstall,dealerPurchase,purchaseBlock} from './outfitter-slot-actions.mjs';

// Real content through the real order path: the button's answer against the yard's, on a copy of the pilot.
const services=testHangar(portById.get('station').services);
function seat(hullLoadout='meridian-courier'){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'p','Buyer',hullLoadout);
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=50000;
  let serial=0;
  const order=(target,request)=>{target.account.receipt='';shipShopOrder(target,{id:'o'+(++serial),...request},services,'epsilon',world);return target.account.receipt;};
  return {world,pilot,order};
}
const copyOf=pilot=>({...pilot,account:structuredClone(pilot.account)});
const snapshot=pilot=>{const {receipt,...account}=pilot.account;return JSON.stringify([account,pilot.loadoutId]);};
function serverAccepts(ctx,request){
  const copy=copyOf(ctx.pilot);ctx.order(copy,{action:'buyOutfit',...request});
  return {accepted:snapshot(copy)!==snapshot(ctx.pilot),receipt:copy.account.receipt};
}
function pack(pilot,freeKg){
  pilot.account.items=(pilot.account.items??[]).filter(item=>item.id!=='junk');
  const massKg=Math.max(0,storageStatus(pilot).remainingKg-freeKg);
  assert.ok(massKg>=-1e-6);
  pilot.account.items.push({id:'junk',template:'cargoJunk',category:'outfit',name:'Salvage',massKg,tradeable:true});
}
const stock=pilot=>dealerOutfits(pilot,services.hangar,'epsilon');
const mountsFor=(pilot,item)=>{
  const ids=selectableOutfitMounts(describePilotFit(pilot),getFittingOutfit(item.id)).map(mount=>mount.id);
  return ids.length?ids:[undefined];
};

test('every dealer item and mount: the button agrees with the yard, with a full, nearly full and roomy locker',()=>{
  const seen={accepted:0,refused:0,blocked:new Set()};
  for(const hullId of ['meridian-courier','caravan-hauler'])for(const bought of [false,true]){
    const ctx=seat(hullId);
    if(bought){
      // Bought parts in the weapon mounts and the reactor, so later purchases displace owned gear.
      for(const item of stock(ctx.pilot).filter(item=>item.weapon||item.id==='houseReactor'))ctx.order(ctx.pilot,{action:'buyOutfit',outfitId:item.id});
    }
    for(const freeKg of [0,30,200,storageStatus({...ctx.pilot,account:{...ctx.pilot.account,items:ctx.pilot.account.items?.filter(i=>i.id!=='junk')}}).remainingKg]){
      pack(ctx.pilot,freeKg);
      for(const item of stock(ctx.pilot)){
        const auxiliary=item.category==='auxiliary';
        const requests=auxiliary?[{},...(dealerAuxiliaryInstall(describePilotFit(ctx.pilot),ctx.pilot,item)?[{install:true}]:[])]:mountsFor(ctx.pilot,item).map(mountId=>({mountId}));
        for(const request of requests){
          const answer=dealerPurchase(ctx.pilot,item,request),server=serverAccepts(ctx,{outfitId:item.id,...request});
          assert.equal(answer.ok,server.accepted,[hullId,bought,freeKg,item.id,JSON.stringify(request),server.receipt].join(' · '));
          seen[server.accepted?'accepted':'refused']++;
          if(answer.code){
            seen.blocked.add(answer.code);
            assert.ok(purchaseBlock(ctx.pilot,answer).reason);
          }
        }
      }
    }
  }
  assert.ok(seen.accepted>50&&seen.refused>50,JSON.stringify([seen.accepted,seen.refused]));
  assert.ok(seen.blocked.has('locker'));
});

test('a weapon over a bought weapon: blocked until the locker has exactly enough room; an empty mount stays open',()=>{
  const ctx=seat();const {pilot,order}=ctx;
  const mount=describePilotFit(pilot).hull.mounts.filter(isWeaponMount)[0].id;
  const gun=stock(pilot).filter(item=>item.weapon&&replacementPreview(describePilotFit(pilot),item.id,true,mount).fit)
    .find(item=>{order(pilot,{action:'buyOutfit',outfitId:item.id,mountId:mount});return pilot.account.hardwareMounts?.[mount];});
  assert.ok(gun,'a bought weapon sits in the mount');
  const owned=pilot.account.items.find(item=>item.id===pilot.account.hardwareMounts[mount].itemId);
  const other=stock(pilot).find(item=>item.weapon&&item.id!==gun.id&&replacementPreview(describePilotFit(pilot),item.id,true,mount).fit);
  const massKg=getFittingOutfit(owned.outfitId).massKg;
  pack(pilot,massKg-1);
  const answer=dealerPurchase(pilot,other,{mountId:mount});
  assert.deepEqual([answer.ok,answer.code,answer.part,answer.mountId],[false,'locker',owned.name,mount]);
  assert.ok(Math.abs(answer.kg-1)<1e-6);
  const block=purchaseBlock(pilot,answer);
  assert.equal(block.label,'Ship locker full');
  assert.match(block.reason,/^Free 1 kg in the ship locker: the .+ mount moves there\. To make room, use Sell or Store .+, or select the .+ mount on the ship and use Unfit and sell or Unfit and store\.$/);
  const refused=serverAccepts(ctx,{outfitId:other.id,mountId:mount});
  assert.equal(refused.accepted,false);
  assert.doesNotMatch(refused.receipt,/Swap and sell old/,'the Dealer has no such button');
  pack(pilot,massKg);
  assert.equal(dealerPurchase(pilot,other,{mountId:mount}).ok,true);
  assert.equal(serverAccepts(ctx,{outfitId:other.id,mountId:mount}).accepted,true);
  // Nothing fitted: nothing moves to the locker.
  const bare=describePilotFit(pilot).hull.mounts.filter(isWeaponMount).find(entry=>!describePilotFit(pilot).installed.some(item=>item.mountId===entry.id));
  pack(pilot,0);
  if(bare)assert.equal(dealerPurchase(pilot,other,{mountId:bare.id}).ok,serverAccepts(ctx,{outfitId:other.id,mountId:bare.id}).accepted);
});

test('a consignment or standing honor follows the locker rule of the yard',()=>{
  const {pilot}=seat();
  const item=stock(pilot).find(entry=>entry.weapon),lot={outfitId:item.id};
  const massKg=getFittingOutfit(item.id).massKg;
  pack(pilot,massKg);assert.equal(dealerPurchase(pilot,item,{lot}).ok,true);
  pack(pilot,massKg-2);
  const answer=dealerPurchase(pilot,item,{lot});
  assert.equal(answer.ok,false);assert.ok(Math.abs(answer.kg-2)<1e-6);
  assert.match(purchaseBlock(pilot,answer).reason,/this goes there\. To make room, use Sell or Store on something in the Ship locker tab\./);
});

test('a hold converter that cargo would not fit is blocked with the yard’s numbers',()=>{
  const ctx=seat('caravan-hauler');const {pilot}=ctx;
  pilot.account.crates=pilot.cargoCapacity;
  const holds=stock(pilot).filter(item=>item.category==='hold').map(item=>({item,answer:dealerPurchase(pilot,item,{})}));
  const hit=holds.find(entry=>entry.answer.code==='cargo');
  assert.ok(hit,'a full hold blocks Mass expansion');
  assert.equal(serverAccepts(ctx,{outfitId:hit.item.id}).accepted,false);
  assert.equal(purchaseBlock(pilot,hit.answer).label,'Cargo would not fit');
});
