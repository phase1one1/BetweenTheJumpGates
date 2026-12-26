// Contract level of generated combat contracts (owner 2026-11-28; replaces the per-rank shapes of 2026-11-27).
// Every pilot has one contract level (0-12): it rises by one for each successful generated combat contract and falls by one for each failure.
// The kill-based combat rank (pilot-record.mjs combatRanks) sets a floor (Unrated 0, Rookie 2, Veteran 4, Ace 6, Elite 9); the stored account
// field `contractLevel` is additive and optional, so a save without it simply starts at its rank floor.
// Each level is a notch on one ladder: a target THREAT (about +20 % per level) met by an opposition of ship class plus visible crew tier
// (npc-captains.mjs: green, standard, veteran, elite). Several mixes of the side's hull pool meet the same threat; one is drawn per contract
// (seeded by the contract id and level, so the card shows what will spawn). War raises the level by 1 (war 1-2) or 2 (war 3).
// Pay follows the threat actually spawned (one lethality function) and the gear odds follow the toughest ship.
import {combatRecord} from './pilot-record.mjs';
import {PAY_EXPONENT,shipThreat} from './ship-threat.mjs';
import {stepTier,tierOrder} from './npc-captains.mjs';
import {rewardOdds} from './loot-sources.mjs';
import {seedPick,seedRoll} from './seed-roll.mjs';
import {perDefinition} from './derived-cache.mjs';

// Rank rows keep the names the contract board shows; `floor` is the lowest contract level of that rank.
export const rankScaling=Object.freeze([
  {rank:0,name:'Unrated',floor:0},
  {rank:1,name:'Rookie',floor:2},
  {rank:2,name:'Veteran',floor:4},
  {rank:3,name:'Ace',floor:6},
  {rank:4,name:'Elite',floor:9},
].map(Object.freeze));
export const MAX_LEVEL=60;// a sanity bound for a stored value; the threat itself saturates earlier (MAX_SHIPS)
/** Steps a won / lost generated combat contract moves the level (the owner may make a loss cost more). */
export const LEVEL_UP=1,LEVEL_DOWN=1;
export const isRankScaled=definition=>definition?.contract?.rankScaled===true;
export const rankOfAccount=account=>combatRecord(account).rankLevel;
export const clampLevel=value=>Math.min(MAX_LEVEL,Math.max(0,Math.trunc(Number(value))||0));
/** The lowest contract level a combat rank has (an unknown rank counts as Unrated). */
export const floorOfRank=rank=>rankScaling[Math.min(4,Math.max(0,Math.trunc(Number(rank))||0))].floor;
/** The combat rank whose floor a level has reached (used to pick a typical ship in the balance kit). */
export const rankOfLevel=level=>rankScaling.findLast(row=>level>=row.floor).rank;
/** The pilot's contract level: the stored value, never below the combat-rank floor (so a save with no field starts at the floor). */
export const levelOfAccount=account=>Math.max(floorOfRank(rankOfAccount(account)),clampLevel(account?.contractLevel));
/** The level a run is committed to: the highest among its members. A run saved before levels existed has only member ranks, so it falls back to the rank floor. */
export const committedLevel=run=>Number.isSafeInteger(run?.level)?clampLevel(run.level):Math.max(0,...(run?.members??[]).map(member=>member.level!==undefined?clampLevel(member.level):floorOfRank(member.rank??0)));
/** The level a pilot may pick on a rank-scaled contract: 1 up to the current level (0 only while the current level is 0). */
export const pickRange=account=>{const current=levelOfAccount(account);return {min:Math.min(1,current),max:current};};
/** The pilot's picked level: the stored preference clamped into the range (the current level when none is stored). */
export function pickedLevel(account){
  const {min,max}=pickRange(account),stored=account?.contractPick;
  return Number.isSafeInteger(stored)?Math.min(max,Math.max(min,stored)):max;
}
/** A level the client asked for: an integer inside the range, else null (refused). */
export function validPick(account,value){
  const {min,max}=pickRange(account);
  return Number.isSafeInteger(value)&&value>=min&&value<=max?value:null;
}
/** Settle one finished generated combat contract on an account: +1 on success, -1 on failure (never below the rank floor). Returns {from,to} or null.
 *  A run flown at a picked level below the pilot's level at settle time moves nothing (run.level is absent on runs saved before the picker). */
export function settleContractLevel(account,definition,outcome,run){
  if(!isRankScaled(definition)||!['success','failure'].includes(outcome))return null;
  if(Number.isSafeInteger(run?.level)&&run.level<levelOfAccount(account))return null;
  const from=levelOfAccount(account),to=clampLevel(from+(outcome==='success'?LEVEL_UP:-LEVEL_DOWN)),floor=floorOfRank(rankOfAccount(account));
  account.contractLevel=Math.max(floor,to);
  return {from,to:account.contractLevel};
}
const round5=value=>Math.round(value/5)*5;

export {HULL_LETHALITY,shipThreat} from './ship-threat.mjs';

// Hull pools by side and class. Pirates fly the lawless hulls; a strike contract uses the enemy navy.
const pools={
  // Pirates fly every lawless or captured hull that has a fleet fit (corsairs are Salt Jackals; spurs are not separate hulls).
  pirate:{light:['salt-jackal','starfury','sentri'],heavy:['frazi','sentri'],medium:['thentus','dagkar','vorchan'],capital:[]},// raiders never fly capitals (owner 2026-12-05); a navy strike keeps its sides' capitals below
  earth:{light:['starfury'],heavy:['starfury'],medium:['artemis','olympus'],capital:['hyperion','omega','nova']},
  narn:{light:['frazi'],heavy:['frazi'],medium:['thentus','dagkar','vorchan'],capital:['gquan','tloth']},
  centauri:{light:['sentri'],heavy:['sentri'],medium:['maximus'],capital:['octurion']},
  minbari:{light:['nial'],heavy:['nial'],medium:['torotha','tinashi'],capital:['sharlin']},
};
/** The ladder: target threat per level (about +20 % a step) and who may lead it. Escorts are light ships of the pool (green or standard crew). */
// Target threat per level, tuned with the balance kit (tools/balance, contracts matrix, average pilot): about +20 % a step.
// It keeps climbing about 15 % a step to the top (level 20), so a pilot who keeps winning meets opposition that needs better ships and gear.
// Up to level 9 the steps are about +15-20 % (the typical ship of each rank wins about 75 % at its level's start). From level 10 the typical ship
// (the Elite rank's) is on its frontier: the table rises only about 7 % a step so the win rate falls off gradually instead of in a cliff.
// Past the table the threat keeps growing 15 % a level (open ended: better ships and upgrades are how a pilot goes on).
export const LEVEL_THREAT=Object.freeze([26,31,37,45,54,62,71,82,94,108,115,123,131,140,150,160]);
export const TABLE_LEVEL=LEVEL_THREAT.length-1,BEYOND_GROWTH=1.15;
export const levelThreat=level=>{const n=clampLevel(level);return n<=TABLE_LEVEL?LEVEL_THREAT[n]:Math.round(LEVEL_THREAT[TABLE_LEVEL]*Math.pow(BEYOND_GROWTH,n-TABLE_LEVEL));};
/** The most ships one contract spawns (the threat of a level past the point where this many elite capitals no longer reach it stops growing). */
export const MAX_SHIPS=6;// coordinator 2026-11-28: frame rate and readable fights; past it the threat grows by crew tier and heavier leaders only, then saturates
const bands=[
  // `lights`: how many of the side's light hulls may fly (the first is the weakest: a Salt Jackal flies before a Starfury, 2026-11-28 measurement).
  // `picks` names which light hulls of the pool fly (index; default the first `lights`): a green Sentri joins the Salt Jackal on the first two levels only (a Standard Sentri killed the typical ship 4 times in 6 at level 3).
  {upTo:1,lights:2,picks:[0,2],leaders:['light'],tiers:['green','standard'],escorts:0,escortTiers:['green']},
  {upTo:3,lights:1,leaders:['light'],tiers:['green','standard','veteran'],escorts:1,escortTiers:['green','standard']},
  {upTo:5,lights:2,leaders:['light'],tiers:['green','standard','veteran'],escorts:1,escortTiers:['green','standard']},
  {upTo:7,lights:2,leaders:['heavy','light'],tiers:['standard','veteran'],escorts:1,escortTiers:['green','standard']},
  {upTo:9,lights:2,leaders:['medium','heavy'],tiers:['standard','veteran','elite'],escorts:1,escortTiers:['green','standard']},
  {upTo:12,lights:2,leaders:['medium'],tiers:['green','standard','veteran','elite'],escorts:2,escortTiers:['green','standard']},// a capital ship is deadlier than its threat (Hyperion: 13 % win at level 12, 2026-11-28), so it leads from level 13
  {upTo:TABLE_LEVEL,lights:2,leaders:['capital','medium'],tiers:['standard','veteran','elite'],escorts:3,escortTiers:['green','standard','veteran']},
];
/** Past the table: elite capitals of the pool and then the best-fitting lighter ships are added, biggest first, until the target is met (at most MAX_SHIPS). */
function beyondMixes(pool,target){
  const tiers=['elite','veteran','standard'],mixes=[];
  const leads=[...pool.capital.map(hullId=>({hullId,class:'capital'}))];
  const lighter=pool.medium.map(hullId=>({hullId,class:'medium'}));// a side with one capital hull borrows a frigate leader when the target allows only one capital mix
  for(const lead of leads){
    const fits=tiers.filter(tier=>shipThreat(lead.hullId,tier)<=target*(1+TOLERANCE/3));
    // The best crew the target still allows, and the next one down (a second mix for a side with one capital hull).
    for(const leadTier of fits.length?fits.slice(0,2):['standard']){
      const candidates=[...pool.capital.flatMap(hullId=>tiers.map(tier=>({hullId,class:'capital',tier}))),
        ...pool.light.slice(0,2).flatMap(hullId=>[...tiers,'green'].map(tier=>({hullId,class:'light',tier})))]
        .filter(ship=>tierOrder.indexOf(ship.tier)<=tierOrder.indexOf(leadTier))// an escort is never better crewed than its leader
        .map(ship=>({ship,threat:shipThreat(ship.hullId,ship.tier)})).sort((a,b)=>b.threat-a.threat);
      const mix=[{hullId:lead.hullId,class:lead.class,tier:leadTier}];let total=shipThreat(lead.hullId,leadTier);
      while(mix.length<MAX_SHIPS){
        const next=candidates.find(entry=>total+entry.threat<=target*(1+TOLERANCE/3));
        if(!next)break;
        mix.push({...next.ship});total+=next.threat;
      }
      mixes.push(mix);
    }
    if(lead===leads.at(-1)&&mixes.length<2)leads.push(...lighter);
  }
  return mixes;
}
const TOLERANCE=.12;
/** Raiders (the pirate side) stop growing at level 15: at most 4 ships, frigates at most. Past it the crews climb toward champion (all champion by level 20). */
export const RAIDER_PLATEAU=15,RAIDER_CHAMPION_LEVEL=20,RAIDER_MAX_SHIPS=4;
/** Past the plateau the pack keeps its hulls but not its size: champion crews are tougher, so the threat may rise only about 2 % a level (flat from level 20)
 *  and escorts drop off the back of the pack to hold it (a champion frigate with one escort at the top). Balance spot-check 2026-12-05: 4 champions won 13 % at level 20, a +5 % a level cap 25 %. */
export const RAIDER_THREAT_GROWTH=.02;
const raiderCap=level=>levelThreat(RAIDER_PLATEAU)*(1+RAIDER_THREAT_GROWTH*Math.min(Math.max(0,level-RAIDER_PLATEAU),RAIDER_CHAMPION_LEVEL-RAIDER_PLATEAU));
function champions(mix,level){
  const top=tierOrder.indexOf('champion'),progress=Math.min(1,(level-RAIDER_PLATEAU)/(RAIDER_CHAMPION_LEVEL-RAIDER_PLATEAU));
  const cap=raiderCap(level);
  const promoted=mix.map((ship,i)=>{
    const from=tierOrder.indexOf(ship.tier),raw=from+(top-from)*progress;
    return {...ship,tier:tierOrder[Math.min(top,i===0?Math.ceil(raw-1e-9):Math.floor(raw+1e-9))]};// the leader is promoted first
  });
  while(promoted.length>1&&threatOfMix(promoted)>cap)promoted.pop();
  return promoted;
}
const threatOfMix=mix=>mix.reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0);
const poolOf=side=>pools[side]??pools.pirate;
const bandOf=level=>bands.find(band=>level<=band.upTo);
const candidateCache=new Map();
/** Every mix [{hullId,class,tier}] (leader first) within TOLERANCE of the level's threat; when none fits, the closest few. */
export function mixesFor(side,level){
  const key=side+':'+level;
  if(candidateCache.has(key))return candidateCache.get(key);
  if(side==='pirate'&&level>RAIDER_PLATEAU){const plateau=mixesFor(side,RAIDER_PLATEAU).map(mix=>champions(mix,level));candidateCache.set(key,plateau);return plateau;}
  if(level>TABLE_LEVEL){const beyond=beyondMixes(poolOf(side),levelThreat(level));candidateCache.set(key,beyond);return beyond;}
  const band=bandOf(level),pool=poolOf(side),target=levelThreat(level),all=[],seen=new Set();
  const bandLights=(band.picks??Array.from({length:band.lights},(_,i)=>i)).map(i=>pool.light[i]).filter(Boolean);
  const lights=bandLights.flatMap(hullId=>band.escortTiers.map(tier=>({hullId,class:'light',tier})));
  const escortSets=[[]];// every multiset of up to `escorts` light escorts
  const grow=(prefix,from,left)=>{for(let i=from;i<lights.length;i++){const set=[...prefix,lights[i]];escortSets.push(set);if(left>1)grow(set,i,left-1);}};
  if(band.escorts>=1)grow([],0,band.escorts);
  for(const kind of band.leaders)for(const hullId of (kind==='light'?bandLights:pool[kind]))for(const tier of band.tiers){
    for(const escorts of escortSets){
      if(escorts.some(ship=>tierOrder.indexOf(ship.tier)>tierOrder.indexOf(tier)))continue;// an escort is never better crewed than its leader
      const mix=[{hullId,class:kind,tier},...escorts],signature=mix.map(ship=>ship.hullId+'/'+ship.tier).join('+');
      if(seen.has(signature))continue;seen.add(signature);
      all.push({mix,threat:mix.reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0)});
    }
  }
  // The window leans to the easy side (-12 %, +4 %): a mix above its target measured deadly for the typical ship (2026-11-28).
  // The bottom of the ladder has few hulls near its small targets, so up to level 5 the window opens upwards (+12 %); +30 % let a Veteran Sentri
  // (57 against 45) kill the typical ship 3 times in 3 at level 3 (2026-11-28).
  const high=level<=5?.12:TOLERANCE/3;
  const within=all.filter(entry=>entry.threat/target-1>=-TOLERANCE&&entry.threat/target-1<=high);
  // At least two mixes at every level (a side with few hulls borrows the next closest, which may sit just outside the window).
  const closest=[...all].sort((a,b)=>Math.abs(Math.log(a.threat/target))-Math.abs(Math.log(b.threat/target)));
  const chosen=(within.length>=2?within:[...within,...closest.filter(entry=>!within.includes(entry))].slice(0,2)).map(entry=>entry.mix);
  candidateCache.set(key,chosen);
  return chosen;
}
/** Raider packs past the plateau for a contract that asks for variety (contract.variedPacks): every make-up of frigates, heavy and light fighters that
 *  meets the same threat, one mix for each make-up, so each is equally likely. The crews are the plateau's: led by elite or better, all champion from level 20. */
export function variedRaiders(level){
  const key='varied:'+level;
  if(candidateCache.has(key))return candidateCache.get(key);
  const cap=raiderCap(level),pool=pools.pirate,all=level>=RAIDER_CHAMPION_LEVEL,near=level>=RAIDER_CHAMPION_LEVEL-2;
  const classes=new Map(['light','heavy','medium'].flatMap(kind=>pool[kind].map(hullId=>[hullId,kind])));
  const crews=(hulls,tiers)=>hulls.flatMap(hullId=>tiers.map(tier=>({hullId,class:classes.get(hullId),tier})));
  const leaders=crews([...classes.keys()],all?['champion']:['elite','champion']);
  const escorts=crews([...classes.keys()].filter(hullId=>classes.get(hullId)!=='medium'),all?['champion']:near?['veteran','elite','champion']:['standard','veteran','elite']);
  const best=new Map();
  const consider=mix=>{
    const total=threatOfMix(mix);
    if(total<cap*(1-TOLERANCE)||total>cap*(mix.length===1?LONE_ROOM:1))return;
    const makeup=mix.map(ship=>ship.hullId).sort().join('+'),known=best.get(makeup);
    if(!known||Math.abs(total-cap)<Math.abs(known.total-cap))best.set(makeup,{mix,total});
  };
  const grow=(mix,from)=>{
    consider(mix);
    if(mix.length>=RAIDER_MAX_SHIPS||threatOfMix(mix)>cap)return;
    for(let i=from;i<escorts.length;i++)if(shipThreat(escorts[i].hullId,escorts[i].tier)<=shipThreat(mix[0].hullId,mix[0].tier)&&tierOrder.indexOf(escorts[i].tier)<=tierOrder.indexOf(mix[0].tier))grow([...mix,escorts[i]],i);
  };
  for(const leader of leaders)grow([leader],0);
  const mixes=[...best.values()].map(entry=>entry.mix);
  candidateCache.set(key,mixes);
  return mixes;
}
const LONE_ROOM=1.08;// a single frigate may stand a little above the threat: it has no wing to cover it
const suffix={medium:' frigate',capital:' flagship'};
const sideOf=definition=>definition?.contract?.variant==='strike'&&pools[definition.contract.enemy]?definition.contract.enemy:'pirate';
const warOf=definition=>Number(definition?.contract?.war)||0;
/** War raises the level by 1 (war 1-2) or 2 (war 3). */
export const warBonus=definition=>{const war=warOf(definition);return war>=3?2:war>=1?1:0;};
function seeded(text){let value=2166136261;for(const char of text)value=Math.imul(value^char.charCodeAt(0),16777619);return (value>>>0)/4294967296;}
/** The effective ladder level of a contract for a pilot at this level (war included, `shift` for a spawn that asks for easier or harder). */
export const effectiveLevel=(definition,level,shift=0)=>clampLevel((Math.trunc(Number(level))||0)+warBonus(definition)+shift);
// Bounties (owner 2026-12-19). From level 4 a raider contract sometimes has a named captain with a champion crew at the head of the pack.
// The captain's ship alone is worth about the level's target, so escorts are dropped until the pack is no stronger than an ordinary one.
export const BOUNTY_FROM=4,BOUNTY_PAY=1.3,BOUNTY_GEAR=.5;
export const bountyChance=effective=>effective<BOUNTY_FROM?0:.06+.14*Math.min(1,(effective-BOUNTY_FROM)/8);
const BOUNTY_ROOM=1.04,BOUNTY_ESCORTS=2;
// contract.captainLed: the captain always flies with the main pack, at every level (the last fight of an operation, a rival who is back).
// contract.returning: that rival has hired better escorts since.
const RETURN_ROOM=1.12;
const wantsVariety=definition=>definition?.contract?.variedPacks===true;
function bountyPack(definition,level,ward){
  const effective=effectiveLevel(definition,level,ward?-warBonus(definition):0);
  if(definition?.contract?.captainLed&&definition.contract.captain)return captainPack(definition,effective,ward);
  if(!definition?.contract?.bounty||!definition.contract.captain||clampLevel(level)<BOUNTY_FROM||effective>RAIDER_PLATEAU)return null;
  const seed=definition.id+':bounty:'+effective;
  if(seedRoll(seed)>=bountyChance(effective))return null;
  return captainPack(definition,effective,ward);
}
function captainPack(definition,effective,ward){
  const seed=definition.id+':bounty:'+effective,returning=!!definition.contract.returning;
  if(effective>RAIDER_PLATEAU){
    // Past the plateau the ordinary packs are already as strong as raiders get: one with a champion at its head.
    const mix=seedPick(variedRaiders(effective).filter(ships=>ships[0].tier==='champion'),seed+':lead');
    return mix.map(ship=>({...ship,tier:returning?stepTier(ship.tier,1):ship.tier}));
  }
  const ordinary=ward?threatOfMix(drawMix(definition,effective).map(ship=>({...ship,tier:stepTier(ship.tier,WARD_TIER_STEPS)}))):levelThreat(effective);
  // The smallest champion always fits, so the raiders who hunt a convoy (a weaker pack) can have a captain from level 4 as well.
  const pool=pools.pirate,room=Math.max(ordinary*(returning?RETURN_ROOM:BOUNTY_ROOM),shipThreat(pool.light[0],'champion')),hulls=new Map(['light','heavy','medium'].flatMap(kind=>pool[kind].map(hullId=>[hullId,kind])));
  const leads=[...hulls].map(([hullId,kind])=>({hullId,class:kind,tier:'champion'})).filter(ship=>shipThreat(ship.hullId,ship.tier)<=room);
  if(!leads.length)return null;
  const strongest=Math.max(...leads.map(ship=>shipThreat(ship.hullId,ship.tier)));
  const pack=[seedPick(leads.filter(ship=>shipThreat(ship.hullId,ship.tier)>=strongest*.8),seed+':lead')];
  const escorts=(returning?['veteran','standard','green']:['standard','green']).map(tier=>({hullId:pool.light[0],class:'light',tier}));
  while(pack.length<=BOUNTY_ESCORTS){
    const next=escorts.find(ship=>threatOfMix(pack)+shipThreat(ship.hullId,ship.tier)<=room);
    if(!next)break;
    pack.push({...next});
  }
  return pack;
}
/** Whether a named captain leads the pack at this pilot level. */
export const bountyAt=perDefinition((definition,level)=>!!bountyPack(definition,level,hasWardAttack(definition)));
const mixesOf=(definition,effective)=>wantsVariety(definition)&&sideOf(definition)==='pirate'&&effective>RAIDER_PLATEAU?variedRaiders(effective):mixesFor(sideOf(definition),effective);
const drawMix=(definition,effective)=>{const mixes=mixesOf(definition,effective);return mixes[Math.floor(seeded(String(definition?.id??'')+':'+effective)*mixes.length)%mixes.length];};
// Raiders of a contract that names its gang fly under call signs, its frigates under their own names. `earlier` is how many packs of the same
// gang came before: other ships, and never the captain again.
function gangNames(definition,entries,earlier,led=false){
  const gang=definition?.contract?.gang,captain=definition?.contract?.captain,used={calls:earlier*3,frigates:earlier};
  if(!gang)return entries;
  const next=kind=>gang[kind][used[kind]++%gang[kind].length];
  return entries.map((entry,i)=>i===0&&captain&&(led||!earlier&&!definition.contract.captainLed&&entry.tier==='champion')?{...entry,name:captain.name+' · '+captain.ship,captain:captain.name}:{...entry,name:next(entry.class==='medium'?'frigates':'calls')});
}
/** One ship on its own, as heavy as the level's threat allows: a frigate wherever one fits, else the best fighter. */
function soloShip(definition,effective){
  const side=sideOf(definition),pool=poolOf(side),target=(side==='pirate'&&effective>RAIDER_PLATEAU?raiderCap(effective):levelThreat(effective))*(1+TOLERANCE/3);
  const fits=['light','heavy','medium'].flatMap(kind=>pool[kind].flatMap(hullId=>tierOrder.map(tier=>({hullId,class:kind,tier})))).filter(ship=>shipThreat(ship.hullId,ship.tier)<=target);
  const frigates=fits.filter(ship=>ship.class==='medium'),open=frigates.length?frigates:fits;
  if(!open.length)return {hullId:pool.light[0],class:'light',tier:'green'};
  const most=Math.max(...open.map(ship=>shipThreat(ship.hullId,ship.tier)));
  return seedPick(open.filter(ship=>shipThreat(ship.hullId,ship.tier)>=most*.85),definition.id+':solo:'+effective);
}
/** The ships a rank-scaled contract spawns at this level: [{hullId,name,tier,class}], leader first. `shift` moves the ladder level (war excluded),
 *  `tierSteps` moves every crew tier, `extra` adds green light escorts, `war:false` skips the war bonus (raiders hunting a ward). */
export function opposition(definition,level,{shift=0,extra=0,name='Raider',tierSteps=0,war=true,bounty=true,earlier=shift?1:0,solo=false}={}){
  if(solo){
    const ship=soloShip(definition,effectiveLevel(definition,level,shift-(war?0:warBonus(definition))));
    return gangNames(definition,[{...ship,name:name+(suffix[ship.class]??'')}],Math.max(1,earlier));
  }
  // The captain comes once, with the contract's main pack (no level shift).
  const led=bounty&&shift===0&&sideOf(definition)==='pirate'?bountyPack(definition,level,!war):null;
  if(led)return gangNames(definition,led.map(entry=>({hullId:entry.hullId,tier:entry.tier,name,class:entry.class})),earlier,true);
  const effective=clampLevel((Math.trunc(Number(level))||0)+(war?warBonus(definition):0)+shift),side=sideOf(definition);
  const mix=drawMix(definition,effective);
  const pool=poolOf(side);
  const entries=[...mix.map(ship=>({...ship}))];
  for(let n=0;n<extra&&(side!=='pirate'||entries.length<RAIDER_MAX_SHIPS);n++)entries.push({hullId:pool.light[0],class:'light',tier:'green'});
  const ships=entries.map(entry=>({hullId:entry.hullId,tier:stepTier(entry.tier,tierSteps),name:name+(suffix[entry.class]??''),class:entry.class}));
  return side==='pirate'?gangNames(definition,ships,earlier):ships;
}
// A run's committed level is the highest among its members; a ship that has to be disabled, not destroyed, keeps its authored strength.
const leaves=objective=>objective?.objectives?objective.objectives.flatMap(leaves):[objective];
const isDisableTarget=(definition,group)=>Object.values(definition.nodes??{}).some(node=>leaves(node.objective).some(item=>item?.type==='disable'&&item.group===group));
// One rule for every contract kind: raiders sent after a ward (spec.attackGroup, as in a convoy ambush) have a crew one tier lower (never below
// green), because the pilot has to protect the ward as well as win.
export const WARD_TIER_STEPS=-1;
// The spawn effect (any node, any depth) of this group names the ward it hunts in `attackGroup`.
// Raiders hunt a ward when the ships they attack are the subject of an escort or defend objective. Robbing ships the mission can be won
// without (a shakedown) is not that, so such raiders keep their full strength and war bonus.
const wardGroups=(node,out=new Set())=>{
  if(node&&typeof node==='object'){if(['escort','defend'].includes(node.type)&&node.group)out.add(node.group);for(const value of Object.values(node))wardGroups(value,out);}
  return out;
};
const attacksWard=(node,group,wards=wardGroups(node))=>Array.isArray(node)?node.some(item=>attacksWard(item,group,wards)):node&&typeof node==='object'
  ?((group===undefined||node.group===group)&&wards.has(node.attackGroup))||Object.values(node).some(item=>attacksWard(item,group,wards)):false;
const hasWardAttack=perDefinition(definition=>attacksWard(definition?.nodes));
/** What the contract spawns at a level, as the card shows it (ward raiders skip the war bonus and are one tier lower). */
export const contractOpposition=(definition,level,options={})=>hasWardAttack(definition)?opposition(definition,level,{...options,war:false,tierSteps:WARD_TIER_STEPS}):opposition(definition,level,options);
/** A hostile attacker spec expanded into the ships its level calls for (one spec per ship), or null when the spec is spawned as written. */
export function runOpposition(run,group,spec){
  const definition=run?.definitionSnapshot;
  if(!isRankScaled(definition)||isDisableTarget(definition,group))return null;
  const ward=attacksWard(definition.nodes,group);
  // Raiders hunting a ward skip the war bonus: at war 2 a frigate on a freighter killed the ward at the gate arrival in 80-90 % of flown runs
  // while the pilot kept full hull (2026-11-28). War still raises the opposition the pilot fights directly.
  const earlier=Object.entries(run.groups??{}).filter(([id,record])=>id!==group&&record.config?.hostile&&record.config.ships?.some(ship=>ship.role==='attacker')).length;
  // A captain who may become a rival (contract.rivals, rivals.mjs) leaves through a jump point when badly hurt, or stands and fights. Never a run for the gate.
  const slips=rivalSlips(definition,run.id);
  return opposition(definition,committedLevel(run),{shift:spec.tierShift??0,earlier,solo:spec.solo===true,extra:Math.max(0,(spec.count??1)-1),name:spec.name,tierSteps:ward?WARD_TIER_STEPS:0,war:!ward}).map(entry=>
    ({...spec,hullId:entry.hullId,name:entry.name,count:1,tier:entry.tier,...((spec.solo||entry.captain&&(definition.contract.rivals||definition.contract.captainLed))&&{standFast:true}),...(ward&&entry.class!=='medium'&&{flightStyle:'pack'}),...(entry.captain&&entry.class!=='medium'&&{flightStyle:'press'}),...(entry.captain&&slips&&{jumpOutAt:RIVAL_SLIPS_AT})}));
}

// Rivals (rivals.mjs): how often a badly hurt captain has a jump point waiting, and the share of hull, armour and shield at which it opens.
export const RIVAL_SLIP_CHANCE=.45,RIVAL_SLIPS_AT=.35;
export const rivalSlips=(definition,runId)=>!!definition?.contract?.rivals&&!definition.contract.returning&&seedRoll(runId+':slip')<RIVAL_SLIP_CHANCE;
export const DRIVEN_OFF_PAY=.6;// of the contract's pay, when its captain got away

const hullTitle=hullId=>hullId.split(/[-_]/).map(part=>part[0].toUpperCase()+part.slice(1)).join(' ');
const counts={2:'pair',3:'trio',4:'quartet'};
/** "Veteran-led Starfury pair", "Standard Thentus frigate with 2 Salt Jackal escorts": the threat as the contract card reads it. */
export function threatSummary(ships){
  if(!ships.length)return 'None';
  const [lead,...rest]=ships,label=tier=>tier[0].toUpperCase()+tier.slice(1);
  const kind=ship=>hullTitle(ship.hullId)+(suffix[ship.class]??'');
  if(lead.captain)return lead.captain+' · '+threatSummary([{...lead,captain:undefined},...rest]);
  if(!rest.length)return label(lead.tier)+' '+kind(lead);
  if(rest.every(ship=>ship.hullId===lead.hullId&&ship.class===lead.class)){
    const mixed=rest.some(ship=>ship.tier!==lead.tier),group=hullTitle(lead.hullId)+(suffix[lead.class]??'')+' '+(counts[ships.length]??'flight');
    return mixed?label(lead.tier)+'-led '+group:label(lead.tier)+' '+group;
  }
  const escorts=new Map();for(const ship of rest)escorts.set(hullTitle(ship.hullId),(escorts.get(hullTitle(ship.hullId))??0)+1);
  return label(lead.tier)+' '+kind(lead)+' with '+[...escorts].map(([name,count])=>(count>1?count+' ':'')+name).join(' and ')+' '+(rest.length>1?'escorts':'escort');
}

// The pay counts the ships spawned (class and crew tier): a bigger or better-crewed ship always pays more.
const threatOf=perDefinition((definition,level)=>contractOpposition(definition,level,{bounty:false}).reduce((sum,ship)=>sum+shipThreat(ship.hullId,ship.tier),0));
/** The pay multiplier for this contract at this level: the threat spawned against one standard-crew light fighter of the same side (never below 1). */
export const lethalityPay=perDefinition((definition,level)=>{
  const reference=poolOf(sideOf(definition)).light[0];
  // A higher level never pays less than a lower one (a mix is drawn, so a level's raw threat can dip below the last).
  const top=clampLevel(level);
  let threat=0;
  for(let l=0;l<=top;l++)threat=Math.max(threat,threatOf(definition,l));
  // Raiders past the all-champion level keep the same pack, so the pay climbs 4 % a level instead.
  const beyond=sideOf(definition)==='pirate'?1+.04*Math.max(0,top-RAIDER_CHAMPION_LEVEL):1;
  return Math.max(1,Math.pow(threat/shipThreat(reference,'standard'),PAY_EXPONENT)*beyond);
});
/** The credits a pilot at this level is offered for a generated combat contract (other definitions are returned unchanged). */
export const scaledCredits=(definition,credits,level)=>isRankScaled(definition)?round5(credits*lethalityPay(definition,level)*(bountyAt(definition,level)?BOUNTY_PAY:1)):credits;
/** What one member of a finished run is paid (the run's credits at that member's committed level; a run saved before levels has only a rank). */
export function memberBaseCredits(run,member){
  const level=Number.isSafeInteger(run.level)?run.level:member?.level!==undefined?member.level:floorOfRank(member?.rank??0);
  const credits=scaledCredits(run.definitionSnapshot,run.rewardCredits,level);
  return run.drivenOff?round5(credits*DRIVEN_OFF_PAY):credits;
}

/** The gear a rank-scaled contract can pay: only a medium or capital opposition carries any (35 % and certain). The odds are the crew tier's
 *  own Rare and Unique chances (rewardOdds, the same table a boarded ship uses), taken from the best-crewed medium or capital ship. */
export const tierGear=(definition,level)=>{const gear=gearAt(definition,level);return gear&&{...gear,odds:{...gear.odds}};};// a run keeps the odds
const gearAt=perDefinition((definition,level)=>{
  if(!isRankScaled(definition)||definition.rewards?.rewardFamily)return null;
  const ships=contractOpposition(definition,level),bounty=bountyAt(definition,level);
  const prize=bounty?ships[0]:ships.find(ship=>ship.class==='capital')??ships.find(ship=>ship.class==='medium')??(wantsVariety(definition)&&ships[0].tier==='champion'?ships[0]:undefined);
  if(!prize)return null;
  const odds=rewardOdds({family:'boarding',captainTier:prize.tier});
  const text=Object.entries(odds).filter(([rarity,chance])=>rarity!=='Regular'&&chance>0)
    .map(([rarity,chance])=>rarity+' '+chance+' %').join(', ');
  // owner 2026-11-28: capital was a sure drop (chance 1)
  // Sure gear holds from the level that opens the contract, so a pilot who picks an easier fight takes the ordinary chance.
  // A champion-led pack (raiders past level 15) pays gear more often, and a little more with every level.
  const champion=prize.tier==='champion',sure=definition.contract.sureGear&&clampLevel(level)>=(definition.requirements?.contractLevel??0),chance=sure?1:prize.class==='capital'?.5:bounty?BOUNTY_GEAR:champion?Math.min(.9,.6+.02*Math.max(0,clampLevel(level)-RAIDER_CHAMPION_LEVEL)):.35;
  return {chance,odds,text};
});
/** Decided once when a run starts, from its id, so the roll is the same for every claim. */
export function gearRoll(runId){
  let hash=2166136261;
  for(const char of String(runId))hash=Math.imul(hash^char.charCodeAt(0),16777619)>>>0;
  return (hash%10000)/10000;
}
