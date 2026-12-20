import {ELITE_RARITY,eliteDesigns} from './elite-uniques.mjs';
import {eliteMagazine,eliteWeaponProfile} from './elite-weapon-profiles.mjs';
import {eliteSystemProfile} from './elite-system-profiles.mjs';

const hullLocks = {
  nialFusion:'nial',
  rangerNeutronHead:'white-star', rangerFusionHead:'white-star', rangerScreen:'white-star',
  vorlonLanceHead:'vorlon-fighter', vorlonSparkHead:'vorlon-fighter', vorlonSheath:'vorlon-fighter',
};
const permitFor = (baseId) => hullLocks[baseId] === 'vorlon-fighter' ? 'vorlon' :
  baseId.startsWith('mage_') ? 'haven' : undefined;
const permitPorts = {vorlon:['vorlon_homeworld-port'],haven:['outer_veil-port']};

function profileFor(design,equipment,stock,nominal) {
  const baseId = design.baseOutfitId;
  const originalWeapon = stock.weapon && equipment.weapons[stock.weapon];
  const weapon = originalWeapon && eliteWeaponProfile(design,equipment.weapons[nominal.weapon],{...originalWeapon,id:stock.weapon});
  const changes = !stock.weapon && eliteSystemProfile(design,nominal);
  if (!weapon && !changes) throw new Error('Elite profile is missing: ' + design.id);
  const {uniqueArt:_legacyArt, uniqueDescription:_legacyDescription, signature:_legacySignature, ...profile} = nominal;
  const property = profile.property;
  const magazine = eliteMagazine(design,nominal);
  const permit = profile.permit ?? permitFor(baseId);
  const category = weapon ? 'weapon' : profile.category ?? (profile.shield ? 'shield' : baseId==='humanBridge' ? 'adapter' : 'mage-utility');
  const outfit = {...profile,...changes,id:design.id,baseOutfitId:baseId,baseName:design.baseName,
    name:design.name,art:design.art,rarity:ELITE_RARITY,tier:ELITE_RARITY,signature:design.signature,
    category,eliteId:design.id,...(weapon && {weapon:design.id+'Weapon'}),
    ...(hullLocks[baseId] && {factoryHull:hullLocks[baseId]}),
    ...(permit && {permit,ports:profile.ports ?? permitPorts[permit]}),
    ...(magazine !== undefined && {magazine})};
  const value = (weapon || outfit)[property];
  if (property && Number.isFinite(value)) {
    outfit.stat = value;
    outfit[property] = outfit.stat;
  }
  delete outfit.quality;
  delete outfit.qualityIndex;
  delete outfit.rolledBonus;
  delete outfit.signatureBonus;
  return {outfit,weapon};
}

/** Prebuild only the fixed Elite profiles. Ordinary grades and their mutable affix cache stay independent. */
export function installEliteOutfits(equipment) {
  const installed = [];
  for (const design of eliteDesigns) {
    if (design.kind !== 'hardware') continue;
    const stock = equipment.outfits[design.baseOutfitId];
    if (!stock) throw new Error('Elite base outfit missing: ' + design.baseOutfitId);
    const nominal = equipment.outfits[design.baseOutfitId+'_u'] ?? stock;
    const built = profileFor(design,equipment,stock,nominal);
    if (!built) continue;
    if (built.weapon) equipment.weapons[built.outfit.weapon] = built.weapon;
    equipment.outfits[built.outfit.id] = built.outfit;
    installed.push(built.outfit);
  }
  return installed;
}
