import registry from '../../content/systems/public-2258.json' with {type:'json'};
import launch40 from '../../content/systems/launch40.json' with {type:'json'};
import {stations} from './galaxy-stations.mjs';

const servicesByRole = {
  science:{desk:'Survey office'},
  trade:{desk:'Civil registry'},
  industry:{desk:'Shift engineer'},
  rescue:{desk:'Relief coordinator'},
};
const colors={earth:'#3e7497',neutral:'#58737b',frontier:'#405069',centauri:'#84567e',narn:'#9c5c42',minbari:'#426b88',drazi:'#677e46',league:'#4d827c'};
const opening = {
  epsilon:{culture:'neutral',landmark:'Babylon 5',brief:'Diplomatic station and commercial interchange.'},
  new_harbor:{culture:'neutral',landmark:'New Harbor Exchange',brief:'Bonded cases and independent freight dispatch.'},
  meridian_spur:{culture:'earth',landmark:'Vega Drillworks',brief:'Ore transfer anchor for drill crews.'},
  coriana:{culture:'earth',landmark:'Coriana VI',brief:'A human field settlement on the sixth planet, with a landing field and no port.'},
};
export const systemProfiles={};
export const galaxyPorts=[];
const keys=new Map(registry.systems.map(system=>[system.id,system.key]));
for (const [id,data] of Object.entries(opening)) systemProfiles[id]={...data,backdrop:colors[data.culture]};
for (const [id,culture,name,venue,landmark,role,buy,sell,brief] of stations) {
  const idx=keys.get(id), profile=servicesByRole[role];
  if (!idx || idx>=36 || systemProfiles[id]) throw Error('Invalid public system '+id);
  const portId=id+'-port';
  systemProfiles[id]={culture,backdrop:colors[culture],landmark,brief};
  galaxyPorts.push({systemId:id,id:portId,name,kind:'station',berth:profile.desk,
    approach:{x:((idx%5)-2)*75,y:((idx%3)-1)*32,z:400+idx%6*48,radius:80,departure:[0,0,-1]},
    services:{missions:{name:'Contracts terminal'},bar:{name:venue,news:brief},market:{name:name+' stores',profile:role,buy,sell,
      tradeNote:role==='industry'?'Local fabrication supplies outbound pressure seals.':'Import tenders quote by the sealed crate.'},
      ...(role==='industry' || ['centauri_prime','narn','minbar','zhabar'].includes(id)?{hangar:{name:'Maintenance berth',repair:18,rearm:15,refit:36}}:{})}});
}

// Distances are measured from the system origin along the clear transfer lane.
export function gateDistanceMeters(systemId) {
  if(systemId==='epsilon')return 2500;
  const key=keys.get(systemId) ?? Array.from(systemId).reduce((n,c)=>n+c.charCodeAt(0),0);
  return 2200+(key*137)%801;
}

for(const system of registry.systems)if(systemProfiles[system.id])systemProfiles[system.id].traffic=system.traffic;
// Display names for every launch40 system, including the restricted ones (36-40) that public-2258 omits.
export const allSystemNames = Object.freeze(Object.fromEntries(launch40.systems.map(s=>[s.id,s.name])));
export const systemNames = Object.freeze(Object.fromEntries(registry.systems.filter(s=>systemProfiles[s.id]).map(s=>[s.id,s.name])));
export const neighbors = Object.fromEntries(Object.keys(systemNames).map(id=>[id,[]]));
const byKey = new Map(registry.systems.map(system=>[system.key,system.id]));
for (const [a,b] of registry.edges) {
  const from=byKey.get(a), to=byKey.get(b);
  if (!neighbors[from] || !neighbors[to]) continue;
  neighbors[from].push(to);
  neighbors[to].push(from);
}
