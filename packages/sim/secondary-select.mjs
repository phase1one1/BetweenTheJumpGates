// Owner 2026-12-03: coilguns follow the same rule as railguns, every fitted coilgun of any grade is one type and fires on one release.
// Secondary weapons fire together only when they are the same weapon type (owner decision 2026-11-27).
// With mixed types fitted, one type is active at a time. The pilot's choice is kept per ship fit for the session
// (pilot.secondaryChoice[fit.id] = weapon id); the default is the first fitted manual type. Point defense
// fires automatically.
import {mountControl} from './mount-controls.mjs';
import catalog from './outfit-catalog.json' with {type:'json'};
import equipment from './flight-equipment.json' with {type:'json'};
import {parseAffixedId} from './item-affixes.mjs';
import {eliteDesign} from './elite-uniques.mjs';

// A weapon's type is its BASE weapon (owner 2026-11-28): a Rare or Unique grade (`railgun_r1Weapon`, `railgun_uWeapon`) is the same
// type as the regular one (`tungstenRail`), so a regular and a Rare railgun fit together fire together, two rounds per trigger.
// Boosted ids (`heavyLauncher_r2_fr65Weapon`, `heavyLauncher_u_m870_fr90Weapon`) parse through parseAffixedId, so every roll of the same
// base launcher is one type and the pilot never cycles between two Anvil racks (owner 2026-11-29).
export function secondaryType(weapon){
  const id=weapon?.id ?? '';
  if(weapon?.baseWeaponId)return weapon.baseWeaponId;
  const outfitId=id.endsWith('Weapon') ? id.slice(0,-'Weapon'.length) : '';
  const design=eliteDesign(outfitId);
  const parsed=design?.id===outfitId ? {baseId:design.baseOutfitId} : parseAffixedId(outfitId);
  // Hull-fitted outfits (the Coil accelerator, the Sparrow rack) live in flight-equipment.json, not the outfit catalog: without them a Rare or
  // Unique coilgun was its own type and had to be cycled to separately (owner 2026-12-03).
  return (parsed&&(catalog[parsed.baseId]?.weapon??equipment.outfits[parsed.baseId]?.weapon))||id;
}
export const secondaryManual=fit=>(fit?.weaponGroups?.secondary??[]).filter(weapon=>!weapon.pointDefense);
export function secondaryTypes(fit){
  return [...new Set(secondaryManual(fit).map(secondaryType))];
}
export function activeSecondaryId(pilot,fit){
  const types=secondaryTypes(fit);
  if(!types.length)return null;
  // A choice may name a graded weapon (`railgun_uWeapon`, from before choices were kept by base type): it selects its base type.
  const chosen=pilot?.secondaryChoice?.[fit.id],type=chosen&&secondaryType({id:chosen});
  return types.includes(type)?type:types[0];
}
export function activeSecondaryWeapons(pilot,fit){
  const id=activeSecondaryId(pilot,fit);
  return secondaryManual(fit).filter(weapon=>secondaryType(weapon)===id);
}
// Moves to the next fitted type. Returns false (and changes nothing) with fewer than two types.
export function cycleSecondary(pilot,fit){
  const types=secondaryTypes(fit);
  if(types.length<2)return false;
  const next=types[(types.indexOf(activeSecondaryId(pilot,fit))+1)%types.length];
  (pilot.secondaryChoice??={})[fit.id]=next;
  // A half-wound coil or a half-built lock belongs to the type that was put away.
  for(const weapon of secondaryManual(fit)){
    const control=mountControl(pilot,fit,weapon);
    control.chargeProgress=0;control.chargeTripped=false;control.lockProgress=0;control.lockTarget=null;
  }
  return true;
}
