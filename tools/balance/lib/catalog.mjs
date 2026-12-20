// What the matrices are made of: enemy ladders, player ships, the rank -> ship mapping, the generated-contract pool, story missions.
import {generateMissionContracts} from '../../../packages/sim/mission-contracts.mjs';
import {missionDefinitions} from '../../../content/missions/index.mjs';
import {shipSales,describeLoadout,weaponCatalog,weapons,damageTypes,replacementPreview} from '../../../packages/sim/flight-content.mjs';
import outfitCatalog from '../../../packages/sim/outfit-catalog.json' with {type:'json'};
import {chapterShips} from '../../../packages/sim/mission-combat-flight.mjs';
import {fleetFits,fleetWeapons} from '../../../packages/sim/faction-fleet.mjs';
import {combatLeaves} from './play.mjs';

/** Enemy ladder hulls: the pirate ladder (combat-rank-scaling.mjs pirateLadder) and every navy ladder hull (navyHulls), light to capital. */
export const enemyLadders={
  pirate:['salt-jackal','starfury','frazi','thentus','dagkar','vorchan','hyperion','tloth'],
  earth:['starfury','artemis','hyperion'],narn:['frazi','thentus','gquan'],centauri:['sentri','maximus','octurion'],minbari:['nial','torotha','sharlin']
};
export const enemyHulls=[...new Set(Object.values(enemyLadders).flat())];

/** Every ship a player can own: the ship sales (hull + default loadout). `special` marks story-only hulls. */
export const playerShips=shipSales.map(sale=>{
  const fit=describeLoadout(sale.loadoutId);
  return {loadout:sale.loadoutId,name:sale.name,price:sale.price,special:/vorlon|technomage|sun-hawk|white-star/.test(sale.loadoutId),
    hull:fit.hull.hull,armor:fit.hull.armor,shield:fit.shield,health:fit.hull.hull+fit.hull.armor+fit.shield};
});

/**
 * Outfitter variants of a ship: every single swap the real outfitter would offer (packages/sim replacementPreview over the real outfit catalog) of the
 * primary weapon, the secondary rack and the shield, point defence excluded. Each is {id (a fit id the sim resolves), swap, mount, outfit, price}; the
 * price is the ship's price plus the new part minus the part it replaces (catalog prices; factory parts are not in the catalog and cost nothing).
 */
export function outfitterVariants(loadoutId){
  const fit=describeLoadout(loadoutId),sale=shipSales.find(entry=>entry.loadoutId===loadoutId);
  if(!fit||!sale)return [];
  const installed=new Map(fit.installed.map(row=>[row.mountId,row.id])),seen=new Set([fit.id]),out=[];
  const slots=[['primary',fit.primary?.mountId],['secondary',fit.secondary?.mountId],['shield','systems']].filter(([,mount])=>mount);
  for(const [id,item] of Object.entries(outfitCatalog)){
    const weapon=!!item.weapon,shield=item.category==='shield';
    if(!weapon&&!shield)continue;
    if(weapon&&(weapons[item.weapon]?.pointDefense||/pointdefense/i.test(item.weapon)))continue;
    for(const [slot,mount] of slots){
      if((slot==='shield')!==shield)continue;
      if(slot==='primary'&&item.socket!=='gun')continue;
      if(installed.get(mount)===id)continue;
      let next;
      try{next=replacementPreview(fit,id,false,mount)?.fit;}catch{continue;}
      if(!next?.id||seen.has(next.id)||!next.primary)continue;
      try{describeLoadout(next.id);}catch{continue;}
      seen.add(next.id);
      out.push({id:next.id,swap:slot+':'+id,mount,outfit:id,price:sale.price+(item.price??0)-(outfitCatalog[installed.get(mount)]?.price??0)});
    }
  }
  return out;
}

// Rank -> ship. "Typical" is the ship the existing tuning assumed (coordinator 2026-11-28: Meridian at rank 0-1, Aurora at rank 2-3, Sky Serpent at
// rank 4). "Available" is every ship a player of that combat rank can plausibly own: the chapter ships of the matching story chapter and earlier
// (rank r ~ chapter r+1; rank 4 ~ chapter 5). weakest/strongest = least/most total health among those (hull+armor+shield).
export const typicalShip={0:'meridian-courier',1:'meridian-courier',2:'aurora-standard',3:'aurora-standard',4:'sky_serpent-retrofit'};
export function availableShips(rank){
  const chapter=Math.min(5,rank+1),ids=new Set();
  for(let c=1;c<=chapter;c++)for(const id of chapterShips[c]??[])ids.add(id);
  return [...ids];
}
// Ship "power" for picking the weakest and strongest ship available: total health x the loadout's weapon damage per second against hull at 1000 m
// (primary + secondary groups). Raw health alone picked cargo haulers (825 health, one Lumen laser) as the "strongest" ship.
const healthOf=id=>{
  const fit=describeLoadout(id),health=fit.hull.hull+fit.hull.armor+fit.shield;
  const guns=[...(fit.weaponGroups.primary??[]),...(fit.weaponGroups.secondary??[])].filter(w=>w&&w.damage>0&&w.cooldown>0);
  const dps=guns.reduce((sum,w)=>sum+weaponRow(w.id,w).dpsHull.at1000,0);
  return health*Math.max(1,dps);
};
export function shipsForRank(rank){
  const available=availableShips(rank).sort((a,b)=>healthOf(a)-healthOf(b));
  return {typical:typicalShip[rank],weakest:available[0],strongest:available.at(-1)};
}
export function shipsForChapter(chapter){
  const available=[];for(let c=1;c<=Math.min(5,chapter);c++)available.push(...chapterShips[c]);
  available.sort((a,b)=>healthOf(a)-healthOf(b));
  return {typical:chapterShips[chapter][0],weakest:available[0],strongest:available.at(-1)};
}

/** Generated contract pool: first definition found for each variant / war / enemy (strike carries the enemy). Combat contracts only. */
export function contractPool(){
  const pool=new Map();
  for(const year of [2258,2259,2260,2261,2262])for(let epoch=0;epoch<8;epoch++)
    for(const definition of generateMissionContracts('balance-pass',year,epoch)){
      const c=definition.contract;
      if(!Object.values(definition.nodes).some(node=>combatLeaves(node).length))continue;
      const key=c.variant+'|war'+(c.war??0)+(c.variant==='strike'?'|'+c.enemy:'');
      if(!pool.has(key))pool.set(key,{key,variant:c.variant,war:c.war??0,enemy:c.enemy??null,definition});
    }
  return [...pool.values()].sort((a,b)=>a.key<b.key?-1:1);
}
const yearChapter={2258:1,2259:2,2260:3,2261:4,2262:5};
/** Story missions with a flown fight: [{id, chapter, kind, definition}]. */
export function storyMissions(){
  return missionDefinitions.filter(def=>Object.values(def.nodes).some(node=>combatLeaves(node).length)).map(def=>({
    id:def.id,kind:def.kind,chapter:def.chapter??yearChapter[def.requirements?.minYear??2258]??1,definition:def}));
}

/** Analytic weapon table: damage per second against each layer at three ranges (damage-at-range copied from flight-combat.mjs damageAtRange). */
function damageAtRange(weapon,range){
  if(weapon.primitive==='guided_projectile')return weapon.damage;
  const knee=weapon.falloffRange??weapon.range,atKnee=weapon.falloffDamage??weapon.endDamage;
  if(range<=knee||knee===weapon.range){
    const progress=Math.max(0,Math.min(1,(range-weapon.fullRange)/(knee-weapon.fullRange||1)));
    return weapon.damage*(1-(1-atKnee)*progress);
  }
  const progress=Math.min(1,(range-knee)/(weapon.range-knee));
  return weapon.damage*(atKnee+(weapon.endDamage-atKnee)*progress);
}
export function weaponRow(id,weapon){
  const type=damageTypes[weapon.damageType]??{shield:1,armor:1,hull:1},cycle=Math.max(weapon.cooldown??1,weapon.beamSeconds??0)||1;
  const at=range=>{const d=damageAtRange(weapon,Math.min(range,weapon.range));return {dmg:d,shield:d*type.shield/cycle,armor:d*type.armor/cycle,hull:d*type.hull/cycle};};
  const near=at(weapon.fullRange??0),mid=at(1000),far=at(weapon.range*.8);
  return {id,name:weapon.name,primitive:weapon.primitive,damageType:weapon.damageType,damage:weapon.damage,cooldown:weapon.cooldown,range:weapon.range,fullRange:weapon.fullRange,
    energyCost:weapon.energyCost??null,ammo:weapon.ammo??null,
    dpsShield:{full:near.shield,at1000:mid.shield,at80pct:far.shield},dpsHull:{full:near.hull,at1000:mid.hull,at80pct:far.hull},dpsArmor:{full:near.armor,at1000:mid.armor,at80pct:far.armor},
    energyPerSecond:weapon.energyCost?weapon.energyCost/cycle:null,shotsPerSecond:1/cycle};
}
/** Every weapon a player can fit: the heritage catalogue plus the graded (Rare r1-r3, Unique u) profiles. */
export function allPlayerWeapons(){
  const ids=[...new Set([...weaponCatalog.map(w=>w.id),...Object.keys(weapons).filter(id=>/_(r[123]|u)Weapon$/.test(id))])];
  return ids.map(id=>weaponRow(id,weapons[id])).filter(row=>row.damage>0);
}
export function enemyShipRow(hullId){
  const fit=fleetFits[hullId],weapon=fleetWeapons[fit.weapon]??{damage:0,cooldown:1},guns=Math.max(1,fit.battery.length);
  return {id:hullId,name:fit.name,hull:fit.hull,armor:fit.armor,shield:fit.shield,health:fit.hull+fit.armor+fit.shield,weapon:fit.weapon,damage:weapon.damage,cooldown:weapon.cooldown,guns,
    rawDps:guns*weapon.damage/Math.max(.2,weapon.cooldown||1)};
}

/**
 * A stock player ship (a ship sale's default loadout) that carries `base` as a primary or secondary weapon, for calibration duels when a logged fit
 * id does not resolve. Non-special hulls come first. Returns the loadout id or null.
 */
export function stockShipCarrying(base,classifier){
  const ordered=[...playerShips.filter(ship=>!ship.special),...playerShips.filter(ship=>ship.special)];
  for(const ship of ordered){
    let fit;try{fit=describeLoadout(ship.loadout);}catch{continue;}
    const groups=[...(fit.weaponGroups?.primary??[]),...(fit.weaponGroups?.secondary??[])];
    if(groups.some(weapon=>classifier(weapon.id)===base))return ship.loadout;
  }
  return null;
}
