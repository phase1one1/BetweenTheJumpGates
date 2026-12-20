import {authorizedLocation} from './location-access.mjs';

// Recomputed at confirmation: a port can be lost while the recovery receipt is open.
export function recoveryPort(world,pilot) {
  if(world.dockingClosed || !authorizedLocation(pilot.account,world.permit))return null;
  const distance=site=>Math.hypot(site.x-pilot.x,site.y-pilot.y,site.z-pilot.z);
  return world.sites.filter(site=>site.kind==='port'&&!site.destroyed)
    .sort((a,b)=>distance(a)-distance(b)||a.id.localeCompare(b.id))[0]??null;
}
