import {goodNews} from './law-notice.mjs';
import {hostileNavy} from './npc-captains.mjs';
import {navyName,systemNavy} from './npc-engagement.mjs';
import {worldClockMs} from './tick-rate.mjs';
import {worldRegions} from './world-region.mjs';
import {awardTrainingXp} from './pilot-training-account.mjs';

export const combatRanks=Object.freeze([
  {name:'Unrated',kills:0},{name:'Rookie',kills:1},{name:'Veteran',kills:5},
  {name:'Ace',kills:15},{name:'Elite',kills:40},
].map(Object.freeze));

function counters(account) {
  const record=account?.combatRecord;
  const count=(value,fallback=0)=>Number.isSafeInteger(value) && value>=0?value:fallback;
  return {kills:count(record?.kills),civilianKills:count(record?.civilianKills),
    duelWins:count(record?.duelWins,account?.lastDuel?.won===true?1:0),
    duelLosses:count(record?.duelLosses,account?.lastDuel?.won===false?1:0)};
}

export function combatRecord(account) {
  const record=counters(account);
  const rankLevel=combatRanks.findLastIndex(rank=>record.kills>=rank.kills),next=combatRanks[rankLevel+1];
  return {...record,rankLevel,rank:combatRanks[rankLevel].name,nextRank:next?.name ?? null,nextAt:next?.kills ?? null};
}

export function afterDuel(account,won) {
  const result=counters(account);
  result[won?'duelWins':'duelLosses']++;
  return result;
}

export function serviceCounters(account) {
  // A saved/departed pilot and their rounds in flight share the same record.
  return account.combatRecord ??= counters(account);
}

export function commendLocalService(account,systemId,reason) {
  const record=serviceCounters(account);
  const service=record.localService ??= {};
  service[systemId]=(service[systemId] ?? 0)+1;
  const heat=account.localHeat?.[systemId] ?? 0;
  if(heat>0)account.localHeat[systemId]=heat-1;
  const result=heat>0?' Local heat '+heat+' → '+(heat-1)+'.':'';
  return reason+' · Local commendation '+service[systemId]+'.'+result;
}

// Fighting raiders in a navy's space earns its standing (owner 2026-12-04): +1 per raider or pirate destroyed or disabled, at most 5 per navy per
// in-game day (an hour of sim time). The one place every kill path reaches: recordNpcDestruction (destroyed) and a boarded prize (disabled).
// `account.raiderStandingToday` ({navy:{day,count}}) is transient: settleTransientSides drops it on load.
export const RAIDER_STANDING_GAIN=1;
export const RAIDER_STANDING_DAILY_CAP=5;
export const STANDING_DAY_SECONDS=3600;
export const isRaiderShip=ship=>Boolean(ship && (ship.legalRole==='pirate' || ship.kind==='raider' || ship.escortRaider || (ship.fleetFaction ?? ship.faction)==='outlaw'));
export function creditRaiderDefeat(world,account,victim) {
  if(!account || !isRaiderShip(victim) || victim.account || victim.standingCredited)return '';
  const navy=systemNavy(world);
  if(!navy)return '';
  victim.standingCredited=true;
  const day=Math.floor(worldClockMs(world)/1000/STANDING_DAY_SECONDS);
  const today=(account.raiderStandingToday??={});
  const entry=today[navy]?.day===day?today[navy]:(today[navy]={day,count:0});
  if(!(entry.count<RAIDER_STANDING_DAILY_CAP))return '';
  entry.count++;
  const standing=(account.missionStanding??={});
  const now=Math.max(-100,Math.min(100,(Number.isFinite(standing[navy])?standing[navy]:0)+RAIDER_STANDING_GAIN));
  standing[navy]=now;
  return ' '+navyName(navy)+' standing +'+RAIDER_STANDING_GAIN+' ('+Math.round(now)+').';
}

// A mission files every enemy as a pirate for the law's purposes; one that flies for a power is no raider.
const foreignWarship=victim=>!victim.championKey && !['outlaw','civilian','raider',undefined].includes(victim.fleetFaction??victim.faction);
export function recordNpcDestruction(world,account,victim,previousHull,attackerKey) {
  if (!account || previousHull<=0 || victim.hull!==0 || victim.account || victim.oreRock || victim.boxes) return;
  if (victim.trainingDrone) return;
  // Convoy escorts return fire when provoked. Their temporary target cannot
  // turn a neutral ship into a combat victory. A naval invader keeps its
  // original flag even if disabled and detached from its formation.
  const enemyNavy=hostileNavy(world,victim);
  // Customs authorizes seizure of a confirmed smuggler. Destroying the
  // evidence does not earn a seizure commendation or a combat victory.
  if(victim.legalRole==='smuggler' || victim.frontierRole==='smuggler')return;
  const raider=victim.legalRole==='pirate' || victim.kind==='raider' || victim.escortRaider || victim.championKey;
  const provoker=world.pilots?.get(victim.provokedBy);
  const provoked=Boolean(provoker&&(provoker.legalId??provoker.id)===attackerKey);
  const hostile=raider || (enemyNavy&&!provoked) || (victim.bountyContract && !victim.withdrawal && (victim.bountyTargetKey===attackerKey || victim.standingHunterFaction));
  const key=hostile?'kills':'civilianKills';
  const record=serviceCounters(account);
  record[key]=(record[key] ?? 0)+1;
  if(hostile && !worldRegions.get(world)?.trainingReplay){
    const points={green:5,standard:10,veteran:15,elite:15,champion:15}[victim.captainTier??'standard']??0;
    awardTrainingXp(account,points);
  }
  // Nobody is commended by the people whose own ship it was: a mission may set the local navy against the pilot.
  if(raider&&!(victim.missionEntity&&victim.faction===systemNavy(world)))account.lawNotice=goodNews(commendLocalService(account,world.systemId,foreignWarship(victim)?'Hostile ship destroyed':'Raider destroyed')+creditRaiderDefeat(world,account,victim));
}

