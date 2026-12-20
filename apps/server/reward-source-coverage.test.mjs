import test from 'node:test';
import assert from 'node:assert/strict';
import {drawItem} from './reward-ledger.mjs';
import {auxiliaryRewardPool,boardingRewardPool,missionRewardOdds,rewardFamilyPool,shippingContainers} from '../../packages/sim/loot-sources.mjs';
import {currentEquipmentMissions} from '../../packages/sim/equipment-source-guide.mjs';
import {gearTemplates} from '../../packages/sim/loot-items.mjs';
import {catalogItems} from '../../packages/sim/systems-stock.mjs';
import {prizeChampions} from '../../packages/sim/prize-champions.mjs';
import {outfitAvailable} from '../../packages/sim/ship-shop.mjs';
import {portById} from '../../packages/sim/port-services.mjs';
import {outfitStock} from '../../packages/sim/flight-content.mjs';
import {drawContainer} from './reward-ledger.mjs';
import {gradeIdOf} from '../../packages/sim/item-affixes.mjs';

function bytes(percentile,pick,bonus=0){const b=Buffer.alloc(32);b.writeUInt32BE(Math.floor(percentile/100*2**32),0);b.writeUInt32BE(Math.floor(pick*2**32),4);b.writeUInt32BE(Math.floor(bonus*2**32),8);return b;}
// Live sources: every authored mission with an equipment reward family (mission:<run id> draws use the same family and odds).
const missionSources=currentEquipmentMissions.map(source=>({key:'mission:'+source.id,rewardFamily:source.family,odds:missionRewardOdds}));

test('actual mission reward keys cover every non-boss auxiliary signature and every Regular/Rare auxiliary',()=>{
  const auxiliarySources=missionSources.filter(source=>source.rewardFamily==='auxiliary');
  assert.deepEqual(auxiliarySources.map(source=>source.key).sort(),['mission:ch5-movements']);
  const obtainable=new Set(),bonuses=new Set();
  for(const source of auxiliarySources)for(const percentile of [0,missionRewardOdds.Regular+1,99])for(let pick=0;pick<120;pick++)for(const bonus of [0,.4,.8]){
    const item=drawItem(bytes(percentile,pick/120,bonus),source);
    assert.notEqual(item.template,'hardware');obtainable.add(item.rarity+':'+(item.namedId || item.template));
    if(item.rarity==='Rare')bonuses.add(item.template+':'+item.rolledBonus);
  }
  for(const template of gearTemplates)for(const rarity of ['Regular','Rare'])assert.ok(obtainable.has(rarity+':'+template.template),template.template);
  for(const template of gearTemplates)for(const bonus of template.quality.rareBonuses)assert.ok(bonuses.has(template.template+':'+bonus),template.template+' +'+bonus);
  const bossIds=new Set(Object.values(prizeChampions).map(boss=>boss.signatureId));
  for(const template of gearTemplates)assert.equal(obtainable.has('Unique:'+template.namedId),!bossIds.has(template.namedId),template.namedId);
  assert.equal(auxiliaryRewardPool('Unique').length,4);
  for(const [key,boss] of Object.entries(prizeChampions))assert.equal(drawItem(bytes(99,0),{key,family:'boarding'}).namedId,boss.signatureId);
});

test('matching compact hardware has a renewable generated-champion source while native Unique retail stays blocked',()=>{
  for(const compact of ['vorlon','shadow']){
    const expected=catalogItems.filter(item=>item.permit===compact).map(item=>item.id).sort(),seen=new Set();
    for(let pick=0;pick<240;pick++){
      const item=drawItem(bytes(99,pick/240),{key:'traffic-freighter-prize',family:'boarding',captainTier:'champion',salvageRole:'freighter',compact});
      if(item.permit){assert.equal(item.permit,compact);seen.add(item.outfitId);}
    }
    assert.deepEqual([...seen].sort(),expected);
    for(const id of expected){
      const item=outfitStock.find(item=>item.id===id);assert.ok(item);
      assert.equal(outfitAvailable({portId:item.ports[0],account:{patrons:{compact}}},{outfitter:true},'unused',item),false);
    }
    // Standard and veteran crews now roll Unique too (owner 2026-12-05), so only the Rare band and green crews are free of compact hardware.
    for(let pick=0;pick<240;pick++)for(const [captainTier,percentile] of [['green',99],['standard',98],['veteran',96]]){
      const item=drawItem(bytes(percentile,pick/240),{key:'traffic-freighter-prize',family:'boarding',captainTier,salvageRole:'freighter',compact});
      assert.equal(item.permit,undefined);
    }
  }
  assert.ok(!boardingRewardPool('survey',{compact:'vorlon',rarity:'Unique'}).includes('sheathShield'));
  assert.ok(boardingRewardPool('survey',{compact:'vorlon',rarity:'Unique'}).includes('crystalReactor'));
  assert.ok(!boardingRewardPool('fighter',{compact:'shadow',rarity:'Unique'}).includes('phaseDrive'));
  for(let pick=0;pick<120;pick++)assert.equal(drawItem(bytes(99,pick/120),{
    key:'traffic-freighter-prize',family:'boarding',captainTier:'champion',salvageRole:'freighter'}).permit,undefined);
  for(const compact of [undefined,'vorlon','shadow'])for(const [key,boss] of Object.entries(prizeChampions))
    assert.equal(drawItem(bytes(99,.99),{key,family:'boarding',captainTier:'champion',salvageRole:'freighter',compact}).namedId,boss.signatureId);
});

test('container production source covers all graded public hardware but cannot generate compact or auxiliary signatures',()=>{
  const seen=new Set();
  for(const container of shippingContainers)for(const percentile of [0,80,99])for(let pick=0;pick<240;pick++)for(const bonus of [0,.4,.8]){
    const item=drawContainer(bytes(percentile,pick/240,bonus),container);
    assert.equal(item.permit,undefined);assert.equal(item.template,'hardware');seen.add(gradeIdOf(item.outfitId));
  }
  for(const rarity of ['Regular','Rare','Unique'])for(const item of rewardFamilyPool(rarity))assert.ok(seen.has(item.id),item.id);
  for(const id of ['vernierJets','pivotJets']){
    const item=outfitStock.find(item=>item.id===id);
    assert.ok([...portById.values()].some(port=>outfitAvailable({portId:port.id,account:{}},port.services.hangar,port.systemId,item)),id+' has a live retail berth');
  }
});
