import {serviceOrder} from '../../packages/sim/port-services.mjs';
import {isRetrofitMountId} from '../../packages/sim/flight-content.mjs';

export const retrofitActions=new Set(['installRetrofit','removeRetrofit','installRetrofitWeapon','swapRetrofitWeapon']);
function affectsRetrofit(pilot,order){
  if(['loadReserve','claimContactLicense','claimFactionHonor'].includes(order?.action))return true;
  if(retrofitActions.has(order?.action))return true;
  const account=pilot?.account,active=!!account?.activeRetrofit,parked=(account?.parkedShips??[]).some(ship=>!!ship.retrofit);
  if(order?.action==='switchHull')return active||parked;
  if(['refit','tradeHull','purchaseHull','redeemCertificate'].includes(order?.action))return active;
  if(['buyOutfit','fitItem','storeItem','storeFactory','swapFactory'].includes(order?.action))return active||isRetrofitMountId(order.mountId)||
    Object.values(account?.hardwareMounts??{}).some(binding=>isRetrofitMountId(binding.mount)&&binding.itemId===order.itemId);
  if(order?.action==='rearm')return active;
  return false;
}
function restore(target,source){
  for(const key of Object.keys(target))if(!Object.hasOwn(source,key))delete target[key];
  Object.assign(target,source);
}
/** Durable port orders checkpoint the pilot and any standing honor stock together. */
export function transactionalPortOrder(pilot,order,world,context,commit,onUncertain){
  if(!affectsRetrofit(pilot,order))return serviceOrder(pilot,order,world,context);
  const before=structuredClone(pilot);
  const honorStock=order.action==='claimFactionHonor'&&world?.missionStock;
  const stockBefore=honorStock&&structuredClone(honorStock);
  function rollback(){
    restore(pilot,before);
    if(honorStock)restore(honorStock,stockBefore);
  }
  try{serviceOrder(pilot,order,world,context);}
  catch(error){rollback();throw error;}
  try{
    commit?.();
    return {committed:true};
  }catch(error){
    rollback();
    onUncertain?.(error);
    return {committed:false,error};
  }
}
