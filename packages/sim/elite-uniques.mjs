import catalogue from '../../content/loot/elite-uniques.json' with {type:'json'};

export const ELITE_RARITY = 'Elite Unique';
export const eliteDesigns = Object.freeze(catalogue.entries.map((row) =>
  Object.freeze({...row, signature:Object.freeze(row.signature)})));
const byId = new Map(eliteDesigns.map((row) => [row.id,row]));
const byBase = new Map(eliteDesigns.map((row) => [row.baseOutfitId,row]));

/** Immutable catalogue record by exact Elite outfit id or base id. */
export const eliteDesign = (id) => byId.get(id) ?? byBase.get(id);
/** Exact stored identity. A rarity label by itself does not establish a valid Elite item. */
export function eliteDesignOfItem(item) {
  if (item?.rarity !== ELITE_RARITY) return;
  const design = byId.get(item.eliteId);
  if (design?.kind === 'auxiliary' && item.template === design.baseOutfitId && item.effect === design.baseOutfitId && !item.namedId) return design;
  if (design?.kind === 'hardware' && item.template === 'hardware' &&
      item.outfitId === design.id && item.baseOutfitId === design.baseOutfitId) return design;
}
