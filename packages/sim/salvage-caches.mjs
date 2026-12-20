import {TICK_HZ} from './tick-rate.mjs';

export const SALVAGE_CACHE_TICKS=10*60*TICK_HZ;
export const SALVAGE_CACHES_PER_PILOT=5;

export function salvageCache({id,name,position,yaw=0,cargo=[],items=[],ownerId}){
  const {x,y,z}=position;
  return {id,name,kind:'salvage',hullId:'cargo',x,y,z,yaw,pitch:0,roll:0,
    vx:0,vy:0,vz:0,speed:0,radius:3,hull:1,maxHull:1,armor:0,maxArmor:0,shield:0,maxShield:0,
    disabled:true,boardable:true,boardingState:'plundered',lootManifest:{revision:0,cargo,items},
    stock:0,plundered:true,expiryTicks:SALVAGE_CACHE_TICKS,cacheOwnerId:ownerId};
}

// The countdown lives on the cache, so caches from older saves simply start one.
export function expireSalvage(world){
  for(let index=world.traffic.length-1;index>=0;index--){
    const cache=world.traffic[index];
    if(cache.kind!=='salvage')continue;
    cache.expiryTicks=(cache.expiryTicks??SALVAGE_CACHE_TICKS)-1;
    if(cache.expiryTicks<=0)world.traffic.splice(index,1);
  }
}

export function limitSalvageCaches(world,ownerId){
  const own=world.traffic.filter(ship=>ship.kind==='salvage'&&ship.cacheOwnerId===ownerId);
  for(const old of own.slice(0,Math.max(0,own.length-(SALVAGE_CACHES_PER_PILOT-1))))world.traffic.splice(world.traffic.indexOf(old),1);
}
