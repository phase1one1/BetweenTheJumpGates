import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {drawContainer,drawItem} from './reward-ledger.mjs';
import {getFittingOutfit} from '../../packages/sim/flight-content.mjs';
import {gradeOfOutfit,hardwareInstance} from '../../packages/sim/hardware-inventory.mjs';
import {poolOf} from '../../packages/sim/item-affixes.mjs';
import {shippingContainers} from '../../packages/sim/loot-sources.mjs';
import {ELITE_RARITY,eliteDesignOfItem} from '../../packages/sim/elite-uniques.mjs';

const bytesFor=(n,domain='drops')=>createHmac('sha256','affix-drop-test').update(domain+n).digest();
const hardware=items=>items.filter(item=>item.template==='hardware');

test('mission drops resolve to real outfits and keep either their affixes or their authored Elite identity',()=>{
  const seen={Regular:0,Rare:0,Unique:0,[ELITE_RARITY]:0},mix=[0,0,0,0];
  for(let n=0;n<6000;n++){
    const bytes=bytesFor(n),item=drawItem(bytes,{family:'mission',key:'test:'+n,rewardFamily:'weapon',odds:{Regular:34,Rare:33,Unique:33}});
    assert.deepEqual(item,drawItem(bytes,{family:'mission',key:'test:'+n,rewardFamily:'weapon',odds:{Regular:34,Rare:33,Unique:33}}),'a draw is reproducible');
    seen[item.rarity]++;
    if(item.rarity==='Regular'){assert.equal(item.affixes,undefined);continue;}
    const outfit=getFittingOutfit(item.outfitId);
    assert.ok(outfit&&outfit.weapon,item.outfitId);
    if(item.rarity===ELITE_RARITY){
      assert.equal(eliteDesignOfItem(item)?.baseOutfitId,item.baseOutfitId);
      assert.equal(item.affixes,undefined);
      continue;
    }
    assert.deepEqual(item.affixes.map(row=>row.key),outfit.affixes?.map(row=>row.key)??item.affixes.map(row=>row.key));
    assert.ok(item.affixes[0].main);
    if(item.rarity==='Unique')assert.equal(item.affixes.length,outfit.quality.fixedUnique?1:1+poolOf(item.baseOutfitId).length,'a Unique carries its authored boosts');
    else{assert.ok(item.affixes.length<=3);mix[item.affixes.length]++;}
    assert.equal(gradeOfOutfit(item.outfitId).baseOutfitId,item.baseOutfitId);
  }
  assert.ok(Object.values(seen).every(count=>count>0));
  const rares=mix[1]+mix[2]+mix[3];
  assert.ok(mix[2]/rares>.3&&mix[2]/rares<.5&&mix[3]/rares>.04&&mix[3]/rares<.15,'Rare boost mix '+mix.join('/'));
});

test('boarding and every shipping container resolve the same hardware grades',()=>{
  let boosted=0;
  for(let n=0;n<1500;n++){
    const item=drawItem(bytesFor(n,'boarding'),{family:'boarding',key:'ship:'+n,salvageRole:['freighter','runner','survey','heavy','fighter'][n%5],captainTier:'standard'});
    if(item.template==='hardware'&&['Rare','Unique'].includes(item.rarity)){boosted++;assert.ok(item.affixes?.length>=1,item.outfitId);}
  }
  assert.ok(boosted>20,'boarding drops Rare hardware');
  for(const container of shippingContainers){
    for(let n=0;n<400;n++){
      const item=drawContainer(bytesFor(n,'container-'+container.id),container);
      if(['Rare','Unique'].includes(item.rarity))assert.ok(item.affixes?.length>=1,container.id+' '+item.outfitId);
      if(item.rarity===ELITE_RARITY)assert.ok(eliteDesignOfItem(item),item.outfitId);
      assert.ok(getFittingOutfit(item.outfitId),item.outfitId);
    }
  }
});

test('the boost roll depends on the item id alone: the same id from another path is the same item',()=>{
  const item=drawItem(bytesFor(7),{family:'mission',key:'k',rewardFamily:'weapon',odds:{Regular:0,Rare:0,Unique:100}});
  const again=hardwareInstance(gradeOfOutfit(item.outfitId),item.id);
  assert.deepEqual(again.affixes,item.affixes);assert.equal(again.outfitId,item.outfitId);
  assert.ok(hardware([item]).length===1);
});
