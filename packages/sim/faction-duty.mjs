import {alienPackages,vendorFaction} from './faction-catalog.mjs';
import {rangerQualified} from './white-star.mjs';
import {authorizedLocation} from './location-access.mjs';
import {pilotTrainingLevel} from './pilot-training.mjs';
import {standingOf,thresholds} from './faction-standing.mjs';
import {navalSaleReason} from './naval-commissions.mjs';
// Hull licences and alien-hull sales. The commission desks that used to grant them are gone; licences now come from missions.
// A faction that trusts the pilot (+40) also licenses its basic hull, for as long as the standing holds. Naval licences are separate.
const basicLevel={};
for(const {vendor,level} of alienPackages)basicLevel[vendor]=Math.min(level,basicLevel[vendor]??level);
const trustedLevel=(account,vendor)=>standingOf(account,vendorFaction[vendor])>=thresholds.trusted?basicLevel[vendor]??0:0;
export function licenseLevel(account,vendor){
  return Math.max(account.missionLicenses?.[vendor]??0,vendor==='minbar'&&rangerQualified(account)?4:0,trustedLevel(account,vendor));
}
export function variantReason(pilot,sale,hangar){
  if(!sale.variantId)return '';
  if(!sale.ports.includes(pilot.portId))return 'Available only at the issuing shipyard.';
  const points=standingOf(pilot.account,sale.faction);
  if(points<sale.minStanding)return sale.factionName+' standing +'+sale.minStanding+' required (now '+points+').';
  if(sale.faction==='ranger'&&!rangerQualified(pilot.account))return 'Requires a current Ranger commission.';
  for(const item of sale.components){
    const stock=hangar?.missionStock?.outfits?.[item.id];
    if(stock===false||stock===0)return item.name+' is unavailable here.';
  }
  return '';
}
export function eligibleSale(pilot,sale,hangar,navalEra) {
  if(variantReason(pilot,sale,hangar))return false;
  if(sale.commissionOnly)return false;
  if(sale.naval)return !navalSaleReason(pilot,sale,navalEra);
  if(sale.minPilotLevel && pilotTrainingLevel(pilot.account?.training?.xp??0)<sale.minPilotLevel)return false;
  if(sale.ports && !sale.ports.includes(pilot.portId))return false;
  // A personal permit (the technomage haven, or the Vorlon compact for the Vorlon fighter): the same check that opens the private route and its berth.
  if(sale.permit && !authorizedLocation(pilot.account,sale.permit))return false;
  if(!sale.vendor) return true;
  return pilot.portId===sale.vendor+'-port' && licenseLevel(pilot.account,sale.vendor)>=sale.level;
}
export function exchangePrice(pilot,sale) {
  const faction=sale.naval?sale.faction:vendorFaction[sale.vendor];
  const adjustment=faction?Math.max(-.1,Math.min(.1,(pilot.account.missionStanding?.[faction]??0)*.005)):0;
  // A dealer kit already has its own discount. Apply the usual hull terms just once.
  const gear=sale.gearPrice??0;
  return gear+Math.max(1,Math.round((sale.price-gear-(sale.hullId==='nial' && pilot.hullId==='flyer'?200:0))*(1-adjustment)));
}
export function addAlienEquipment(equipment) {
  equipment.outfits.humanBridge={name:'Human control interface',art:'outfit-art/humanBridge.webp',socket:'bridge',size:1,massKg:32,volumeM3:.12};
  // Muzzle positions at the modeled cannon or bolt-on rack, in hull-local meters.
  const muzzles={
    sentri:[[-3.6,-.13,1.52],[0,-.48,1.36]],
    frazi:[[-3.2,.1,8],[3.2,.1,8]],
    flyer:[[0,-.65,5.5],[1.8,-.6,1.7]],
    sky_serpent:[[-4.75,0,6.6],[4.75,0,6.6]],
    nial:[[-1.949,-1.125,2.24],[0,2.25,2.24]],
  };
  for(const pack of alienPackages) {
    const hull=structuredClone(equipment.hulls.kestrel);
    Object.assign(hull,{name:pack.name,cockpitId:pack.id,armor:pack.armor,hull:pack.hull,cargoCrates:{flyer:8,nial:6}[pack.id]??5});
    for(const [i,id] of ['keel','rack'].entries()) hull.mounts.find(mount=>mount.id===id).offset=muzzles[pack.id][i];
    hull.drive.driveSupportedSpeedMps=pack.speed;
    hull.mounts.push({id:'adapter',socket:'bridge',size:1});
    equipment.hulls[pack.id]=hull;
    const fit=structuredClone(equipment.loadouts.find(item=>item.id==='kestrel-interceptor'));
    Object.assign(fit,{id:pack.id+'-retrofit',hullId:pack.id,name:pack.name+' · human controls',hangarOnly:true,description:'Licensed package with human-compatible bridge interface.'});
    fit.fit[0].outfit=pack.emitter;
    // Canon: the Nial carries twin fusion cannons and no guided missiles (owner 2026-11-28). The rack mount takes a second emitter on the secondary trigger.
    if(pack.id==='nial') {
      // Nial-only emitter: the Thread collimator's mount and look with a heavier fusion weapon profile, so other precisionEmitter ships do not change.
      equipment.outfits.nialFusion={...structuredClone(equipment.outfits[pack.emitter]),name:'Minbari fusion cannon',weapon:'fusionBurst',description:'A Minbari fusion cannon fires three-pulse bursts at long reach for a high capacitor draw.'};
      // Stock-only: no quality grades or unique, so it stays out of the graded hardware drops.
      for(const key of ['uniqueArt','uniqueDescription','quality']) delete equipment.outfits.nialFusion[key];
      const rack=fit.fit.findIndex(item=>item.mount==='rack');
      fit.fit[0].outfit='nialFusion';
      fit.fit[rack]={mount:'rack',outfit:'nialFusion',trigger:'secondary'};
      fit.description='Licensed package with human-compatible bridge interface and twin fusion cannons.';
    }
    fit.fit.push({mount:'adapter',outfit:'humanBridge'});
    equipment.loadouts.push(fit);
    if(pack.level===2) {
      const advanced=structuredClone(fit);
      Object.assign(advanced,{id:pack.id+'-advanced',name:pack.name+' · advanced refit',vendor:pack.vendor,level:4});
      advanced.fit[0].outfit=pack.emitter==='precisionEmitter'?'surveyLance':'precisionEmitter';
      equipment.loadouts.push(advanced);
    }
    equipment.shipSales.push({hullId:pack.id,loadoutId:fit.id,price:pack.price+pack.retrofit,vendor:pack.vendor,level:pack.level,retrofit:pack.retrofit,...(pack.id==='nial'?{minPilotLevel:10}:{})});
  }
}
