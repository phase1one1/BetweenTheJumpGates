// Faction consequences P5: the war economy (contract Section 9). Pure derived reads over the consequence state.
// Nothing here is saved. world.priceLayers is a getter that recomputes from the graph on every read, so a load, a year
// change, a settled mission and a missionTransaction rollback can never leave it stale.
import commodities from '../../content/systems/commodities.json' with {type:'json'};
import {envelopeRow,warIntensity,worldGraph,influenceFactions} from './consequences.mjs';
import {localPriceMultiplier} from './local-effects.mjs';

// true: the war layer (price multiplier, shortage list and the intensity-3 stock cap) applies at canon baseline, where the
// envelope war band is above 0 (canon events shift the economy through envelope rows by year).
export const applyWarAtBaseline=true;

const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));
const round3=value=>Math.round(value*1000)/1000;
export const warLevelLabels=Object.freeze({1:'Tense',2:'Front line',3:'Siege'});
export const luxuryWarMultiplier=0.9;
export const shortageWeight=0.6;
export const priceMultiplierRange=Object.freeze([0.5,2]);
export const militaryStockLevel=3;
// Military-grade outfits that become unavailable at intensity 3 (the weapons that burn launcher ammunition or fire heavy slugs).
// They use the missionStock policy: limit 0.
export const militaryOutfits=Object.freeze(['railgun','mediumLauncher','heavyLauncher']);
export const shortageListThreshold=10;// percent; smaller shortages are not named on the chart or the market desk

// ---------- data validation (runs at import) ----------
export function validateCommodityWar(config){
  const problems=[];
  for(const [id,good] of Object.entries(config?.goods??{})){
    const s=good.warSensitivity;
    if(s!==undefined&&(typeof s!=='number'||!Number.isFinite(s)||s<0||s>1))problems.push(id+': warSensitivity must be a number 0..1');
    if(good.luxury!==undefined&&typeof good.luxury!=='boolean')problems.push(id+': luxury must be a boolean');
    if(good.luxury&&(good.warSensitivity??0)>0)problems.push(id+': a luxury good cannot also be war-sensitive');
    if(good.suppliedBy!==undefined&&!influenceFactions.includes(good.suppliedBy))problems.push(id+': suppliedBy must be one of '+influenceFactions.join(', '));
  }
  if(problems.length)throw Error('Invalid commodity war data:\n - '+problems.join('\n - '));
  return config;
}
validateCommodityWar(commodities);
export const goodIds=Object.freeze(Object.keys(commodities.goods));
export const warSensitivity=id=>commodities.goods[id]?.warSensitivity??0;
export const isLuxury=id=>commodities.goods[id]?.luxury===true;
export const goodName=id=>commodities.goods[id]?.name??id;

// ---------- derived reads ----------
const modelled=(graph,systemId)=>{try{return !!envelopeRow(systemId,graph?.year??2258,graph?.flags??{});}catch{return false;}};
// War intensity as the economy sees it: 0 for an unmodelled system, 0 at canon baseline when the baseline flag is off.
// E10: missions no longer move war, so with the flag off the economy is quiet everywhere.
export function warLevel(graph,systemId,{baseline=applyWarAtBaseline}={}){
  if(!graph||!modelled(graph,systemId)||!baseline)return 0;
  return warIntensity(graph,systemId)??0;
}
// s = clamp(warSensitivity*war/3, 0, 1): the share of a war-sensitive good that is short at this war intensity.
export function shortageIndex(graph,systemId,commodityId,options={}){
  const sens=warSensitivity(commodityId);
  if(!(sens>0))return 0;
  return round3(clamp(sens*warLevel(graph,systemId,options)/3,0,1));
}
export function warMultiplier(graph,systemId,commodityId,options={}){
  if(isLuxury(commodityId))return warLevel(graph,systemId,options)>=2?luxuryWarMultiplier:1;
  return round3(1+shortageWeight*shortageIndex(graph,systemId,commodityId,options));
}
// The single effective multiplier used by the market: clamp(mission * war, 0.5, 2).
// With no war the mission value passes through exactly (no rounding), so old behaviour is byte-identical.
export const combineMultipliers=(mission,war)=>{
  const m=Number(mission)||1;
  return war===1?clamp(m,...priceMultiplierRange):round3(clamp(m*war,...priceMultiplierRange));
};
export function effectiveMultiplier(graph,systemId,commodityId,mission=1,options={}){
  return combineMultipliers(mission??1,warMultiplier(graph,systemId,commodityId,options));
}
// world.priceLayers = {mission, war}. mission is world.missionPrices, unchanged. war holds the war multiplier of every good
// that is not 1. Both are derived from the graph.
export function priceLayers(graph,systemId,missionPrices={},options={}){
  const war={};
  for(const id of goodIds){
    const m=warMultiplier(graph,systemId,id,options);
    if(m!==1)war[id]=m;
  }
  return {mission:missionPrices,war};
}
// What the market prices a good at, for every good where it differs from 1. This is the map commodityRows() and the client
// receive as missionPrices; with no graph (a bare test world) it is exactly the old missionPrices object.
export function effectivePrices(world,options={}){
  const graph=worldGraph(world),mission=world?.missionPrices??{};
  if(!graph||!world?.systemId)return mission;
  const out={};
  for(const id of goodIds){
    const m=effectiveMultiplier(graph,world.systemId,id,(mission[id]??1)*localPriceMultiplier(graph,world.systemId,id),options);
    if(m!==1)out[id]=m;
  }
  for(const id of Object.keys(mission))if(!Object.hasOwn(out,id)&&!goodIds.includes(id))out[id]=mission[id];
  return out;
}
// Installs world.priceLayers as a non-enumerable getter (never saved, never cloned). Called where the access context is synced.
export function installPriceLayers(world,getGraph){
  Object.defineProperty(world,'priceLayers',{configurable:true,enumerable:false,get:()=>priceLayers(getGraph(),world.systemId,world.missionPrices??{})});
}

// ---------- chart and market disclosure ----------
// {war:1|2|3, label, shortage:[{id,name,pct}]} for a system at war, null for a quiet or unmodelled one. pct is the whole-number
// price rise the shortage causes before the mission layer (for example 40 for medical supplies at intensity 2).
export function warEconomyView(graph,systemId,options={}){
  const war=warLevel(graph,systemId,options);
  if(war<=0)return null;
  const shortage=[];
  for(const id of goodIds){
    if(isLuxury(id))continue;
    const pct=Math.round((warMultiplier(graph,systemId,id,options)-1)*100);
    if(pct>=shortageListThreshold)shortage.push({id,name:goodName(id).toLowerCase(),pct});
  }
  shortage.sort((a,b)=>b.pct-a.pct||goodIds.indexOf(a.id)-goodIds.indexOf(b.id));
  return {war,label:warLevelLabels[war]??'Siege',shortage:shortage.slice(0,4)};
}
// Replicated map for the star chart and the market desk: only systems at war, the whole map replaced on every change.
export function warEconomyMap(graph,systemIds){
  const out={};
  for(const id of [...systemIds].sort()){const row=warEconomyView(graph,id);if(row)out[id]=row;}
  return out;
}

// ---------- stock at intensity 3 ----------
// Military-grade outfits are flagged unavailable (limit 0) at intensity 3, through the existing missionStock policy. An authored
// stock effect for the same outfit wins. Returns the world's own missionStock object when nothing is added.
export function effectiveMissionStock(world,options={}){
  const base=world?.missionStock,graph=worldGraph(world);
  if(!graph||!world?.systemId||warLevel(graph,world.systemId,options)<militaryStockLevel)return base;
  const outfits={};
  for(const id of militaryOutfits)if(!base||!Object.hasOwn(base.outfits??{},id))outfits[id]=0;
  if(!Object.keys(outfits).length)return base;
  return {...base,outfits:{...outfits,...(base?.outfits??{})},hulls:{...(base?.hulls??{})}};
}
