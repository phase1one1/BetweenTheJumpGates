// What the world looks like in each campaign year. The year itself lives in region.missionGraph.year and is advanced only by
// mission `year` effects; everything here is a pure function of it, so zones, traffic and advisories cannot disagree with the graph.
import {resolveSystemAuthority} from './system-authority.mjs';
export const firstCampaignYear=2258;
export const campaignYear=region=>region.missionGraph?.year??firstCampaignYear;

// Shadow war: fleet routes and `world.shadowWar` run in 2260 and 2261 until 4.3 Into the Fire is finished (campaign-giants, merged into it, still counts for saves that finished it).
export function shadowWarActive(region){
  const graph=region.missionGraph;
  return !!graph&&graph.year>=2260&&graph.year<=2261&&!graph.resolved.includes('ch4-into-the-fire')&&!graph.resolved.includes('campaign-giants');
}
export const rangerCourierActive=region=>campaignYear(region)>=2260;

// Markab: quarantine ends its trade in 2260, and from 2261 nobody docks there at all. Flying through stays allowed.
export const tradeOpen=(systemId,year)=>systemId!=='markab'||!(year>=2260);
export const dockingOpen=(systemId,year)=>systemId!=='markab'||!(year>=2261);
export function applyCampaignZones(region){
  const year=campaignYear(region);
  region.get('epsilon').independentDispatch=year>=2260;
  const markab=region.get('markab');
  markab.dockingClosed=!dockingOpen('markab',year);
  markab.tradeRestricted=!tradeOpen('markab',year);
  for(const world of region.values())world.campaignFlight=campaignTraffic(region,world)[0];
}

// One line for the port wire and lane advisories, or ''.
export function campaignAdvisory(region,system){
  const year=campaignYear(region);
  if(system==='markab'&&year>=2261)return 'Markab clinic silent. Docking remains closed; the public gate is open.';
  if(system==='markab'&&region.get('markab').tradeRestricted)return 'Markab medical quarantine. Emergency docking only. Commercial services are suspended.';
  if(system==='narn'&&resolveSystemAuthority(system,{year,flags:region.missionGraph?.flags}).occupation)return 'Occupation patrols monitor civilian relief traffic. Relief Anchorage remains open.';
  if(system==='epsilon'&&year>=2260&&year<2262)return 'Babylon 5 dispatch operates independently of Earth control.';
  if(system==='sol'&&year>=2262)return 'Mars dispatch has lifted its wartime corridor orders.';
  return '';
}

export function campaignTraffic(region,world){
  const year=campaignYear(region),system=world.systemId;
  let name,hullId,status;
  if(system==='narn'&&resolveSystemAuthority(system,{year,flags:region.missionGraph?.flags}).occupation){name='Occupation inspection wing';hullId='sentri';status='Checking the protected relief lane';}
  else if(system==='narn'&&year>=2262){name='Reconstruction freight escort';hullId='frazi';status='Supplying the reopened civilian docks';}
  else if(system==='sol'&&year>=2262){name='Mars relief escort';hullId='starfury';status='Wartime corridor orders lifted';}
  else if(system==='markab'&&world.tradeRestricted&&!world.dockingClosed){name='Quarantine enforcement patrol';hullId='starfury';status='Outer relay and emergency docking only';}
  if(!name)return [];
  const phase=world.tick/650+1.5;
  return [{id:system+'-campaign-flight',name,hullId,status,kind:'escort',x:340*Math.cos(phase),y:105,z:300+340*Math.sin(phase),yaw:-phase,pitch:0}];
}
