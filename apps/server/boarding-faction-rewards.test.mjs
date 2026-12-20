import test from 'node:test';
import assert from 'node:assert/strict';
import {drawItem} from './reward-ledger.mjs';
import {boardingFaction,outfitFaction,rewardOdds} from '../../packages/sim/loot-sources.mjs';
import {createWorld,addPilot} from '../../packages/sim/flight.mjs';
import {serviceOrder} from '../../packages/sim/port-services.mjs';
function bytes(rarity,choice){const b=Buffer.alloc(32);b.writeUInt32BE(rarity,0);b.writeUInt32BE(choice,4);return b;}
test('faction choice weighting leaves all rarity boundaries and named guarantees unchanged',()=>{
  for(const tier of ['standard','veteran','champion'])for(let i=0;i<1000;i++){
    const b=bytes(Math.floor(i*0x100000000/1000),Math.floor((999-i)*0x100000000/1000));
    const event={family:'boarding',key:'procedural',captainTier:tier,salvageRole:'heavy'};
    assert.equal(drawItem(b,event).rarity,drawItem(b,{...event,faction:'narn'}).rarity);
  }
  const b=bytes(0xffffffff,0xffffffff);
  assert.equal(drawItem(b,{family:'boarding',key:'salt-jackal-prize',faction:'shadow'}).namedId,'redshift-drive-governor');
  assert.equal(drawItem(b,{family:'boarding',key:'procedural',captainTier:'standard',faction:'shadow'}).rarity,rewardOdds({family:'boarding',key:'procedural',captainTier:'standard'}).Unique>0?'Unique':'Rare');
});
test('same operating faction has triple selection weight and Shadow Veil can drop only on an eligible Unique',()=>{
  const counts=new Map();
  for(let i=0;i<12000;i++){
    const item=drawItem(bytes(0,Math.floor((i+.5)*0x100000000/12000)),{family:'boarding',key:'procedural',captainTier:'standard',salvageRole:'heavy',faction:'narn'});
    counts.set(item.baseOutfitId,(counts.get(item.baseOutfitId)??0)+1);
  }
  const narn=[...counts].find(([id])=>outfitFaction({id})===boardingFaction('narn'));
  const other=[...counts].find(([id])=>outfitFaction({id})!==boardingFaction('narn'));
  assert.ok(narn&&other);assert.ok(Math.abs(narn[1]/other[1]-3)<.03);
  const items=new Set();for(let i=0;i<1000;i++)items.add(drawItem(bytes(0xffffffff,Math.floor((i+.5)*0x100000000/1000)),{family:'boarding',key:'procedural',captainTier:'champion',salvageRole:'fighter',faction:'shadow'}).outfitId);
  assert.ok(items.has('phaseDrive'));
});
test('salvaged compact gear remains restricted when a pilot tries to fit it',()=>{
  let veil;for(let i=0;i<1000&&!veil;i++){
    const item=drawItem(bytes(0xffffffff,Math.floor((i+.5)*0x100000000/1000)),{family:'boarding',key:'procedural',captainTier:'champion',salvageRole:'fighter',faction:'shadow'});
    if(item.outfitId==='phaseDrive')veil=item;
  }
  const world=createWorld();addPilot(world,'a','Ada');const p=world.pilots.get('a');
  Object.assign(p,{docked:true,portId:'station'});p.account.items=[veil];
  serviceOrder(p,{id:1,action:'fitItem',itemId:veil.id},world);
  assert.match(p.account.receipt,/compact/i);assert.ok(!Object.values(p.account.hardwareMounts??{}).some(binding=>binding.itemId===veil.id));
});
