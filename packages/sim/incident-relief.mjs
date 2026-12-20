import {activeLocalEffects} from './local-effects.mjs';
import {effectiveMultiplier} from './war-economy.mjs';
import {worldRegions} from './world-region.mjs';

export function activeIncidentReliefs(graph){
  return activeLocalEffects(graph).filter(effect=>{
    const {relief}=effect;
    return effect.type==='price'&&typeof effect.incident?.id==='string'&&typeof effect.commodityName==='string'&&
      Number.isSafeInteger(relief?.remaining)&&relief.remaining>0&&
      Number.isSafeInteger(relief.total)&&relief.total>=relief.remaining&&
      Number.isFinite(relief.premium)&&relief.premium>0&&relief.premium<=1;
  });
}

export function activeIncidentRelief(graph,systemId,commodityId){
  return activeIncidentReliefs(graph).find(effect=>effect.systemId===systemId&&(!commodityId||effect.commodityId===commodityId));
}

// This compares the incident's contribution to the live market factor after its limits.
export function incidentPriceReport(graph,world,effect,previous=effect){
  const {systemId,commodityId,commodityName,multiplier}=effect;
  const base=activeLocalEffects(graph).reduce((product,row)=>row!==previous&&row.type==='price'&&
    row.systemId===systemId&&row.commodityId===commodityId?product*row.multiplier:product,
    world.missionPrices?.[commodityId]??1);
  const normal=effectiveMultiplier(graph,systemId,commodityId,base);
  const adjusted=effectiveMultiplier(graph,systemId,commodityId,base*multiplier);
  const percent=Math.round(100*(adjusted/normal-1));
  if(adjusted===normal)return 'Market price limits leave this adjustment at 0%.';
  const subject=effect.relief?'Local prices':'Prices for '+commodityName.toLowerCase();
  if(!percent)return subject+' are '+(adjusted>normal?'higher':'lower')+' by less than 1%.';
  return subject+' are about '+Math.abs(percent)+'% '+(percent>0?'higher':'lower')+'.';
}

const reliefDesks={
  'preserved-food':'Food stores',
  'medical-supplies':'Local clinics',
  'machine-spares':'Rebuilding yards'
};

// Imports and assigned relief work share the same finite shipment. Replacing the
// row keeps the original expiry and lets mission transactions restore it on rollback.
export function receiveIncidentRelief(graph,world,effect,quantity,pilotName){
  if(worldRegions.get(world)?.trainingReplay || !effect || !Number.isSafeInteger(quantity) || quantity<=0 ||
    activeIncidentRelief(graph,world.systemId,effect.commodityId)!==effect)return;
  const {relief,commodityName}=effect;
  const delivered=Math.min(relief.remaining,quantity),remaining=relief.remaining-delivered;
  const row={...effect,relief:{...relief,remaining},multiplier:1+relief.premium*remaining/relief.total};
  const name=String(pilotName||'An independent pilot').slice(0,32);
  const desk=reliefDesks[effect.commodityId]??'Local stores';
  const headline=remaining?commodityName+' shortage easing':desk+' receive final shipment of '+commodityName.toLowerCase();
  const credit=name+' delivered '+delivered+' '+(delivered===1?'lot':'lots')+' of '+commodityName.toLowerCase()+'.';
  const demand=remaining===0?' '+desk+' thanked the crews who filled the replacement order. The temporary shortage premium has cleared.':
    ' '+desk+' still need '+remaining+' '+(remaining===1?'lot':'lots')+'. '+incidentPriceReport(graph,world,row,effect);
  row.incident={...effect.incident,headline,body:credit+demand};
  graph.localEffects=[...graph.localEffects.filter(previous=>previous!==effect),row];
  return {delivered,remaining};
}
