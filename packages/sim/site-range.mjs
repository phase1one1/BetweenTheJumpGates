import {gateEntrance,gateActivationRange} from './jump-timing.mjs';
import {stationOrigin} from './station-bodies.mjs';

// How close a ship must be to use a site. A landing site may set its own `reach` in metres (regional-ports.json `approach`).
export function interactionRadius(site) {
  if(site.kind==='gate')return gateActivationRange;
  if(site.kind==='port')return site.surface ? site.reach ?? Math.max(250,site.radius*1.8) : site.id==='station' ? 1550 : 500;
  return site.radius ?? 0;
}

export function interactionPoint(site) {
  if(site.kind==='gate')return gateEntrance(site);
  if(site.kind==='port' && !site.surface)return {...site,...stationOrigin(site,site.id==='station')};
  return site;
}

export function withinSiteRange(pilot, site) {
  const center=interactionPoint(site);
  return Math.hypot(pilot.x-center.x,pilot.y-center.y,pilot.z-center.z)<=interactionRadius(site);
}
