import rules from '../../content/systems/loot-sources.json' with {type:'json'};
import {hardwareGrades} from './hardware-inventory.mjs';
import {captainTiers} from './npc-captains.mjs';
import {prizeChampions} from './prize-champions.mjs';
import {gearTemplates} from './loot-items.mjs';
import {catalogItems} from './systems-stock.mjs';

export const rewardFamilies=Object.freeze({mixed:'Equipment',weapon:'Weapons',shield:'Shields',reactor:'Reactors',
  drive:'Drives',scanner:'Scanners',plating:'Armor plating',thrusters:'Thrusters',marines:'Boarding equipment',auxiliary:'Auxiliary components'});
export const shippingContainers=Object.freeze(rules.containers.map(container=>Object.freeze({...container,odds:Object.freeze(container.odds)})));
export const missionRewardOdds=Object.freeze(rules.mission);
export const eliteUniqueChance=1/20;
export const canPromoteUnique=odds=>odds?.Unique>0 && odds.Unique<100;
// Boarding salvage and containers only: their tables give the combined Unique band, and a twentieth of it is Elite. A mission's odds are shown
// as they stand, because no mission gives an Elite Unique.
export function rewardPresentationOdds(odds){
  if(!canPromoteUnique(odds))return odds;
  const elite=odds.Unique/(1/eliteUniqueChance);
  return {...odds,Unique:odds.Unique-elite,'Elite Unique':elite};
}
export const boardingRoleNames=Object.freeze({freighter:'Freighters',runner:'Runners',survey:'Survey craft',heavy:'Heavy warships',fighter:'Fighters'});
const factionNames=Object.freeze({earth:'Earth Alliance',ea:'Earth Alliance',narn:'Narn Regime',centauri:'Centauri Republic',minbari:'Minbari Federation',shadow:'Shadow',vorlon:'Vorlon',civilian:'Independent',independent:'Independent'});
export const boardingFaction=faction=>factionNames[String(faction??'').toLowerCase()] ?? (Object.values(factionNames).includes(faction)?faction:undefined);
export const outfitFaction=item=>catalogItems.find(base=>base.id===(item.baseOutfitId??item.id))?.faction;
export function boardingRewardPool(role,{compact,rarity,faction}={}){
  const pool=[...(rules.boardingPools[role] ?? rules.boardingPools.fighter)];
  const origin=boardingFaction(faction);
  if(origin){
    const categories=new Set(hardwareGrades().filter(item=>pool.includes(item.baseOutfitId)).map(item=>item.category));
    pool.push(...catalogItems.filter(item=>item.faction===origin && !item.permit && categories.has(item.category)).map(item=>item.id));
    if(rarity==='Unique')pool.push(...catalogItems.filter(item=>item.faction===origin && item.tier==='Unique' && item.boardingSalvage===true).map(item=>item.id));
  }
  if(rarity==='Unique' && compact){
    const categories=new Set(hardwareGrades().filter(item=>pool.includes(item.baseOutfitId)).map(item=>item.category));
    pool.push(...catalogItems.filter(item=>item.tier==='Unique' && item.permit===compact && categories.has(item.category)).map(item=>item.id));
  }
  return [...new Set(pool)];
}
export function boardingUniqueCatalog(role,{compact,faction}={}){
  const pool=boardingRewardPool(role,{compact,faction,rarity:'Unique'}),origin=boardingFaction(faction);
  return catalogItems.filter(item=>item.tier==='Unique' && pool.includes(item.id) &&
    (item.permit===compact && compact || item.boardingSalvage===true && origin && item.faction===origin));
}
export function auxiliaryRewardPool(rarity){
  const bossSignatures=new Set(Object.values(prizeChampions).map(champion=>champion.signatureId));
  return gearTemplates.filter(item=>rarity!=='Unique' || !bossSignatures.has(item.namedId));
}
export function equipmentSources(family){
  const baseIds=new Set(rewardFamilyPool('Regular',family).map(item=>item.baseOutfitId));
  return Object.entries(boardingRoleNames).filter(([role])=>boardingRewardPool(role).some(id=>baseIds.has(id))).map(([,name])=>name);
}
export function validateRewardOdds(odds){
  return !!odds && ['Regular','Rare','Unique'].every(key=>Number.isFinite(odds[key]) && odds[key]>=0) &&
    odds.Regular+odds.Rare+odds.Unique===100;
}
for(const odds of [rules.mission,rules.namedChampion,...shippingContainers.map(container=>container.odds)])
  if(!validateRewardOdds(odds))throw Error('Invalid loot rarity distribution.');
export function rewardOdds({family='mission',key,captainTier,odds}={}){
  if(odds!==undefined){if(!validateRewardOdds(odds))throw Error('Invalid reward odds.');return odds;}
  if(family!=='boarding')return missionRewardOdds;
  if(Object.hasOwn(prizeChampions,key))return rules.namedChampion;
  const {rarePercent,uniquePercent=0}=captainTiers[captainTier] ?? captainTiers.standard;
  return {Regular:100-rarePercent-uniquePercent,Rare:rarePercent,Unique:uniquePercent};
}
// rewards.namedGear (owner 2026-12-11): a named catalogue outfit chosen by the pilot's own compact, e.g. {vorlon:'crystalReactor',shadow:'phaseDrive'}.
// The one lookup for validation (mission-graph.mjs) and for the draw (apps/server/reward-ledger.mjs drawItem). Null when the compact has no entry.
export const namedGearCompacts=Object.freeze(['vorlon','shadow']);
export function namedGearOutfit(namedGear,compact){
  const id=namedGear&&typeof namedGear==='object'&&namedGearCompacts.includes(compact)&&Object.hasOwn(namedGear,compact)?namedGear[compact]:null;
  const item=typeof id==='string'?catalogItems.find(entry=>entry.id===id):null;
  return item&&(!item.permit||item.permit===compact)?item:null;
}
export function rewardFamilyPool(rarity,family='mixed',{qualityIndex}={}){
  if(!Object.hasOwn(rewardFamilies,family))throw Error('Unknown equipment reward family.');
  if(family==='auxiliary')return auxiliaryRewardPool(rarity);
  return hardwareGrades().filter(item=>!item.permit && item.rarity===rarity &&
    (family==='mixed' || item.category===family || (family==='weapon' && !!item.weapon)) &&
    (qualityIndex===undefined || item.qualityIndex===qualityIndex));
}
// Containers use only public production designs. Authored auxiliary signatures,
// patron exclusives, hulls and ammunition never enter a purchasable random pool.
export function containerPool(){return rewardFamilyPool('Regular').map(item=>({id:item.baseOutfitId,name:item.baseName,
  category:item.category,rareBonuses:[...item.quality.rareBonuses],uniqueName:item.quality.uniqueName}));}
