// Registry of boosted hardware (item boosts, spec 27.2). A Rare or Unique instance names its outfit by a canonical id that encodes its boosts
// (laserHead_r2_fr65); this module turns such an id, or a base outfit plus a stored boost list, into the outfit record and weapon profile
// the fit evaluator reads, and registers them in the flight equipment tables. The pre-built grades (laserHead_r2, laserHead_u) stay valid:
// they are the one-boost Rare and the main-only legacy Unique.
import {armoryGrades} from './armory-variants.mjs';
import {systemGrades} from './system-variants.mjs';
import {affixedId,affixesFromId,applyAffixes,gradeIdOf,legacyAffixes,normalizeAffixes,parseAffixedId,rollForItem} from './item-affixes.mjs';

let equipment,checkWeapon;
const derived=new Map();
const registrationLimit=20000;

/** Called once by flight-content after the pre-built grades are installed. `check` validates a weapon profile and throws on a bad one. */
export function installAffixedOutfits(tables,validateWeapon){equipment=tables;checkWeapon=validateWeapon;}

const bases=new Map();
function baseOf(baseId){
  if(!bases.size)for(const grade of [...armoryGrades,...systemGrades])if(!grade.qualityIndex&&grade.quality)bases.set(grade.id,grade);
  return bases.get(baseId);
}
function register(built){
  if(!equipment)throw new Error('Affixed outfits are not installed; import flight-content first.');
  if(derived.has(built.id))return derived.get(built.id);
  if(Object.hasOwn(equipment.outfits,built.id))return equipment.outfits[built.id];
  if(derived.size>=registrationLimit)return;
  if(built.weapon){
    try{checkWeapon?.(built.weapon,built.outfit.weapon);}catch{return;}
    equipment.weapons[built.outfit.weapon]=built.weapon;
  }
  equipment.outfits[built.id]=built.outfit;
  derived.set(built.id,built.outfit);
  return built.outfit;
}
function build(base,grade,affixes){
  const weapon=base.weapon?equipment.weapons[base.weapon]:undefined;
  return applyAffixes(base,weapon,grade,affixes);
}

/** The graded outfit for a stored boost list (normalised against the current contract), registered. */
export function affixedOutfit(baseOutfitId,grade,affixes){
  const base=baseOf(baseOutfitId);
  if(!base)return;
  const {affixes:safe}=normalizeAffixes(base,grade,affixes);
  const built=build(base,grade,safe);
  const registered=register({id:built.id,outfit:{...built.outfit},weapon:built.weapon});
  // A one-boost Rare registers as the pre-built grade, which carries no boost list of its own.
  return registered&&{...registered,affixes:built.outfit.affixes,affixVersion:built.outfit.affixVersion,boosts:built.outfit.boosts};
}
/**
 * The boosts a new or loaded instance of this pre-built grade gets. `affixes`: a stored list; `mode`: 'roll' (default, seeded by the
 * item id) or 'legacy' (a Rare keeps only its main boost, a Unique its published value).
 */
export function affixesForInstance(grade,itemId,{affixes,mode='roll'}={}){
  const base=baseOf(grade.baseOutfitId??grade.id);
  if(!base||!(grade.qualityIndex>0))return;
  const spec={rarity:grade.qualityIndex===4?'Unique':'Rare',qualityIndex:grade.qualityIndex};
  if(!affixes&&mode==='legacy')return legacyAffixes(base,spec);
  return normalizeAffixes(base,spec,affixes??rollForItem(base,{...spec,itemId})).affixes;
}
/** Resolve an outfit id that is not a pre-built grade: parse, validate, build, register. Undefined when it is not a legal boosted id. */
export function resolveAffixedOutfit(id){
  if(!equipment)return;
  if(derived.has(id))return derived.get(id);
  const parsed=parseAffixedId(id);
  if(!parsed)return;
  const base=baseOf(parsed.baseId);
  if(!base)return;
  const affixes=affixesFromId(base,parsed);
  if(!affixes)return;
  const built=build(base,{rarity:parsed.rarity,qualityIndex:parsed.qualityIndex},affixes);
  if(built.id!==id)return;
  return register(built);
}
/** Weapon profile by id, for ids of boosted weapons (laserHead_r2_fr65Weapon) that no fit has loaded yet. */
export function resolveAffixedWeapon(weaponId){
  if(typeof weaponId!=='string'||!weaponId.endsWith('Weapon'))return;
  return resolveAffixedOutfit(weaponId.slice(0,-6))&&equipment.weapons[weaponId];
}
export {affixedId,gradeIdOf};
