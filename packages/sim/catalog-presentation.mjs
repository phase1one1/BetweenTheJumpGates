import {weapons, damageTypes, ammunition,factoryOutfits} from './flight-content.mjs';
import {acceleratorDamagePerCapacitor,acceleratorHoldFraction} from './accelerator-rating.mjs';
import {allItems} from './systems-stock.mjs';
import {armoryGrades} from './armory-variants.mjs';
import {systemGrades} from './system-variants.mjs';
import {BOARDING_MAX_PERCENT} from './boarding.mjs';
import {mageTools} from './mage-tools.mjs';
import {holdConversionGain} from './hold-conversion.mjs';
import {overdriveText,stockOverdrive} from './overdrive-profile.mjs';

const items = new Map([...factoryOutfits,...allItems, ...armoryGrades, ...systemGrades].map(item => [item.id, item]));
export function inventoryDisplayName(item) {
  if(item.category==='auxiliary' && item.name)return item.name;
  const hardware = items.get(item.outfitId);
  if (hardware) return hardware.name;
  const template = items.get(item.template);
  if (template?.category === 'auxiliary') {
    return item.namedId === template.namedId ? template.quality.uniqueName : template.name;
  }
  return item.name;
}
const catalogNumbers = new Intl.NumberFormat('en-US', {maximumFractionDigits: 3});
const mechanisms = {
  beam: 'Direct beam', projectile: 'Unguided projectile', guided_projectile: 'Guided missile',
  charged_projectile: 'Charged projectile', burst_projectile: 'Projectile burst',
};
const statWriter = numbers => (rows, label, number, unit = '') => {
  if (Number.isFinite(number)) rows.push({label, value: numbers.format(number) + unit});
};

// Point-defense differences (owner 2026-11-29), in plain words. Shared with the outfit card, which shows the same wording.
export function pointDefenseLines(w, numbers = catalogNumbers) {
  const lines = [];
  if (Number.isFinite(w.acquireSeconds)) {
    lines.push({label: 'Acquisition', value: numbers.format(w.acquireSeconds) + ' s · ' + (w.acquireSeconds >= 0.4 ? 'slow on salvos' : 'fast')});
  }
  if (Number.isFinite(w.interceptChance)) {
    lines.push({label: 'Hit chance', value: numbers.format(Math.round(w.interceptChance * 100)) + '% per ' + (w.ammo ? 'round' : 'shot')});
  }
  if (w.missileReserveRounds > 0) lines.push({label: 'Missile reserve', value: 'Keeps ' + numbers.format(w.missileReserveRounds) + ' rounds for missiles'});
  return lines;
}

export function empBlastSummary(w,numbers=catalogNumbers){
  const blast=ammunition[w.ammo]?.blast;
  if(!w.emp || !blast)return;
  const n=value=>numbers.format(value);
  return 'Splash '+n(w.damage*w.splashFactor)+' to 0 over '+n(blast.radius)+' m. EMP drains '+n(w.damage*w.emp.damageFactor)+' to 0 shields over '+n(w.emp.radius)+' m. Both affect you and allies.';
}

// Seconds between two pulls of the trigger that both hit: recovery, plus the full charge or lock each shot waits for. Point defense: its fire on ships.
export const weaponCycleSeconds = w => (w.pointDefense ? w.shipCooldown ?? w.cooldown : w.cooldown) + (w.chargeSeconds || 0) + (w.lockSeconds || 0);
// The damage one trigger pull does (one interval of a burst is part of the pull). Point defense: its damage to ships.
export const weaponShotDamage = w => w.pointDefense ? w.shipDamage ?? w.damage : w.damage * (w.burstShots > 1 ? w.burstShots : 1);
/** The one damage-per-second rule. Every screen that shows the figure calls it. A held beam burns without a pause. */
export function weaponDamagePerSecond(w) {
  if (!w) return undefined;
  return w.heldBeam && w.beamSeconds > 0 ? w.damage / w.beamSeconds : weaponShotDamage(w) / weaponCycleSeconds(w);
}

export function describeWeapon(weaponOrId,numbers=catalogNumbers) {
  const row=statWriter(numbers);
  const w = typeof weaponOrId === 'string' ? weapons[weaponOrId] : weaponOrId;
  if (!w || !Object.hasOwn(mechanisms, w.primitive)) return undefined;
  const stats = [{label: 'Firing mode', value: w.pointDefense ? 'Automatic missile tracking; selected-ship fire on the primary trigger' : mechanisms[w.primitive]}];
  if(w.trackingTurret)stats[0].value='Hold primary fire to track the selected ship only. Cannot intercept missiles.';
  row(stats, 'Damage per second', Math.round(weaponDamagePerSecond(w))); // a whole number, as on the outfit card
  if (w.pointDefense) {
    stats.push({label: 'Intercept response', value: 'Tracks one inbound at a time. Switching across the ship takes longer. Fires automatically within interception range.'});
    stats.push({label: 'Ship fire', value: 'Select a ship and hold the primary trigger: the turret tracks and fires at that ship only. It never fires on a ship by itself. Missiles take priority and are still engaged automatically.'});
    row(stats, 'Damage to ships', w.shipDamage ?? w.damage, ' HP');
    row(stats, 'Ship fire range', w.shipRange ?? w.range, ' m');
    row(stats, 'Ship fire rate', 1/(w.shipCooldown ?? w.cooldown), ' shots/s');
    for (const line of pointDefenseLines(w, numbers)) stats.push(line);
    row(stats, 'Energy per shot', w.energyCost);
    if (w.ammo) stats.push({label: 'Ammunition', value: '1 round per shot'});
    if (w.primitive === 'burst_projectile') stats.push({label:'Burst size', value:'1 ammunition burst per intercept'});
    row(stats, 'Intercept strength', w.damage);
    row(stats, 'Interception range', w.range, ' m');
  } else {
    row(stats, 'Base damage', w.damage, ' HP');
    stats.push({label: 'Damage type', value: w.damageType});
    const layers = damageTypes[w.damageType];
    if (layers) stats.push({label: 'Shield / armor / hull damage', value: [layers.shield, layers.armor, layers.hull].map(n => numbers.format(n * 100) + '%').join(' / ')});
    if(w.primitive==='charged_projectile')stats.push({label:'Damage over distance',value:'Full impact damage until impact or system exit'});
    else if(w.primitive==='guided_projectile')stats.push({label:'Damage over distance',value:'Full damage to max range'});
    else row(stats, 'Full damage through', w.fullRange, ' m');
    if(w.falloffRange && w.primitive!=='guided_projectile')stats.push({label:'Damage at '+numbers.format(w.falloffRange)+' m',value:numbers.format(w.damage*w.falloffDamage)+' HP'});
    row(stats, 'Maximum range', w.range, ' m');
    const blast=w.ammo&&ammunition[w.ammo]?.blast;
    if(w.emp)stats.push({label:'Blast and EMP',value:empBlastSummary(w,numbers)});
    else if(blast)stats.push({label:'Area blast',value:(blast.fullRadius>0?'Full damage within '+numbers.format(blast.fullRadius)+' m of the blast, fading':'Full damage at the burst point, fading evenly')+' to none at '+numbers.format(blast.radius)+' m. Hits every ship in range, allies and the shooter included'});
    if(w.primitive==='guided_projectile')stats.push({label:'Flight',value:'Speeds up but turns worse the farther it flies'});
    else row(stats, 'Damage at maximum range', w.damage * w.endDamage, ' HP');
    row(stats, 'Hit radius', w.radius, ' m');
    row(stats, 'Muzzle speed', w.speed, ' m/s');
    if (w.primitive === 'beam') stats.push({label:'Beam travel', value:w.beamSeconds>0 ? 'Instant, then held on target' : 'Instant'});
    if (w.beamSeconds>0 && w.heldBeam) {
      row(stats, 'Capacitor per second while held', w.heldEnergyPerSecond);
      stats.push({label:'Beam behaviour',value:'Burns while the primary trigger is held, until you release it or the capacitor runs dry. Follows the aim of the ship and cuts through every hull on its line.'});
    } else if (w.beamSeconds>0) {
      row(stats, 'Beam duration', w.beamSeconds, ' s');
      stats.push({label:'Beam behaviour', value:'Follows the aim of the ship and cuts through every hull on its line. Base damage is the whole beam, shared out over its duration.'});
    }
    if (w.burstShots>1 && w.primitive==='beam') {
      row(stats, 'Shots per burst', w.burstShots);
      row(stats, 'Damage per burst', w.damage*w.burstShots, ' HP');
      row(stats, 'Burst length', w.burstSeconds*(w.burstShots-1), ' s');
    }
    row(stats, 'Charge time', w.chargeSeconds, ' s');
    if(w.chargeSeconds){
      stats.push({label:'Trigger',value:'Hold to charge, release when ready. Early release vents the charge.'});
      row(stats,'Rated conversion',acceleratorDamagePerCapacitor*w.damage/(w.ratedDamage??w.damage),' base HP per capacitor');
      row(stats,'Winding draw',w.energyCost/w.chargeSeconds,'/s');
      row(stats,'Ready hold draw',w.holdEnergyPerSecond,'/s');
      stats.push({label:'While held ready',value:'Draws '+Math.round(100*acceleratorHoldFraction)+'% of winding cost each second. Recharge pauses. Primary fire uses remaining power.'});
      stats.push({label:'Impact over distance',value:'Full impact throughout flight. Aim ahead of moving targets.'});
      stats.push({label:'Modifiers',value:'Focus boosts impact. A regulator reduces winding and hold draw. Shield and armor resistances apply on arrival.'});
    }
    row(stats, 'Target lock', w.lockSeconds, ' s');
    row(stats, 'Arming distance', w.armingRange, ' m');
    row(stats, 'Tracking turn rate', w.turnRate, ' rad/s');
  }
  if (!w.heldBeam) {
    row(stats, w.beamSeconds>0 ? 'Base cycle (beam and recovery)' : 'Base cooldown', w.cooldown, ' s');
    const cycle = w.cooldown + (w.chargeSeconds || 0) + (w.lockSeconds || 0); // point defense: its intercept rate, not its fire on ships
    const unit = w.primitive === 'burst_projectile' ? ' bursts/s' : w.burstShots>1 ? ' bursts/s' : ' shots/s';
    row(stats, 'Nominal fire rate', 1 / cycle, unit);
    row(stats, w.chargeSeconds?'Capacitor per full wind':w.burstShots>1?'Capacitor per burst':'Capacitor cost', w.energyCost);
  }
  if (w.ammo) stats.push({label: 'Ammunition', value: ammunition[w.ammo].name});
  if (w.ammo) row(stats,'Ammunition cost per shot',ammunition[w.ammo].price,' cr');
  return {name: w.name, description: w.description || mechanisms[w.primitive], category: 'weapon', stats};
}

export function describeCatalogItem(itemOrId,numbers=catalogNumbers) {
  const row=statWriter(numbers);
  const source = typeof itemOrId === 'string' ? items.get(itemOrId) : itemOrId;
  if (!source) return describeWeapon(itemOrId,numbers);
  if (source.primitive) return describeWeapon(source,numbers);
  const base = items.get(source.outfitId) || items.get(source.template) || items.get(source.baseOutfitId) || items.get(source.id);
  const item = {...base, ...source};
  const stats = item.weapon ? describeWeapon(item.weapon,numbers)?.stats || [] : [];
  row(stats, 'Magazine capacity', item.magazine, ' loads');
  row(stats, 'Shield capacity', item.shield, ' HP');
  row(stats, 'Peak shield recharge', item.recharge, ' HP/s');
  row(stats, 'Armor capacity added', item.armor, ' HP');
  row(stats, 'Boarding chance added', item.marineBonusPoints, ' pp');
  if(item.holdUnits){
    row(stats, 'Cargo hold given up', item.holdUnits, ' units');
    row(stats, 'Fitting capacity added', holdConversionGain(item.holdUnits), ' kg');
  }
  if(item.category==='marines'||item.effect==='plunder-chance')row(stats,'Maximum boarding chance after scans and equipment',BOARDING_MAX_PERCENT,'%');
  row(stats, 'Scanner reach', item.scanHops, ' hops');
  if(item.scanHops)stats.push({label:'Boarding hatch survey',value:'+6 points on first scan, +4 on second'});
  row(stats, 'Contacts per system', item.scanLimit);
  row(stats, 'Drive reach', item.jumpHops, ' hops');
  row(stats, 'Rated thrust multiplier', item.thrustMultiplier, '×');
  row(stats, 'Powered speed multiplier', item.speedMultiplier, '×');
  if(item.category==='drive')stats.push({label:'Overdrive',value:overdriveText(item.overdrive ?? stockOverdrive).replace(/^Overdrive /,'')});
  if(item.category==='thrusters'){
    row(stats,'Yaw and pitch rate added',item.turnBonusPercent,'%');
    row(stats,'Roll rate added',item.turnBonusPercent+item.rollBonusPercent,'%');
  }
  row(stats, 'Reactor output added', item.reactorBonusW / 1e6, ' MW');
  if (base?.category === 'auxiliary' || item.category === 'auxiliary') {
    const label = {focus:'Weapon damage increase', regulator:'Capacitor cost reduction', screen:'Shield recharge increase',
      capacitor:'Capacitor recharge increase', 'drive-speed':'Maximum speed increase', 'plunder-chance':'Boarding chance added'}[item.effect];
    row(stats, label || item.statLabel, item.stat ?? item.baseStat, item.effect === 'plunder-chance' ? ' pp' : '%');
  }
  if (item.socket) stats.push({label: 'Mount', value: item.socket + ' · size ' + item.size});
  if(item.category==='mage-utility'){
    const tool=mageTools[String(item.id).replace(/^mage_/,'')];
    if(tool){
      stats.push({label:'Effect',value:tool.effect});
      row(stats,'Charges per sortie',tool.charges);
      row(stats,'Cooldown',tool.cooldownMs/1000,' s');
      if(tool.durationMs&&tool.active!==false)row(stats,'Duration',tool.durationMs/1000,' s');
    }
  }
  if(item.category==='mage-utility')stats.push({label:'Operating requirement',value:'Mage service fit authorization or Test mode'});
  if(item.category==='adapter')stats.push({label:'Fitting',value:'Factory fitted to a compatible bridge'});
  if(item.permit)stats.push({label:'Required compact',value:item.permit});
  row(stats, 'Mass', item.massKg, ' kg');
  const unique = item.rarity === 'Unique' || item.tier === 'Unique' || item.unique;
  return {name:inventoryDisplayName(source) ?? item.name, category:base?.category || item.category,
    description:(unique && item.uniqueDescription) || base?.description || item.description || '',
    quote:(unique && item.uniqueQuote) || item.quote || base?.quote || items.get(item.baseOutfitId)?.quote, stats};
}
