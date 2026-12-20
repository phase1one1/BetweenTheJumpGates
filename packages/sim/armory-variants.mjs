import {qualityGrades} from './hardware-quality.mjs';
import {withSignature} from './signature-fx.mjs';

export const armoryGrades=[];
export function installArmoryVariants(equipment,prices){
  const variants=[];
  for(const listing of prices){
    const outfit={...equipment.outfits[listing.id],...listing};
    const original=equipment.weapons[outfit.weapon];
    outfit.category=original?'weapon':'shield';
    for(const grade of qualityGrades(outfit,original || outfit)){
      armoryGrades.push(grade);
      if(!grade.qualityIndex)continue;
      if(original){
        const weaponId=grade.id+'Weapon';
        const profile={...original,name:grade.name,[grade.property]:grade.stat,...(grade.qualityIndex===4?outfit.quality.uniqueWeapon:undefined)};
        equipment.weapons[weaponId]=grade.qualityIndex===4?withSignature(profile,outfit.id):profile;
        grade.weapon=weaponId;
      }
      equipment.outfits[grade.id]=grade;
      variants.push(grade);
    }
  }
  return variants;
}

