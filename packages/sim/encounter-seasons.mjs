import {worldRegions} from './world-region.mjs';
import {storyRowApplies} from './story-conditions.mjs';

// Civilian incidents on existing frontier rolls. These local, fictional
// witnesses experience the consequences of canon events.
// Systems name actual freight routes; epsilon can relay them without staging
// a faction battle in its neutral space.
export const seasonIncidents=[
  {id:'ragesh-seed',supply:'preserved-food',year:2258,systems:['ragesh','copper_exchange'],title:'Ragesh seed shipment',brief:'A Ragesh grower is carrying seed away from the disputed agricultural colony.',kind:'cargo',faction:'centauri'},
  {id:'sealed-research',mode:'recovery',year:2258,systems:['epsilon','new_harbor','riftwatch'],title:'Sealed research',brief:'A missing freighter has a sealed research consignment aboard.',kind:'cargo',faction:'civilian'},
  {id:'displaced-passengers',mode:'breakout',year:2258,systems:['epsilon','ragesh','new_harbor'],title:'Displaced passengers',brief:'Families displaced from the border are aboard a civilian transport.',kind:'passenger',faction:'civilian'},
  {id:'border-medical',supply:'medical-supplies',mode:'breakout',year:2259,systems:['narn','gorash','kar_desh_belt','gthar_approach'],unless:'canon.narnFreed',title:'Medical runner',brief:'A civilian clinic ship carries medical supplies through the Narn border.',kind:'cargo',faction:'narn'},
  {id:'border-families',year:2259,systems:['narn','gorash','kar_desh_belt','gthar_approach'],unless:'canon.narnFreed',title:'Border families',brief:'A civilian convoy ship is carrying families away from the fighting.',kind:'passenger',faction:'narn'},
  {id:'resistance-courier',mode:'recovery',year:2259,systems:['narn','gorash','kar_desh_belt','gthar_approach'],requires:'canon.narnSurrender',unless:'canon.narnFreed',title:'Resistance courier',brief:'A Narn courier carries messages for families separated after the surrender.',kind:'cargo',faction:'narn'},
  {id:'nightwatch-witness',mode:'recovery',year:2260,systems:['sol','proxima','epsilon'],title:'Inspection witness',brief:'A witness to a Nightwatch inspection is seeking passage away from Earth-controlled space.',kind:'passenger',faction:'civilian'},
  {id:'league-relief',supply:'medical-supplies',mode:'breakout',year:2260,systems:['copper_exchange','zhabar','zagros','thorn_pass'],title:'League relief',brief:'A relief ship is carrying supplies for displaced League communities.',kind:'cargo',faction:'drazi'},
  {id:'raid-recorder',mode:'recovery',year:2260,systems:['gorash','kar_desh_belt','zagros'],shadow:true,unless:'canon.ancientsDeparted',title:'Raid recorder',brief:'A civilian salvage crew recovered a recorder from a recent raid.',kind:'cargo',faction:'civilian'},
  {id:'coriana-refugees',year:2261,systems:['coriana','zagros','epsilon'],shadow:true,unless:'canon.ancientsDeparted',title:'Refugee transport',brief:'A civilian transport is evacuating families ahead of the fighting.',kind:'passenger',faction:'civilian'},
  {id:'league-returning-evacuees',mode:'recovery',year:2261,systems:['kar_desh_belt','zagros','zhabar','thorn_pass','split_crest','brakir','copper_exchange'],requires:'canon.ancientsDeparted',title:'Returning evacuees',brief:'Families heading home on a League charter have lost their drive between port and gate.',kind:'passenger',faction:'civilian'},
  {id:'league-convoy-repairs',supply:'machine-spares',mode:'recovery',year:2261,systems:['kar_desh_belt','zagros','zhabar','thorn_pass','split_crest','brakir','copper_exchange'],requires:'canon.ancientsDeparted',title:'Convoy repair cargo',brief:'A disabled League freighter is carrying drive spares for merchants repairing their ships after the war.',kind:'cargo',faction:'drazi'},
  {id:'proxima-defectors',mode:'breakout',year:2261,systems:['proxima','sol'],unlessAny:['canon.proximaIndependence','canon.earthLiberated'],title:'Proxima defectors',brief:'EarthForce defectors are seeking a safe route out of the civil war.',kind:'passenger',faction:'earth'},
  {id:'liberation-repairs',supply:'machine-spares',mode:'recovery',year:2261,systems:['narn','gorash','kar_desh_belt'],requires:'canon.narnFreed',title:'Reconstruction stores',brief:'A civilian hauler carries repair stores for communities rebuilding after liberation.',kind:'cargo',faction:'narn'},
  {id:'surrendered-crew',mode:'recovery',year:2261,systems:['proxima','sol'],requires:'canon.earthLiberated',title:'Surrendered crew',brief:'A transport is carrying surrendered crews home after the civil war.',kind:'passenger',faction:'earth'},
  {id:'shipping-attacks',mode:'recovery',year:2262,systems:['epsilon','copper_exchange','zhabar','zagros','thorn_pass'],unless:'canon.centauriWithdrawn',title:'Shipping attack survivor',brief:'A merchant is carrying a damaged ship’s sealed log; the attackers remain unidentified.',kind:'cargo',faction:'civilian'},
  {id:'telepath-asylum',mode:'breakout',year:2262,systems:['epsilon','proxima','new_harbor'],title:'Asylum passage',brief:'Telepaths seeking asylum have booked passage on a civilian transport.',kind:'passenger',faction:'civilian'},
  {id:'stranded-merchants',mode:'recovery',year:2262,systems:['ragesh','copper_exchange','zhabar'],requires:'canon.centauriWithdrawn',title:'Stranded merchants',brief:'Merchant crews are seeking passage after the Centauri withdrawal disrupted their routes.',kind:'passenger',faction:'civilian'},
];

const byId=new Map(seasonIncidents.map(row=>[row.id,row]));
export const seasonIncidentMode=theme=>byId.get(theme?.id)?.mode;
export const seasonSupply=theme=>byId.get(theme?.id)?.supply;

const eligibleCache=new WeakMap();
const noIncidents=Object.freeze([]);
export function eligibleSeasonIncidents(world){
  const flags=world.encounterFlags ?? {};
  if(world.tradeRestricted || world.systemId==='markab' || worldRegions.get(world)?.trainingReplay)return noIncidents;
  const key=[world.campaignYear,world.shadowWar,flags['canon.narnSurrender'],flags['canon.narnFreed'],flags['canon.proximaIndependence'],
    flags['canon.earthLiberated'],flags['canon.ancientsDeparted'],flags['canon.centauriWithdrawn']].join('|');
  const cached=eligibleCache.get(world);
  if(cached?.key===key)return cached.rows;
  const rows=seasonIncidents.filter(row=>storyRowApplies(row,{year:world.campaignYear,systemId:world.systemId,flags}) && (!row.shadow || world.shadowWar));
  eligibleCache.set(world,{key,rows});
  return rows;
}

// The passage scheduler rotates by incident sequence. A departure can pick
// a theme within its recovery band using its own roll.
export function seasonTheme(world,mode,sample){
  const eligible=eligibleSeasonIncidents(world);
  const choices=mode?eligible.filter(row=>row.mode===mode):eligible;
  if(!choices.length)return null;
  const index=sample===undefined?(world.frontierSequence ?? 0)%choices.length:Math.floor(sample*choices.length);
  return themeOf(choices[index]);
}

const themeOf=({id,title,brief,kind,faction})=>({id,title,brief,kind,faction});
export const seasonThemes=world=>eligibleSeasonIncidents(world).map(themeOf);
