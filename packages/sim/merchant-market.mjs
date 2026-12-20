import {commodityRows} from './commodity-market.mjs';

export const merchantRange=650;
const stops=new WeakMap();

export function merchantAvailable(wave,craft) {
  return craft.kind==='freighter' && !!craft.manifest && !craft.disabled && !craft.destroyed &&
    !craft.inTransit && !craft.alertSeconds && !craft.returningToRoute && !craft.npcTarget && !craft.withdrawal &&
    !wave.gatePhase && !wave.escapeApproach && !wave.freightDistress;
}

export function holdMerchant(craft,until) {stops.set(craft,until);}
export function releaseMerchant(craft) {stops.delete(craft);}
export function merchantHolding(wave) {
  return wave.members.some(craft=>stops.get(craft)>Date.now() && merchantAvailable(wave,craft));
}

export function merchantStock(world,craft){
  const port=world.sites.find(site=>site.kind==='port' && !site.surface);
  const row=port && commodityRows(port.id,{},world.missionPrices).find(item=>item.id===craft.manifest?.id);
  if(!row || !Number.isSafeInteger(craft.cargoStock) || craft.cargoStock<0 ||
      !Number.isSafeInteger(craft.creditStock) || craft.creditStock<0)return;
  const capacity=craft.hullId==='bulk-freighter'?32:10;
  return {id:row.id,name:row.name,hold:row.hold,stock:craft.cargoStock,funds:craft.creditStock,
    capacity,ask:Math.ceil(row.buy*1.1),bid:Math.max(1,Math.floor(row.sell*.9))};
}
