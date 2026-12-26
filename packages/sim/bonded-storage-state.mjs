import config from '../../content/systems/bonded-storage.json' with {type:'json'};
import {trainedHoldCapacity} from './pilot-training.mjs';

export const bondedStorageConfig=Object.freeze(config);
export function configureSalvageCapacity(hulls){
  for(const [id,hull] of Object.entries(hulls)){
    const value=config.hullCapacityKg[id]??config.classCapacityKg[hull.storageClass??'small'];
    if(!Number.isSafeInteger(value)||value<1)throw Error('Invalid salvage capacity for '+id);
    hull.salvageCapacityKg=value;
  }
}
export function emptyBondedStorage(){return {version:1,revision:0,items:[],lastSeq:0};}
export function validBondedStorage(state){
  return state?.version===1&&Array.isArray(state.items)&&Number.isSafeInteger(state.revision)&&state.revision>=0&&Number.isSafeInteger(state.lastSeq)&&state.lastSeq>=0;
}
export function readBondedStorage(account){return account?.bondedStorage??emptyBondedStorage();}
export function bondedSummary(account){
  const state=account?.bondedStorage;
  return {count:Array.isArray(state?.items)?state.items.length:0,revision:Number.isSafeInteger(state?.revision)?state.revision:0,capacityItems:config.maxItems};
}
import {occupiedHold} from './cargo.mjs';
import {publicOrigins} from './market-cargo.mjs';
export function publicStorageAccount(account){
  // Prune before the snapshot can be cloned or serialized. Never traverse the
  // private inventory here: even a full warehouse is O(1) summary work.
  // `keptPages` (pages kept in the Journal) travels by itself, when it changes (apps/server/mission-engine.mjs).
  // `word` (word of mouth) is private too: the Journal and the venue read it from the mission projection, never from the account.
  // `sharedMissionReceipts` is the host's own record of what a shared mission paid: no screen reads it.
  const {bondedStorage,marketOrigin,marketRelief,hires,word,keptPages,sharedMissionReceipts,...visible}=account??{};
  const here=account&&publicOrigins(account);
  if(here)visible.marketHere=here;
  if(hires?.length)visible.hires=hires.map(hire=>{
    const {id,name,hullId,rate,remaining,release,capacity:baseCapacity,crates,commodityCargo,condition}=hire;
    const capacity=trainedHoldCapacity(baseCapacity,account.training?.ranks);
    const marketHere=publicOrigins(hire);
    return {id,name,hullId,rate,remaining:Math.ceil(remaining),release,capacity,...(capacity!==baseCapacity&&{baseCapacity}),
      crates,commodityCargo,...(marketHere&&{marketHere}),used:occupiedHold({crates,commodityCargo}),
      hullPercent:condition?.maxHull>0?Math.round(100*condition.hull/condition.maxHull):100};
  });
  return {...visible,bondedSummary:bondedSummary(account)};
}
