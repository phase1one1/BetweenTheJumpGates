// The crew tier a targeted ship shows (owner 2026-11-28): Green crew, Standard crew, Veteran crew, Elite crew, Champion captain.
// Traffic and mission ships carry `captainTier` (npc-captains.mjs); a named champion carries `championKey`. Ships with neither show nothing.
import {captainTiers} from '../../packages/sim/npc-captains.mjs';
import {prizeChampions} from '../../packages/sim/prize-champions.mjs';
import {rewardOdds,rewardPresentationOdds} from '../../packages/sim/loot-sources.mjs';

// No ordinary rank on a ship nobody reads: "Green" on a Shadow vessel says nothing true, and an unresolved contact gives nothing away.
const unread=entity=>entity?.shrouded||entity?.faction==='shadow';
const tierOf=entity=>entity?.championKey?'champion':unread(entity)?null:captainTiers[entity?.captainTier]?entity.captainTier:null;
/** The target card line: "Green crew" ... "Champion captain", or '' when the contact has no tier. */
export const crewTierLabel=entity=>captainTiers[tierOf(entity)]?.label??'';
/** The short form for the target label next to the name: "Green" ... "Champion". */
export const crewTierShort=entity=>{const tier=tierOf(entity);return tier?tier[0].toUpperCase()+tier.slice(1):'';};

export function crewBoardingOddsText(entity){
  if(!tierOf(entity))return '';
  const {Rare,Unique}=Object.hasOwn(prizeChampions,entity.championKey)
    ? rewardOdds({family:'boarding',key:entity.championKey})
    : {Rare:entity.boardingRarePercent,Unique:entity.boardingUniquePercent};
  const odds=Object.entries(rewardPresentationOdds({Rare,Unique})).filter(([,value])=>value>0);
  return odds.length?'Boarding rewards: '+odds.map(([grade,value])=>Number(value.toFixed(6))+'% '+grade).join(' · '):'';
}
