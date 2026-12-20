import {ELITE_RARITY,eliteDesign} from '../../packages/sim/elite-uniques.mjs';
export {ELITE_RARITY};

// A base ID is also a valid catalogue lookup. Only use it after the item identifies itself as Elite.
export function eliteDesignFor(item,outfit){
  const explicitId=item?.eliteId??outfit?.eliteId;
  if(explicitId)return eliteDesign(explicitId);
  const outfitId=item?.outfitId??outfit?.id??item?.id;
  if(typeof outfitId==='string'&&outfitId.endsWith('_e'))return eliteDesign(outfitId);
  const rarity=item?.rarity??item?.tier??outfit?.rarity??outfit?.tier;
  if(rarity===ELITE_RARITY)return eliteDesign(item?.baseOutfitId??outfit?.baseOutfitId??item?.template??outfitId);
}
