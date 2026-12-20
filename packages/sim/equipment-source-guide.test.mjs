import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {currentEquipmentMissions} from './equipment-source-guide.mjs';
import {missionRewardOdds,rewardOdds} from './loot-sources.mjs';

test('equipment guide lists exactly the current authored equipment missions and their actual names/families',()=>{
  const actual=missionDefinitions.filter(mission=>mission.rewards?.rewardFamily)
    .map(mission=>({id:mission.id,title:mission.title,family:mission.rewards.rewardFamily}));
  const byId=(a,b)=>a.id.localeCompare(b.id);
  assert.deepEqual([...currentEquipmentMissions].sort(byId),actual.sort(byId));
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
  assert.match(html,/Its reward is 100% Unique/);
});
