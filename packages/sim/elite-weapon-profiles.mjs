import {rateAccelerator} from './accelerator-rating.mjs';
import {rateProjectile} from './projectile-falloff.mjs';

// Fixed pre-training ratings. Account for the ordinary Unique's secondary rolls here.
// Keep existing magazines and fitted mass. Accelerators derive cost from damage as usual.
const weaponRatings = {
  lumenTurret: {armorPower:100, fullRange:2000, range:5500, endDamage:.65, energyCost:13},
  gridTurret: {damage:48, speed:2000, range:5000, energyCost:24, cooldown:.4},
  laserHead: {damage:20, cooldown:.18, energyCost:4.8, range:5250, fullRange:465, falloffRange:1150, endDamage:.28},
  pulseHead: {damage:40, cooldown:.31, energyCost:8.5, speed:1850, range:3750},
  surveyLance: {damage:45, cooldown:.68, energyCost:17, range:5880, fullRange:1064, falloffRange:1800, endDamage:.35},
  houseEmitter: {damage:13, cooldown:.125, energyCost:3.6, speed:1650},
  heavyParticle: {damage:88, speed:600, range:1950},
  precisionEmitter: {damage:14, cooldown:.61, energyCost:34, range:6480, fullRange:2430, endDamage:.42},
  closeEscort: {damage:28.8, speed:700, range:975},
  rangerNeutronHead: {damage:212, range:6650, fullRange:2744, heldEnergyPerSecond:36, heldRecoverySeconds:1},
  vorlonLanceHead: {damage:138, heldEnergyPerSecond:25, energyCost:46, heldRecoverySeconds:1},
  coilgun: {damage:58, speed:7800, chargeSeconds:.4, cooldown:.46, rockDamage:2.9},
  railgun: {damage:125, speed:13860, chargeSeconds:1.45, cooldown:.58, rockDamage:2.15},
  missileRack: {damage:138, speed:840, turnRate:2.1, lockSeconds:.30, cooldown:1},
  lightLauncher: {damage:73, speed:1000, range:3976.7, fullRange:741, turnRate:2.1, lockSeconds:.21, cooldown:.64},
  mediumLauncher: {damage:147, speed:950, turnRate:1.8, lockSeconds:.36, cooldown:1.1},
  heavyLauncher: {range:14896, fullRange:2436, speed:950, turnRate:.84, cooldown:5.6,
    splashFactor:.8, emp:Object.freeze({radius:1300,fullRadius:0,damageFactor:2})},
  nialFusion: {damage:63, range:6720, cooldown:.64, energyCost:43},
  rangerFusionHead: {damage:14.4, range:1550},
  vorlonSparkHead: {damage:8, speed:1680, energyCost:3.3},
  defenseLaser: {range:826, fullRange:365, acquireSeconds:.55, interceptCooldown:.5, energyCost:8},
  defenseMinigun: {range:575, acquireSeconds:.09, interceptCooldown:.053, energyCost:.23},
};

const firingColors = {
  lumenTurret:'#bd92ff', gridTurret:'#ffb967',
  laserHead:'#bb9aff', pulseHead:'#ffc169', surveyLance:'#b1ffd0', houseEmitter:'#ffd38f',
  heavyParticle:'#ff983f', precisionEmitter:'#8ff7f4', closeEscort:'#ff733f', rangerNeutronHead:'#8cbfff',
  vorlonLanceHead:'#ffd89a', coilgun:'#97d7d8', railgun:'#ffad65', missileRack:'#9fbcff',
  lightLauncher:'#e7e8a4', mediumLauncher:'#9fdeff', heavyLauncher:'#ffcc92', nialFusion:'#97f6df',
  rangerFusionHead:'#d9a6ff', vorlonSparkHead:'#99fe81', defenseLaser:'#ffd286', defenseMinigun:'#ffb070',
};

export function eliteWeaponProfile(design, nominal, stock) {
  const ratings = weaponRatings[design.baseOutfitId];
  if (!ratings || !nominal || !stock) return;
  const {signatureTrait:_oldTrait, signatureFx:_oldFx, ...profile} = nominal;
  const color = firingColors[design.baseOutfitId];
  Object.assign(profile,ratings,{name:design.name,color,eliteId:design.id,baseWeaponId:stock.id,
    signatureFx:{color},...(stock.flashSeconds !== undefined && {flashSeconds:stock.flashSeconds})});
  if (profile.primitive === 'charged_projectile') return rateAccelerator(profile);
  if (design.baseOutfitId==='lumenTurret') {
    delete profile.falloffRange;
    delete profile.falloffDamage;
  }
  if (design.baseOutfitId==='gridTurret') return {...rateProjectile(profile),endDamage:.75};
  return rateProjectile(profile);
}

export function eliteMagazine(design, nominal) {
  return design.baseOutfitId === 'missileRack' ? Math.max(1,Math.floor(nominal.magazine*.75)) : nominal.magazine;
}
