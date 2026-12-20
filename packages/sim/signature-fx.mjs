// Weapon Unique signature profile fields: the trait id the sim reads and the fire look (client only) the presentation reads.
// Data: content/loot/signature-fx.json. A Unique fires its own weapon profile id, so these fields travel with it and no network message changes.
import table from '../../content/loot/signature-fx.json' with {type:'json'};

export const signatureFxTable=table;
/** The trait id of a base outfit's Unique, or undefined. */
export const traitOfBase=baseOutfitId=>Object.hasOwn(table,baseOutfitId)&&baseOutfitId!=='version'&&baseOutfitId!=='note'?table[baseOutfitId].trait:undefined;
/** Add the signature fields to a Unique's weapon profile (a copy). Returns the profile unchanged when the base has no weapon signature. */
export function withSignature(profile,baseOutfitId){
  const trait=traitOfBase(baseOutfitId);
  if(!trait||!profile)return profile;
  const fx=table[baseOutfitId].fx;
  return {...profile,signatureTrait:trait,signatureFx:fx,color:fx.color??profile.color,...(fx.linger&&profile.primitive==='beam'?{flashSeconds:fx.linger}:{})};
}
