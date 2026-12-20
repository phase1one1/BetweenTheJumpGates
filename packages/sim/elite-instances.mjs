import {ELITE_RARITY,eliteDesign,eliteDesignOfItem} from './elite-uniques.mjs';
import {getFittingOutfit} from './flight-content.mjs';
import {parseAffixedId} from './item-affixes.mjs';
import {gearTemplates} from './loot-items.mjs';

const auxiliaryBoostPoints = {focus:14,regulator:14,screen:17,capacitor:15,'drive-speed':15,'plunder-chance':7};
const auxiliaryByBase = new Map(gearTemplates.map((row) => [row.template,row]));
const fields = ({id,baseName,name}) => ({eliteId:id,baseName,name,rarity:ELITE_RARITY});

/** Build the selected canonical instance. Source eligibility belongs to the reward caller. */
export function eliteInstanceForBase(baseId,itemId) {
  const design = eliteDesign(baseId);
  if (design?.baseOutfitId !== baseId || typeof itemId !== 'string' || !itemId) return;
  if (design.kind === 'auxiliary') {
    const base = auxiliaryByBase.get(baseId);
    if (!base || !Object.hasOwn(auxiliaryBoostPoints,baseId)) return;
    return {id:itemId,...fields(design),template:baseId,category:base.category,effect:base.effect,baseStat:base.baseStat,
      stat:base.baseStat+base.quality.uniqueBonus+auxiliaryBoostPoints[baseId],tradeable:true};
  }
  const outfit = getFittingOutfit(design.id);
  if (!outfit) return;
  const {stat,statLabel,statUnit,baseStat,permit} = outfit;
  return {id:itemId,...fields(design),template:'hardware',outfitId:design.id,baseOutfitId:baseId,
    category:outfit.weapon?'weapon':'outfit',tradeable:true,
    ...(Number.isFinite(stat) && {stat}),...(Number.isFinite(baseStat) && {baseStat}),
    ...(statLabel && {statLabel}),...(statUnit && {statUnit}),...(permit && {permit})};
}

/** Replace a valid ordinary Unique with its Elite design while retaining its inventory identity. */
export function eliteInstance(item) {
  if (item?.rarity !== 'Unique') return;
  let baseId;
  if (item.template === 'hardware') {
    const parsed = parseAffixedId(item.outfitId);
    const outfit = getFittingOutfit(item.outfitId);
    if (!outfit || (parsed?.rarity !== 'Unique' && outfit.tier !== 'Unique')) return;
    baseId = parsed?.baseId ?? outfit.baseOutfitId ?? outfit.id;
  } else {
    const base = auxiliaryByBase.get(item.template);
    if (!base || !base.namedId || base.namedId !== item.namedId) return;
    baseId = base.template;
  }
  const instance = eliteInstanceForBase(baseId,item.id);
  if (!instance) return;
  const {affixes:_affixes,affixVersion:_affixVersion,signatureBonus:_signatureBonus,rolledBonus:_rolledBonus,
    namedId:_namedId,stat:_stat,statLabel:_statLabel,statUnit:_statUnit,baseStat:_baseStat,
    permit:_permit,outfitId:_outfitId,effect:_effect,...provenance} = item;
  return {...provenance,...instance,tradeable:item.tradeable ?? instance.tradeable};
}

/** Canonical save refresh; a validated cooldown and acquisition metadata survive reconstruction. */
export function refreshEliteInstance(item) {
  const design = eliteDesignOfItem(item);
  if (!design) return;
  const instance = eliteInstanceForBase(design.baseOutfitId,item.id);
  return instance && {...item,...instance,tradeable:item.tradeable ?? instance.tradeable};
}
