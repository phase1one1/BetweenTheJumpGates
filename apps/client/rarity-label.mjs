// Display text for an item rarity. The stored value stays 'Regular' (saves, items and catalogs use it); the player sees "Common".
export function rarityLabel(rarity){
  if(typeof rarity!=='string')return rarity;
  return rarity==='Regular'?'Common':rarity==='regular'?'common':rarity;
}

/** True when a search query matches an item's rarity, by its stored word or its display word ("regular" or "common"). */
export function rarityMatches(rarity,query){
  const stored=String(rarity??'').toLowerCase();
  return stored.includes(query)||String(rarityLabel(rarity)??'').toLowerCase().includes(query);
}
