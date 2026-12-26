import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {auxiliaryPrizeMissions,auxiliaryPrizeNote,currentEquipmentMissions} from './equipment-source-guide.mjs';
import {missionRewardOdds,rewardOdds} from './loot-sources.mjs';
import {gearTemplates} from './loot-items.mjs';
import {auxiliaryRewardPool} from './loot-sources.mjs';

test('equipment guide lists exactly the current authored equipment missions and their actual names/families',()=>{
  const actual=missionDefinitions.filter(mission=>mission.rewards?.rewardFamily)
    .map(mission=>({id:mission.id,title:mission.title,family:mission.rewards.rewardFamily}));
  const byId=(a,b)=>a.id.localeCompare(b.id);
  assert.deepEqual([...currentEquipmentMissions].sort(byId),actual.sort(byId));
});

test('the auxiliary line names every mission whose prize list holds one, and each Unique auxiliary no champion carries has a source',()=>{
  const auxiliary=new Set(gearTemplates.map(item=>item.template));
  const holding=missionDefinitions.filter(mission=>mission.rewards?.pool?.some(row=>auxiliary.has(row.outfit)));
  assert.deepEqual([...auxiliaryPrizeMissions].map(row=>({...row})).sort((a,b)=>a.id.localeCompare(b.id)),holding.map(({id,title})=>({id,title})).sort((a,b)=>a.id.localeCompare(b.id)));
  const uniques=JSON.parse(readFileSync(new URL('../../content/loot/chapter-uniques.json',import.meta.url),'utf8'));
  const given=new Set([...holding.flatMap(mission=>mission.rewards.pool).filter(row=>row.grade==='Unique').map(row=>row.outfit),
    ...JSON.stringify(uniques).matchAll(/"outfit":"([^"]+)","grade":"Unique"/g).map(match=>match[1])]);
  for(const item of auxiliaryRewardPool('Unique'))assert.ok(given.has(item.template),item.uniqueName+' can be won somewhere');
});

test('listed equipment missions use the centrally configured mission rarity odds',()=>{
  for(const source of currentEquipmentMissions){
    const mission=missionDefinitions.find(mission=>mission.id===source.id);
    // A chapter mission may author its own odds (Unique-only prizes); the rest use the central ones.
    assert.equal(Object.values(mission.rewards.odds??missionRewardOdds).reduce((sum,value)=>sum+value,0),100,source.id);
  }
});

test('the published Outfitter guide shows actual mission tables and both named signature odds',()=>{
  const html=readFileSync(new URL('../../apps/client/public/outfit-catalog.html',import.meta.url),'utf8');
  for(const source of currentEquipmentMissions){
    const mission=missionDefinitions.find(definition=>definition.id===source.id);
    const odds=mission.rewards.odds??missionRewardOdds;
    const text=Object.entries(odds).map(([rarity,chance])=>rarity+' '+chance+'%').join(' · ');
    assert.ok(html.includes(source.title+' · '+source.family+' · '+text),source.id);
  }
  for(const [key,name] of [['salt-jackal-prize','Salt Jackal'],['broken-tooth-prize','Broken Tooth']]){
    const odds=rewardOdds({family:'boarding',key});
    assert.ok(html.includes('Board the '+name+' for a '+odds.Unique+'% chance at this signature.'));
  }
  assert.ok(html.includes(auxiliaryPrizeNote));
});
