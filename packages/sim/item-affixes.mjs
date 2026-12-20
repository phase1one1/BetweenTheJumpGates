// Item boosts (affixes) for Rare and Unique hardware. Pure: no sim state, no clock, no randomness except the bytes handed in.
// Spec 27.2; design docs/reviews/item-affix-design-20261127.md; data content/loot/affixes.json.
//
// An item carries a list of boosts: [{key:'damage',value:5,main:true},{key:'fireRate',value:6.5}].
//   Rare   main = one of the three published steps (qualityIndex 1-3); the 2nd and 3rd boost each roll in at the same chance
//          (contract rareExtraChancePercent) from the item type's pool, value inside the Rare range.
//   Unique main = the published Unique value times a narrow band (contract uniqueMainBandPercent); EVERY boost of the type's pool is
//          present, each value inside the Unique range. A signature capability is a later task: `signature` is only a hook here.
// The boosts are rolled once from a stream seeded by the item id and stored on the instance; they are never recomputed.
import {rateAccelerator} from './accelerator-rating.mjs';
import {hasProjectileFalloff,rateProjectile} from './projectile-falloff.mjs';
import {withSignature} from './signature-fx.mjs';
import contract from '../../content/loot/affixes.json' with {type:'json'};

export const affixContract=contract;
export const AFFIX_VERSION=1;
const attributes=contract.attributes;
const codeToKey=Object.fromEntries(Object.entries(attributes).map(([key,spec])=>[spec.code,key]));
const step=contract.valueStep;
const band=contract.uniqueMainBandPercent;

// ---- contract lookups -----------------------------------------------------------------------------------------------------------------

/** The boost pool (array of {key,weight,rare,unique}) of a base outfit id, or undefined when the contract does not cover it. */
export function poolOf(baseOutfitId){
  const name=contract.items[baseOutfitId];
  return name===undefined?undefined:contract.pools[name];
}
export const rareRange=entry=>entry.rare;
export const uniqueRange=entry=>entry.unique;
const snap=value=>Math.round(value/step)*step;
const clamp=(value,[min,max])=>Math.min(max,Math.max(min,value));

// ---- seeded stream ----------------------------------------------------------------------------------------------------------------------

function cyrb128(text){
  let h1=1779033703,h2=3144134277,h3=1013904242,h4=2773480762;
  for(let i=0;i<text.length;i++){
    const k=text.charCodeAt(i);
    h1=h2^Math.imul(h1^k,597399067);h2=h3^Math.imul(h2^k,2869860233);
    h3=h4^Math.imul(h3^k,951274213);h4=h1^Math.imul(h4^k,2716044179);
  }
  h1=Math.imul(h3^(h1>>>18),597399067);h2=Math.imul(h4^(h2>>>22),2869860233);
  h3=Math.imul(h1^(h3>>>17),951274213);h4=Math.imul(h2^(h4>>>19),2716044179);
  return [(h1^h2^h3^h4)>>>0,(h2^h1)>>>0,(h3^h1)>>>0,(h4^h1)>>>0];
}
/** 32 bytes derived from the item id alone: the same id always rolls the same boosts. */
export function affixBytes(itemId,salt='affix-v1'){
  const bytes=new Uint8Array(32);
  [...cyrb128(salt+'|'+itemId),...cyrb128(salt+'#2|'+itemId)].forEach((word,i)=>{
    bytes[i*4]=word>>>24;bytes[i*4+1]=(word>>>16)&255;bytes[i*4+2]=(word>>>8)&255;bytes[i*4+3]=word&255;
  });
  return bytes;
}
const word=(bytes,offset)=>((bytes[offset]<<24)|(bytes[offset+1]<<16)|(bytes[offset+2]<<8)|bytes[offset+3])>>>0;
// sfc32 seeded from all 32 bytes; draws are taken in a fixed order so a roll is reproducible from the bytes alone.
function stream(bytes){
  if(!bytes||bytes.length<32)throw new Error('Affix roll needs 32 bytes.');
  let a=word(bytes,0)^word(bytes,16),b=word(bytes,4)^word(bytes,20),c=word(bytes,8)^word(bytes,24),d=word(bytes,12)^word(bytes,28);
  const next=()=>{
    a>>>=0;b>>>=0;c>>>=0;d>>>=0;
    let t=(a+b)|0;a=b^(b>>>9);b=(c+(c<<3))|0;c=(c<<21)|(c>>>11);d=(d+1)|0;t=(t+d)|0;c=(c+t)|0;
    return (t>>>0)/4294967296;
  };
  for(let i=0;i<12;i++)next();
  return next;
}
const rollIn=(range,u)=>clamp(snap(range[0]+u*(range[1]-range[0])),range);

// ---- rolling ----------------------------------------------------------------------------------------------------------------------------

const mainValueForPermille=(quality,permille)=>Number((quality.uniqueBonus*permille/1000).toFixed(6));
/** Roll the boosts of a Rare (qualityIndex 1-3) or Unique base outfit from 32 bytes. Never throws for an uncovered item: it is main-only. */
export function rollAffixes(base,{rarity,qualityIndex,bytes}){
  if(rarity==='Unique'&&base.quality.fixedUnique)return legacyAffixes(base,{rarity,qualityIndex});
  const quality=base.quality,pool=poolOf(base.baseOutfitId??base.id)??[];
  const next=stream(bytes);
  if(rarity==='Unique'){
    const permille=1000-band*10+Math.floor(next()*(band*20+1));
    const affixes=[{key:quality.property,value:mainValueForPermille(quality,permille),main:true}];
    for(const entry of pool)affixes.push({key:entry.key,value:rollIn(entry.unique,next())});
    return affixes;
  }
  const affixes=[{key:quality.property,value:quality.rareBonuses[qualityIndex-1],main:true}];
  const hit2=next()*100<contract.rareExtraChancePercent,hit3=next()*100<contract.rareExtraChancePercent;
  const pick2=next(),value2=next(),pick3=next(),value3=next();
  const free=[...pool];
  if(hit2&&free.length){const [entry]=free.splice(Math.floor(pick2*free.length),1);affixes.push({key:entry.key,value:rollIn(entry.rare,value2)});}
  if(hit3&&free.length){const [entry]=free.splice(Math.floor(pick3*free.length),1);affixes.push({key:entry.key,value:rollIn(entry.rare,value3)});}
  return affixes;
}
/** The roll an item id gets by default. */
export const rollForItem=(base,{rarity,qualityIndex,itemId})=>rollAffixes(base,{rarity,qualityIndex,bytes:affixBytes(itemId)});
/** A legacy Rare is its main boost only; a legacy Unique at its exact published value. */
export function legacyAffixes(base,{rarity,qualityIndex}){
  const q=base.quality;
  return [{key:q.property,value:rarity==='Unique'?q.uniqueBonus:q.rareBonuses[qualityIndex-1],main:true}];
}
/**
 * Make a stored boost list safe: unknown or duplicate attributes are dropped, values are clamped into the current ranges (a rebalance
 * never refuses an owned item), the main boost is rebuilt from the published value. Returns {affixes,clamped}.
 */
export function normalizeAffixes(base,{rarity,qualityIndex},stored){
  const q=base.quality,pool=poolOf(base.baseOutfitId??base.id)??[];
  if(rarity==='Unique'&&q.fixedUnique){
    return {affixes:legacyAffixes(base,{rarity,qualityIndex}),clamped:stored?.length!==1||stored[0]?.value!==q.uniqueBonus};
  }
  let clamped=false;
  const mainStored=stored?.find(row=>row?.main||row?.key===q.property);
  let main;
  if(rarity==='Unique'){
    const low=q.uniqueBonus*(1-band/100),high=q.uniqueBonus*(1+band/100);
    const value=Number.isFinite(mainStored?.value)?mainStored.value:q.uniqueBonus;
    const fixed=Number(Math.min(high,Math.max(low,value)).toFixed(6));
    if(fixed!==value)clamped=true;
    main={key:q.property,value:fixed,main:true};
  }else main={key:q.property,value:q.rareBonuses[qualityIndex-1],main:true};
  const affixes=[main],seen=new Set([q.property]);
  const limit=rarity==='Unique'?Infinity:contract.maxRareBoosts-1;
  for(const row of stored??[]){
    const entry=pool.find(candidate=>candidate.key===row?.key);
    if(!entry||seen.has(row.key)||row.main||!Number.isFinite(row.value)||affixes.length-1>=limit){if(row&&!row.main)clamped=true;continue;}
    const range=rarity==='Unique'?entry.unique:entry.rare,value=clamp(snap(row.value),range);
    if(value!==row.value)clamped=true;
    seen.add(row.key);affixes.push({key:row.key,value});
  }
  // A Unique lists its boosts in pool order, so its id is canonical. A Rare keeps the order they rolled in: it names the prefix and suffix.
  if(rarity==='Unique'){
    const order=new Map(pool.map((entry,index)=>[entry.key,index]));
    // A stored Unique that lacks a boost the pool now has (a legacy main-only item) keeps what it has: boosts are never added after the roll.
    affixes.sort((a,b)=>(a.main?-1:b.main?1:order.get(a.key)-order.get(b.key)));
  }
  return {affixes,clamped};
}

// ---- ids ---------------------------------------------------------------------------------------------------------------------------------

/** Canonical outfit id: laserHead_r2 (one boost), laserHead_r2_fr65_rg120 (extra boosts), laserHead_u_m1003_fr90 (Unique). */
export function affixedId(base,{rarity,qualityIndex},affixes){
  const baseId=base.baseOutfitId??base.id,q=base.quality;
  const secondary=affixes.filter(row=>!row.main).map(row=>'_'+attributes[row.key].code+Math.round(row.value*10)).join('');
  if(rarity==='Unique'){
    const main=affixes.find(row=>row.main),permille=Math.round(main.value/q.uniqueBonus*1000);
    return baseId+'_u'+(permille===1000?'':'_m'+permille)+secondary;
  }
  return baseId+'_r'+qualityIndex+secondary;
}
const idPattern=/^(.+?)_(r[1-3]|u)((?:_[a-z]{1,3}\d+)*)$/;
/** Split an outfit id into its base id, grade and raw tokens; undefined when it is not shaped like a graded id. */
export function parseAffixedId(id){
  const match=typeof id==='string'&&id.length<200&&idPattern.exec(id);
  if(!match)return;
  const tokens=match[3]?match[3].slice(1).split('_').map(token=>({code:/^[a-z]+/.exec(token)[0],n:Number(/\d+$/.exec(token)[0])})):[];
  const unique=match[2]==='u';
  return {baseId:match[1],rarity:unique?'Unique':'Rare',qualityIndex:unique?4:Number(match[2][1]),tokens};
}
/** The plain graded id (laserHead_r2, laserHead_u) of a possibly affixed outfit id. */
export function gradeIdOf(id){
  const parsed=parseAffixedId(id);
  return parsed?parsed.baseId+(parsed.rarity==='Unique'?'_u':'_r'+parsed.qualityIndex):id;
}
/** Boosts encoded in an id, validated against the contract (strict: out-of-range values refuse the id). */
export function affixesFromId(base,parsed){
  const q=base?.quality,pool=poolOf(parsed.baseId);
  if(!q||!pool)return;
  const unique=parsed.rarity==='Unique';
  if(unique&&q.fixedUnique&&parsed.tokens.length)return;
  let main;
  const secondary=[];
  for(const {code,n} of parsed.tokens){
    if(code==='m'){
      if(!unique||main||secondary.length||n<1000-band*10||n>1000+band*10)return;
      main={key:q.property,value:mainValueForPermille(q,n),main:true};continue;
    }
    const key=codeToKey[code],entry=pool.find(candidate=>candidate.key===key);
    const value=n/10,range=unique?entry?.unique:entry?.rare;
    if(!entry||secondary.some(row=>row.key===key)||value<range[0]||value>range[1]||Math.abs(value/step-Math.round(value/step))>1e-9)return;
    secondary.push({key,value});
  }
  if(!unique&&(secondary.length>contract.maxRareBoosts-1))return;
  if(unique&&secondary.length!==pool.length&&secondary.length)return;
  const order=new Map(pool.map((entry,index)=>[entry.key,index]));
  if(unique)secondary.sort((a,b)=>order.get(a.key)-order.get(b.key));
  main??={key:q.property,value:unique?q.uniqueBonus:q.rareBonuses[parsed.qualityIndex-1],main:true};
  return [main,...secondary];
}

// ---- applying ---------------------------------------------------------------------------------------------------------------------------

const r=value=>Number(Number(value).toPrecision(7));
// How each secondary boost changes a weapon profile (the copy passed in).
const weaponEffects={
  fireRate(w,v){const k=1/(1+v/100);w.cooldown=r(w.cooldown*k);for(const field of ['beamSeconds','burstSeconds'])if(w[field]!==undefined)w[field]=r(w[field]*k);},
  chargeTime(w,v){if(w.chargeSeconds!==undefined)w.chargeSeconds=r(w.chargeSeconds*(1-v/100));},
  capCost(w,v){const k=1-v/100;for(const field of ['energyCost','holdEnergyPerSecond','heldEnergyPerSecond'])if(w[field]!==undefined)w[field]=r(w[field]*k);},
  farDamage(w,v){w.endDamage=r(Math.min(1,w.endDamage+v/100));},
  range(w,v){const same=w.fullRange===w.range,scaled=hasProjectileFalloff(w);w.range=r(w.range*(1+v/100));if(same)w.fullRange=w.range;else if(scaled)w.fullRange=r(w.fullRange*(1+v/100));},
  projectileSpeed(w,v){w.speed=r(w.speed*(1+v/100));},
  missileSpeed(w,v){w.speed=r(w.speed*(1+v/100));},
  fullReach(w,v){if(w.fullRange<w.range)w.fullRange=r(Math.min(w.range*.98,w.fullRange*(1+v/100)));},
  rockDamage(w,v){if(w.rockDamage!==undefined)w.rockDamage=r(w.rockDamage*(1+v/100));},
  lockTime(w,v){w.lockSeconds=r(w.lockSeconds*(1-v/100));},
  turnRate(w,v){w.turnRate=r(w.turnRate*(1+v/100));},
  shipDamage(w,v){if(w.shipDamage!==undefined)w.shipDamage=r(w.shipDamage*(1+v/100));},
};
// And how they change the outfit record itself (the copy passed in); `base` is the unboosted outfit.
const outfitEffects={
  magazine(o,v,base){if(base.magazine)o.magazine=Math.max(base.magazine+1,Math.round(base.magazine*(1+v/100)));},
  recharge(o,v,base){if(base.recharge)o.recharge=r(base.recharge*(1+v/100));},
  thrust(o,v,base){if(base.thrustMultiplier)o.thrustMultiplier=r(base.thrustMultiplier*(1+v/100));},
  roll(o,v,base){o.rollBonusPercent=r((base.rollBonusPercent??0)+v);},
};
export const attributeKeys=Object.keys(attributes);
export const hasEffect=key=>key in weaponEffects||key in outfitEffects;

/** Display name of a Rare by its boosts: two add a prefix, three a prefix and a suffix. A Unique keeps its own name. */
export function affixedName(base,rarity,affixes){
  if(rarity==='Unique')return base.quality.uniqueName;
  const extra=affixes.filter(row=>!row.main),name=base.baseName??base.name;
  const prefix=extra[0]&&attributes[extra[0].key]?.prefix,suffix=extra[1]&&attributes[extra[1].key]?.suffix;
  return [prefix,name,suffix].filter(Boolean).join(' ');
}
/** One card line of a secondary boost, for example "+6.5 % fire rate" or "-10 % capacitor cost". */
export function boostText(row){
  const spec=attributes[row.key];
  if(!spec)return '';
  const value=Number.isInteger(row.value)?String(row.value):row.value.toFixed(1).replace(/\.0$/,'');
  return spec.sign+value+(spec.unit==='%'?' %':spec.unit)+' '+spec.label;
}
/** The signature capability record of a Unique's base item ({name,text,look?,implemented}), or undefined. */
export const signatureOf=baseOutfitId=>contract.signatures?.[baseOutfitId];
/** Card line: "Signature · Cold lens: each hit ...", with "(arrives soon)" until the behaviour is implemented, and the fire look for weapons. */
export function signatureLine(signature){
  if(!signature)return '';
  return 'Signature · '+signature.name+': '+signature.text+(signature.look?'; '+signature.look:'')+(signature.implemented?'':' (arrives soon)');
}
export const rareMultiplier=boosts=>contract.price.rareMultiplierByBoosts[Math.min(3,Math.max(1,boosts))];
/** Dealer consignment price of a Rare unit. */
export const consignmentPrice=(basePrice,boosts)=>Math.ceil(Number((basePrice*rareMultiplier(boosts)).toFixed(6)));
/** The base price a vendor's buyback rule starts from: a Rare is worth 15 % more per extra boost. */
export const buybackBasis=(basePrice,boosts)=>basePrice*(1+contract.price.buybackPerExtraBoost*Math.max(0,boosts-1));

/**
 * Build the graded outfit record (and weapon profile) of a base outfit with a boost list. `base` is the unboosted outfit record
 * (quality block included), `weapon` its unboosted weapon profile (rated), `uniqueWeapon` the quality block's extra profile overrides.
 * Returns {outfit,weapon,id}; the weapon is undefined for non-weapons.
 */
export function applyAffixes(base,weapon,{rarity,qualityIndex},affixes){
  const q=base.quality,main=affixes.find(row=>row.main),id=affixedId(base,{rarity,qualityIndex},affixes);
  const baseStat=(weapon??base)[q.property],stat=Number((baseStat+main.value).toFixed(3));
  const name=affixedName(base,rarity,affixes),unique=rarity==='Unique';
  const outfit={...base,id,baseName:base.baseName??base.name,baseOutfitId:base.baseOutfitId??base.id,name,rarity,tier:rarity,qualityIndex,
    stat,statLabel:q.label,statUnit:q.unit,baseStat,signatureBonus:unique?main.value:0,rolledBonus:unique?0:main.value,
    property:q.property,[q.property]:stat,affixes:affixes.map(row=>({...row})),affixVersion:AFFIX_VERSION,boosts:affixes.length};
  // Hook for the signature capabilities (next task): a Unique may name one; nothing reads it yet.
  if(unique&&q.signature)outfit.signature=q.signature;
  const secondary=affixes.filter(row=>!row.main);
  for(const row of secondary)outfitEffects[row.key]?.(outfit,row.value,base);
  let profile;
  if(weapon){
    profile={...weapon,name,[q.property]:stat,...(unique?q.uniqueWeapon:undefined)};
    if(unique)profile=withSignature(profile,base.baseOutfitId??base.id);
    if(profile.primitive==='charged_projectile')profile=rateAccelerator(profile);
    else profile=rateProjectile(profile);
    for(const row of secondary)weaponEffects[row.key]?.(profile,row.value);
    outfit.weapon=id+'Weapon';
  }
  return {id,outfit,weapon:profile};
}

// ---- power score (used by the validator tests and by designers) ------------------------------------------------------------------------

/** Main-score ratio against the regular item: weapons damage-like stat, shields capacity plus ten seconds of recharge, others the stat. */
export function mainRatio(base,weapon,mainValue){
  const q=base.quality,baseStat=(weapon??base)[q.property];
  if(base.shield)return (baseStat+mainValue+10*(base.recharge??0))/(baseStat+10*(base.recharge??0));
  return (baseStat+mainValue)/baseStat;
}
/** Product of (1 + weight x value %) over the secondary boosts of a pool. */
export function secondaryFactor(pool,affixes){
  let factor=1;
  for(const row of affixes){const entry=pool.find(candidate=>candidate.key===row.key);if(entry&&!row.main)factor*=1+entry.weight*row.value/100;}
  return factor;
}
