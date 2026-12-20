import {liveMissionTraffic} from './encounter-locations.mjs';

// A single contracted interceptor, only on sensitive routes. Bids are local
// to the story period. The unidentified shipping attacks stay unattributed.
const contracts={
  'border-families':['Centauri border office','sentri',2259,'canon.narnFreed'],
  'resistance-courier':['Centauri occupation office','sentri',2259,'canon.narnFreed'],
  'nightwatch-witness':['Nightwatch','starfury',2260,'canon.earthLiberated'],
  'proxima-defectors':['EarthGov','starfury',2261,'canon.earthLiberated'],
  'telepath-asylum':['Psi Corps','starfury',2262],
  'sealed-research':['Private recovery bureau','artemis',2258],
  'shipping-attacks':['Unmarked recovery flight','artemis',2262,'canon.centauriWithdrawn'],
  'raid-recorder':['Private salvage syndicate','artemis',2260,'canon.ancientsDeparted']
};

export const interceptionRisk=themeId=>Object.hasOwn(contracts,themeId);
export function transitContract(world,pilot){
  const lot=pilot.account.encounterTransit;
  if(!lot||lot.intercepted||lot.originSystemId===world.systemId||lot.generation!==(pilot.account.shipGeneration??0)||
    !world.gate||world.systemId==='epsilon'||world.frontierEncounter||['live','abstract'].includes(world.clash?.phase)||
    world.tradeRestricted||world.dockingClosed||pilot.hyper||pilot.hull<=0)return;
  const row=Object.hasOwn(contracts,lot.themeId)&&contracts[lot.themeId];
  if(!row||world.campaignYear!==row[2]||world.encounterFlags?.[row[3]]||liveMissionTraffic(world))return;
  return {employer:row[0],hull:row[1],eventId:lot.eventId,subject:lot.kind==='passenger'?'passengers':'shipment'};
}
