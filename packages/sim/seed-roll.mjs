// Seeded rolls for generated content. The plain FNV hash leaves texts that differ only in their last character close together, so
// "job:x" and "job:y" gave nearly the same number. This one mixes the result, so every text gets an unrelated roll.
export function seedHash(text){
  let h=2166136261;
  for(const char of String(text))h=Math.imul(h^char.charCodeAt(0),16777619);
  h=Math.imul(h^h>>>16,0x21f0aaad);h=Math.imul(h^h>>>15,0x735a2d97);
  return (h^h>>>15)>>>0;
}
/** 0 to 1 (1 excluded). */
export const seedRoll=text=>seedHash(text)/4294967296;
export const seedPick=(list,text)=>list[Math.floor(seedRoll(text)*list.length)];
/** The list in a seeded order. */
export function seedShuffle(list,text){
  const out=[...list];
  for(let i=out.length-1;i>0;i--){const at=Math.floor(seedRoll(text+':'+i)*(i+1));[out[i],out[at]]=[out[at],out[i]];}
  return out;
}
/** Keys of {key:weight} in a seeded order: a heavier key tends to come first. Taking the first usable one is a weighted draw. */
export function seedOrder(weights,text){
  return Object.entries(weights).filter(([,weight])=>weight>0)
    .map(([key,weight])=>[key,-Math.log(1-seedRoll(text+':'+key))/weight]).sort((a,b)=>a[1]-b[1]).map(([key])=>key);
}
