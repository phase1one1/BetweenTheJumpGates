import {armoryGrades} from './armory-variants.mjs';
import {systemGrades} from './system-variants.mjs';
import {catalogItems} from './systems-stock.mjs';
import {affixedOutfit,affixesForInstance,gradeIdOf} from './affixed-outfits.mjs';
import {getFittingOutfit} from './flight-content.mjs';
import {eliteDesignOfItem} from './elite-uniques.mjs';
import {authorizedLocation} from './location-access.mjs';

export function hardwareGrades(){return [...armoryGrades,...systemGrades];}
/** The pre-built grade (laserHead_r2, laserHead_u or the regular item) behind an instance's outfit id, boosted ids included. */
export function gradeOfOutfit(outfitId){
  const id=gradeIdOf(outfitId);
  return hardwareGrades().find(grade=>grade.id===id);
}
/**
 * A stored hardware item. A Rare or Unique grade gets its boosts here: options.affixes uses a stored list, options.mode 'legacy' keeps a Rare
 * to its main boost (and a Unique to its published value), anything else rolls them from the item id once (item boosts, spec 27.2).
 */
export function hardwareInstance(grade,id,options){
  let design=grade;
  if(grade.qualityIndex>0 && !grade.permit && grade.quality){
    const affixes=affixesForInstance(grade,id,options);
    design=affixes && affixedOutfit(grade.baseOutfitId,{rarity:grade.qualityIndex===4?'Unique':'Rare',qualityIndex:grade.qualityIndex},affixes) || grade;
  }
  const record={id,template:'hardware',name:design.name,outfitId:design.id,baseOutfitId:design.baseOutfitId ?? design.id,
    baseName:design.baseName ?? design.name,category:design.weapon?'weapon':'outfit',
    rarity:design.permit?'Unique':design.rarity ?? 'Regular',baseStat:design.baseStat,stat:design.stat,
    rolledBonus:design.rolledBonus,signatureBonus:design.signatureBonus,statUnit:design.statUnit,
    statLabel:design.statLabel,permit:design.permit,affixes:design.affixes,affixVersion:design.affixVersion,tradeable:true};
  return Object.fromEntries(Object.entries(record).filter(([,value])=>value!==undefined));
}
export function retailInstance(definition,id){
  const grade=hardwareGrades().find(entry=>entry.id===definition.id) ?? definition;
  return grade && hardwareInstance(grade,id);
}
export function hardwareInstalled(account,id){
  const contains=mounts=>Object.values(mounts ?? {}).some(binding=>binding.itemId===id);
  return contains(account?.hardwareMounts) || account?.parkedShips?.some(ship=>contains(ship.hardwareMounts)) || false;
}
/** Where this exact item id is fitted: 'active' (this ship's mount or auxiliary slot), 'parked' (another ship in the fleet) or ''. Never decided by outfit id. */
export function fittedPlace(account,id){
  if(!id)return '';
  if(Object.values(account?.hardwareMounts ?? {}).some(binding=>binding.itemId===id) || account?.installedItemId===id)return 'active';
  return account?.parkedShips?.some(ship=>ship.installedItemId===id || Object.values(ship.hardwareMounts ?? {}).some(binding=>binding.itemId===id)) ? 'parked' : '';
}
export function canReceiveHardware(pilot,item){
  const elite=eliteDesignOfItem(item);
  if((item?.rarity==='Elite Unique' || item?.eliteId) && !elite)return false;
  if(!item?.permit && !elite)return true;
  if(elite?.kind==='hardware'){
    const profile=getFittingOutfit(elite.id);
    return Boolean(profile && (!profile.permit || (pilot.docked && profile.ports?.includes(pilot.portId) && authorizedLocation(pilot.account,profile.permit))));
  }
  const design=catalogItems.find(entry=>entry.id===item.outfitId);
  return pilot.docked && design?.ports?.includes(pilot.portId) && pilot.account.patrons?.compact===item.permit;
}
export function bindHardware(pilot,current,next,item){
  const changed=next.fit.find(m=>m.outfit===item.outfitId && current.fit.find(old=>old.mount===m.mount)?.outfit!==m.outfit);
  if(!changed)return false;
  const mounts=pilot.account.hardwareMounts ??= {};
  const previous=mounts[changed.mount];
  mounts[changed.mount]={itemId:item.id,mount:changed.mount,
    previousOutfitId:previous ? previous.previousOutfitId : current.fit.find(m=>m.mount===changed.mount)?.outfit,
    previousFitId:previous?.previousFitId ?? current.id};
  return true;
}
