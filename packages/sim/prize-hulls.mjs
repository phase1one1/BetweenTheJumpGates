import {currentHullId} from './fleet-roster.mjs';

// Hull value is the full-condition basis for trade-in. Boarding tier measures
// the crew a ship can field, independently of its cargo space or purchase price.
// Commission eligibility belongs to the owned vessel, not its hull class.
const existing={
  meridian:['meridian-courier',0,165],aurora:['aurora-standard',0,550],kestrel:['kestrel-interceptor',0,470],
  frazi:['frazi-retrofit',0,850],sentri:['sentri-retrofit',0,600],nial:['nial-retrofit',0,700],
  flyer:['flyer-retrofit',0,165],sky_serpent:['sky_serpent-retrofit',0,750],swift:['swift-standard',0,350],
  frontier:['frontier-hauler',0,180],lantern:['lantern-standard',1,450],gantry:['gantry-standard',0,260],
  caravan:['caravan-hauler',1,2400],'white-star':['white-star-ranger',2,7200],
  'vorlon-fighter':['vorlon-fighter-envoy',0,6000],'shadow-fighter':['shadow-fighter-envoy',0,6000],
  technomage:['technomage-veil',1,3200],'sun-hawk':['sun-hawk-warship',1,4800],
};

// [boarding tier, value in credits, logistics class, existing cockpit, factory art family]
// These hulls use the fleet chassis and physical mounts with player tuning.
export const playerFleetHulls=Object.freeze({
  starfury:[0,550,'small','aurora','human'],
  'psi-starfury':[0,850,'small','aurora','human'],
  thunderbolt:[0,1100,'small','aurora','human'],
  'salt-jackal':[0,750,'small','kestrel','human'],
  'shadow-scout':[1,7600,'small','shadow-fighter','minbari'],
  cargo:[0,800,'freighter','frontier','human'],
  'bulk-freighter':[1,3200,'freighter','frontier','human'],
  olympus:[1,2800,'medium','kestrel','human'],
  artemis:[1,3000,'medium','kestrel','human'],
  hyperion:[3,5900,'heavy','kestrel','human'],
  omega:[4,10500,'capital','kestrel','human'],
  'omega-hybrid':[4,12500,'capital','kestrel','human'],
  nova:[4,9400,'capital','kestrel','human'],
  thentus:[2,3000,'medium','frazi','human'],
  dagkar:[2,4400,'medium','frazi','human'],
  tloth:[3,6200,'heavy','frazi','human'],
  gquan:[4,10000,'capital','frazi','human'],
  maximus:[2,3200,'medium','sentri','centauri'],
  vorchan:[3,5700,'medium','sentri','centauri'],
  octurion:[4,12100,'capital','sentri','centauri'],
  torotha:[1,3400,'medium','nial','minbari'],
  tinashi:[2,5300,'medium','nial','minbari'],
  sharlin:[4,14000,'capital','nial','minbari'],
  'dark-ship':[2,7200,'heavy','shadow-fighter','minbari'],
  'shadow-vessel':[4,16000,'capital','shadow-fighter','minbari'],
  'vorlon-transport':[3,14500,'heavy','vorlon-fighter','minbari'],
});

function prizeHull(hullId){
  const id=currentHullId(hullId);
  if(Object.hasOwn(existing,id))return existing[id];
  const fleet=Object.hasOwn(playerFleetHulls,id)?playerFleetHulls[id]:undefined;
  return fleet && [id+'-fleet',fleet[0],fleet[1]];
}

export const prizeLoadoutId=hullId=>prizeHull(hullId)?.[0] ?? null;
export const prizeTier=hullId=>prizeHull(hullId)?.[1] ?? 0;
export const prizeValue=hullId=>prizeHull(hullId)?.[2] ?? 0;
