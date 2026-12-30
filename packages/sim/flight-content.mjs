import {hullHandlingScale} from './hull-handling.mjs';
import {trainedHoldCapacity,trainingCapacity} from './pilot-training.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {hullSpatialScale} from './capital-hulls.mjs';
import {configureHardpoints} from './hull-hardpoints.mjs';
import {rateAccelerator} from './accelerator-rating.mjs';
import {rateProjectile} from './projectile-falloff.mjs';
import {addCivilEquipment} from './civil-ships.mjs';
import {addWhiteStar} from './white-star.mjs';
import {addCaravan} from './caravan.mjs';
import {addVorlonFighter} from './vorlon-ships.mjs';
import {addShadowFighter} from './shadow-fighter-ship.mjs';
import {addTechnomage} from './technomage-ship.mjs';
import {addSunHawk} from './sun-hawk.mjs';
import {addAlienEquipment} from './faction-duty.mjs';
import equipment from './flight-equipment.json' with {type:'json'};
import {allItems,auxiliaryReactorBonusW,auxiliaryReactorSlot,catalogItems,systemSlots,trailingSystemSlots} from './systems-stock.mjs';
import {convertedHull} from './hold-conversion.mjs';
import {systemVariants} from './system-variants.mjs';
import {installArmoryVariants} from './armory-variants.mjs';
import {configureSalvageCapacity} from './bonded-storage-state.mjs';
import {fleetWeapons} from './fleet-roster.mjs';
import {addPlayerFleetFits} from './fleet-player-fits.mjs';
import {hyperTraitsProblems} from './hyperspace-lane.mjs';
import {installFactoryParts,isCoreSlot} from './factory-parts.mjs';
import {installAffixedOutfits,resolveAffixedOutfit,resolveAffixedWeapon} from './affixed-outfits.mjs';
import {stockOverdrive} from './overdrive-profile.mjs';
import {installEliteOutfits} from './elite-outfit-profiles.mjs';
import {navalDealers} from './naval-commissions.mjs';
import {playerFleetHulls,prizeLoadoutId,prizeValue} from './prize-hulls.mjs';

equipment.ammunition=Object.fromEntries(allItems.filter(item=>item.category==='ammunition').map(item=>[item.id,item]));
Object.assign(equipment.weapons,fleetWeapons);
for(const item of catalogItems){
  const traitProblems=hyperTraitsProblems(item.hyperTraits,item.id+'.hyperTraits');
  if(traitProblems.length)throw new Error('Flight equipment: '+traitProblems.join('; '));
  equipment.outfits[item.id]=item;
  if(item.weaponProfile)equipment.weapons[item.weapon]=item.weaponProfile;
}
addAlienEquipment(equipment);
addCivilEquipment(equipment);
addWhiteStar(equipment);
addCaravan(equipment);
addVorlonFighter(equipment);
addShadowFighter(equipment);
addTechnomage(equipment);
addSunHawk(equipment);
addPlayerFleetFits(equipment);
configureHardpoints(equipment);
configureSalvageCapacity(equipment.hulls);
// Every hull can fit the smallest Mass expansion and still carry one unit of mission cargo (owner 2026-12-05: a 5-unit fighter with
// Mass expansion I had a 0-unit hold and could never take a story item such as 1.3's customs record).
export const minimumHoldUnits=Math.min(...catalogItems.filter(item=>item.category==='hold'&&item.holdUnits>0).map(item=>item.holdUnits))+1;
for(const hull of Object.values(equipment.hulls))if(!(hull.cargoCrates>=minimumHoldUnits))hull.cargoCrates=minimumHoldUnits;
for(const hull of Object.values(equipment.hulls)){
  hull.mounts.push(...[...systemSlots,'hold'].map(id=>({id,socket:id,size:1})));
  if(hull.storageClass==='capital')hull.mounts.push({id:auxiliaryReactorSlot,socket:'reactor',size:1});
}
installFactoryParts(equipment);
for(const item of systemVariants) equipment.outfits[item.id]=item;
// Factory guns defined in flight-equipment.json (not sold retail) also carry quality blocks, so they roll Rare and Unique from drops and containers.
const factoryGuns=Object.entries(equipment.outfits).filter(([id,item])=>item.weapon&&item.quality&&!catalogItems.some(entry=>entry.id===id)).map(([id,item])=>({...item,id}));
const armoryVariants=installArmoryVariants(equipment,[...catalogItems.filter(item=>item.weapon),...factoryGuns]);
// Resolve costs after assigning rolled damage so saved Rare and Unique hardware
// receives the same conversion as a new purchase of the same grade.
for(const [id,weapon] of Object.entries(equipment.weapons)){
  if(weapon.primitive==='charged_projectile')equipment.weapons[id]=rateAccelerator(weapon);
  else if(!Object.hasOwn(fleetWeapons,id) && !weapon.pointDefense)equipment.weapons[id]=rateProjectile(weapon); // NPC guns keep their own tuning
}
const eliteOutfits=installEliteOutfits(equipment);
export const defaultLoadoutId = 'meridian-courier';
export const {damageTypes, ammunition} = equipment;
// Boosted weapons (item boosts) are registered when a fit first names them; a lookup that misses resolves the id once.
export const weapons=new Proxy(equipment.weapons,{get:(table,id)=>id in table||typeof id!=='string'?table[id]:resolveAffixedWeapon(id)});
export const weaponCatalog=Object.entries(equipment.heritage).map(([id,heritage])=>({id,...weapons[id],...heritage}));
function check(ok, message) { if (!ok) throw new Error('Flight equipment: '+message); }
/** A weapon mount has a muzzle offset; internal slots (shield, drive, reactor, ...) do not. */
export const isWeaponMount=mount=>Array.isArray(mount?.offset);
/** Mounts an outfit can target through the mount picker. */
export function selectableOutfitMounts(fit,outfit){
  if(outfit?.weapon)return fit.hull.mounts.filter(isWeaponMount);
  if(isReactorUpgrade(outfit)&&fit.hull.mounts.some(m=>m.id===auxiliaryReactorSlot))
    return fit.hull.mounts.filter(m=>m.socket==='reactor');
  return [];
}
/** The trigger a weapon uses is its own kind (outfit.group), never the mount's. */
export const weaponTrigger=outfit=>outfit?.group==='secondary'?'secondary':'primary';
function positive(n) {return Number.isFinite(n) && n>0;}
function isReactorUpgrade(outfit){return outfit?.category==='reactor'&&positive(outfit.reactorBonusW);}
function checkWeapon(weapon) {
  check(['beam','projectile','guided_projectile','charged_projectile','burst_projectile'].includes(weapon.primitive),weapon.name+' primitive');
  check(Object.hasOwn(damageTypes,weapon.damageType) && positive(weapon.damage),weapon.name+' damage');
  if(weapon.pointDefense)check(positive(weapon.shipDamage),weapon.name+' ship damage');
  check(positive(weapon.range) && weapon.fullRange >= 0 && (weapon.fullRange < weapon.range ||
    (weapon.fullRange===weapon.range && weapon.endDamage===1)) &&
    weapon.endDamage > 0 && weapon.endDamage <= 1 && positive(weapon.radius),weapon.name+' range');
  check(positive(weapon.cooldown) && Number.isFinite(weapon.energyCost) && weapon.energyCost >= 0,weapon.name+' power');
  check(weapon.primitive==='beam' ? positive(weapon.flashSeconds) : positive(weapon.speed),weapon.name+' timing');
  if(weapon.beamSeconds!==undefined)check(weapon.primitive==='beam' && positive(weapon.beamSeconds) && weapon.beamSeconds<weapon.cooldown,weapon.name+' sustained beam');
  if(weapon.heldBeam)check(positive(weapon.beamSeconds) && positive(weapon.heldEnergyPerSecond) && positive(weapon.heldMinSeconds) &&
    Number.isFinite(weapon.heldRecoverySeconds) && weapon.heldRecoverySeconds>=0,weapon.name+' held beam');
  if(weapon.burstShots!==undefined)check(weapon.primitive==='beam' && Number.isInteger(weapon.burstShots) && weapon.burstShots>1 &&
    positive(weapon.burstSeconds) && weapon.burstSeconds*(weapon.burstShots-1)<weapon.cooldown,weapon.name+' burst');
  if(weapon.primitive==='charged_projectile')check(positive(weapon.energyCost) && positive(weapon.chargeSeconds) &&
    positive(weapon.holdEnergyPerSecond),weapon.name+' charge circuit');
  if (weapon.ammo) check(Object.hasOwn(equipment.ammunition,weapon.ammo),weapon.name+' ammunition');
  if (weapon.primitive==='guided_projectile') check(positive(weapon.turnRate) && positive(weapon.lockSeconds) && weapon.acquisitionCos>0 &&
    weapon.acquisitionCos<1 && positive(weapon.armingRange) && weapon.armingRange<weapon.range,weapon.name+' seeker');
}

for (const weapon of Object.values(equipment.weapons)) checkWeapon(weapon);
// Ammunition may carry an area blast: {radius,fullRadius} metres. Full damage inside fullRadius, linear to nothing at radius.
// fullRadius 0 means the damage falls linearly from the burst point itself (the Anvil, owner 2026-11-29).
for (const round of Object.values(equipment.ammunition)) if(round.blast!==undefined)
  check(positive(round.blast.radius) && Number.isFinite(round.blast.fullRadius) && round.blast.fullRadius>=0 && round.blast.fullRadius<round.blast.radius,round.name+' blast');
installAffixedOutfits(equipment,checkWeapon);

export function fitLoadout(definition) {
  return evaluateFit(definition);
}

// A fit may name a core slot twice, the hull's factory part and its replacement; the replacement wins.
function withoutSupersededFactoryParts(fit){
  const core=new Set(fit.filter(item=>isCoreSlot(item.mount)&&equipment.outfits[item.outfit]?.factory!==true).map(item=>item.mount));
  return core.size?fit.filter(item=>!core.has(item.mount)||equipment.outfits[item.outfit]?.factory!==true):fit;
}

// Recompute from the post-conversion, post-plating hold. Retrying a preview
// or changing ranks on an already trained hull must never compound bonuses.
export function trainingHull(hull,ranks){
  const {mass}=trainingCapacity(ranks);
  const crates=hull.cargoCrates-(hull.trainingCargoCrates??0);
  const kg=hull.outfitMassKg-(hull.trainingMassKg??0);
  const trainingCargoCrates=trainedHoldCapacity(crates,ranks)-crates;
  const trainingMassKg=Number(((hull.baseOutfitMassKg??kg)*mass).toFixed(3));
  if((hull.trainingCargoCrates??0)===trainingCargoCrates && (hull.trainingMassKg??0)===trainingMassKg)return hull;
  return {...hull,trainingCargoCrates,trainingMassKg,cargoCrates:crates+trainingCargoCrates,
    outfitMassKg:Number((kg+trainingMassKg).toFixed(3))};
}

function evaluateFit(definition, limits) {
  definition={...definition,fit:withoutSupersededFactoryParts(definition.fit)};
  check(definition.mageTool === undefined || ['mirage','veil','probe','repair'].includes(definition.mageTool),definition.id+' mage tool');
  check(definition.miningYield === undefined || [1,2].includes(definition.miningYield),definition.id+' mining tool');
  const sourceHull = equipment.hulls[definition.hullId];
  const retrofits=definition.retrofitMounts??(definition.retrofitMount?[definition.retrofitMount]:[]);
  if(retrofits.length)definition={...definition,retrofitMounts:retrofits,retrofitMount:retrofits[0]};
  const hull=retrofits.length?{...sourceHull,mounts:[...sourceHull.mounts.filter(m=>!retrofits.some(r=>r.mountId===m.id)),...retrofits.map(r=>({...r,id:r.mountId,extra:true,retrofit:true}))]}:sourceHull;
  check(Object.hasOwn(equipment.hulls,definition.hullId),definition.id+' hull');
  const used = new Set();
  const triggers = {};
  const weaponGroups={primary:[],secondary:[]};
  let massKg=0, shield=0, recharge=0;
  const systems={};
  const installed=[];
  for (const item of definition.fit) {
    const mount=hull.mounts.find(m=>m.id===item.mount);
    const outfit=equipment.outfits[item.outfit];
    check(mount && !used.has(mount.id),definition.id+' mount '+item.mount);
    check(Object.hasOwn(equipment.outfits,item.outfit),definition.id+' unknown outfit '+item.outfit);
    // Weapon mounts take any weapon (owner decision 2026-11-27); internal slots check the slot type only, no size (owner 2026-11-28):
    // fitting mass is the limit.
    if(outfit.weapon?!isWeaponMount(mount):mount.socket!==outfit.socket){
      if(!limits)check(false,definition.id+' incompatible outfit '+item.outfit);
      limits.push(outfit.weapon?'Weapons fit weapon mounts only.':'Requires a '+outfit.socket+' mount. This ship has a '+mount.socket+' mount in that slot.');
    }
    if(mount.id===auxiliaryReactorSlot&&(!isReactorUpgrade(outfit)||hull.storageClass!=='capital')){
      if(!limits)check(false,definition.id+' incompatible auxiliary reactor '+item.outfit);
      limits.push('The auxiliary reactor bay requires a reactor upgrade.');
    }
    if(outfit.factoryHull && outfit.factoryHull!==definition.hullId){
      if(!limits)check(false,definition.id+' outfit '+item.outfit+' belongs to another hull');
      limits.push('This part was built for the '+outfit.factoryHull.replaceAll(/[-_]/g,' ')+' hull and cannot be fitted to another ship.');
    }
    used.add(mount.id);
    massKg+=outfit.massKg;
    installed.push({id:item.outfit,name:outfit.name,mountId:mount.id,socket:mount.socket});
    if(systemSlots.includes(mount.id)||trailingSystemSlots.includes(mount.id)) systems[mount.id]=outfit;
    if(mount.id!==auxiliaryReactorSlot){shield+=outfit.shield || 0; recharge+=outfit.recharge || 0;}
    if (!outfit.weapon) {
      check(!item.trigger && !item.rounds,'internal outfit assigned fire controls or ammo');
      continue;
    }
    check(['primary','secondary'].includes(item.trigger),definition.id+' trigger');
    const weapon=weapons[outfit.weapon];
    check(weapon && mount.offset?.length===3 && mount.offset.every(Number.isFinite),definition.id+' muzzle');
    const rounds=item.rounds ?? 0;
    check(Number.isInteger(rounds) && rounds>=0 && rounds<=(outfit.magazine ?? 0),definition.id+' magazine capacity');
    if (weapon.ammo) {
      const ammo=equipment.ammunition[weapon.ammo];
      massKg+=(item.massRounds??rounds)*ammo.massKg;
      check(item.trigger==='secondary' && outfit.magazine>0,definition.id+' ammunition feed');
    } else check(rounds===0,definition.id+' ammunition on energy mount');
    const mounted={...weapon,id:outfit.weapon,mountId:mount.id,offset:mount.offset,rounds};
    weaponGroups[item.trigger].push(mounted);
    if(!mount.extra)triggers[item.trigger]=mounted;
  }
  for(const retrofit of retrofits)massKg+=retrofit.massKg;
  // A hold converter trades cargo units for fitting capacity; every consumer reads the converted hull from fit.hull.
  const heldUnits=systems.hold?.holdUnits??0;
  let fitHull=convertedHull(hull,heldUnits,systems.hold?.holdFittingGainKg);
  const reserve=systems.plating?.commercialHoldPenalty ?? 0;
  if(reserve>0 && fitHull.cargoCrates>1)fitHull={...fitHull,cargoCrates:Math.max(1,fitHull.cargoCrates-reserve)};
  if(definition.capacityRanks)fitHull=trainingHull(fitHull,definition.capacityRanks);
  if(fitHull.cargoCrates<0){
    if(!limits)check(false,definition.id+' hold converter exceeds the hold');
    limits.push('Mass expansion converts '+heldUnits+' hold units; this ship’s hold has only '+hull.cargoCrates+'.');
  }
  // Factory loadouts name both trigger weapons. A player's fit (it has a baseFitId) may leave a stock
  // hardpoint empty, so fit.primary / fit.secondary can be undefined; weaponGroups is always complete.
  // (A projection that collects limits, as the outfitter preview does, never throws.)
  if(!definition.baseFitId && !definition.fleetFit && !limits)check(triggers.primary && triggers.secondary,definition.id+' requires two weapon groups');
  if(limits){
    if(massKg>fitHull.outfitMassKg)limits.push('Mass exceeds capacity by '+Number((massKg-fitHull.outfitMassKg).toFixed(3))+' kg ('+Number(massKg.toFixed(3))+' / '+fitHull.outfitMassKg+' kg fitted).');
  }else check(massKg<=fitHull.outfitMassKg,definition.id+' hull fit capacity');
  const drive={...hull.drive,loadedMassKg:hull.dryMassKg+massKg};
  // Normalize the shuttle to its established handling. Compress inertia differences for playability.
  const handling=hullHandlingScale({hullId:definition.hullId},drive.loadedMassKg)*(hull.drive.handlingMultiplier??1);
  const jets=systems.thrusters;
  drive.turnScale=handling*(1+(jets?.turnBonusPercent ?? 0)/100);
  drive.rollScale=handling*(1+((jets?.turnBonusPercent ?? 0)+(jets?.rollBonusPercent ?? 0))/100);
  drive.driveRatedThrustN*=(systems.drive?.thrustMultiplier ?? 1)*shipSpeedScale;
  drive.driveSupportedSpeedMps=hull.drive.driveSupportedSpeedMps*1.25*shipSpeedScale*(systems.drive?.speedMultiplier ?? 1);
  drive.reactorAvailableW+=(systems.reactor?.reactorBonusW??0)+auxiliaryReactorBonusW(systems[auxiliaryReactorSlot]);
  drive.overdrive=systems.drive?.overdrive ?? stockOverdrive; // overdrive.mjs: Rare and Unique grades inherit their base drive's profile
  for(const group of Object.values(weaponGroups))group.sort((a,b)=>hull.mounts.findIndex(m=>m.id===a.mountId)-hull.mounts.findIndex(m=>m.id===b.mountId));
  return {...definition,hull:fitHull,cockpitId:hull.cockpitId,primary:triggers.primary,secondary:triggers.secondary,weaponGroups,installed,massKg,shield,recharge,drive,
    armor:hull.armor+(systems.plating?.armor ?? 0),marineBonusPoints:systems.marines?.marineBonusPoints ?? 0,
    scanHops:systems.scanner?.scanHops ?? 0,scanLimit:systems.scanner?.scanLimit ?? 5,
    jumpHops:systems.drive?.jumpHops ?? 1};
}

export const outfitStock=catalogItems;
export const flightLoadouts=equipment.loadouts.map(fitLoadout);
export const factoryOutfits=[...new Map(flightLoadouts.flatMap(fit=>fit.fit.map(({mount,outfit,trigger})=>{
  const item=equipment.outfits[outfit];
  return [outfit,{...item,id:outfit,group:trigger,category:trigger ?? (item.shield?'shield':mount)}];
}))).values()];
const fitGrades=new Map([...factoryOutfits,...outfitStock,...systemVariants,...armoryVariants,...eliteOutfits].map(item=>[item.id,item]));
// A boosted Rare or Unique (laserHead_r2_fr65) is built from its id on first use; see affixed-outfits.mjs.
const fitCatalog={get:id=>fitGrades.get(id) ?? resolveAffixedOutfit(id)};
export const getFittingOutfit=id=>fitCatalog.get(id);
const index=new Map(flightLoadouts.map(record=>[record.id,record]));
check(index.size===flightLoadouts.length,'duplicate loadout ID');
const customFits=new Map();
const customFitCacheLimit=512;
// Own-ship snapshots expose training at the top level. In the simulation
// it lives on the pilot's account. An optional id previews another ship.
export function describePilotFit(pilot,id=pilot.loadoutId){
  return describeLoadout(id,pilot.account?.training?.ranks??pilot.training?.ranks);
}
export function describeLoadout(id=defaultLoadoutId,ranks) {
  if(typeof id!=='string' || id.length>1024)return;
  const factory=index.get(id);
  const bonuses=(ranks?.['cargo-1']||ranks?.['mass-1']) && trainingCapacity(ranks);
  const trained=bonuses && (bonuses.cargo||bonuses.mass);
  if(factory && !trained)return factory;
  const key=trained?bonuses.cargo+'/'+bonuses.mass+':'+id:':'+id;
  const cached=customFits.get(key);
  if(cached)return cached;
  // Never retain a seat's mutable ranks in the shared cache.
  const capacityRanks=trained?Object.freeze({'cargo-1':bonuses.cargo?ranks['cargo-1']:0,'mass-1':bonuses.mass?ranks['mass-1']:0}):undefined;
  if(factory)return cacheFit({...factory,hull:trainingHull(factory.hull,capacityRanks),capacityRanks},key);
  const separator=id.indexOf('@');
  if(separator>=0){
    const origin=describeLoadout(id.slice(0,separator),capacityRanks);
    if(!origin)return;
    const base=index.get(origin.baseFitId ?? origin.id),mounts=[...origin.fit];
    const entries=id.slice(separator+1).split(',');
    if(entries.length>base.hull.mounts.filter(m=>m.extra).length+maxRetrofitPositions)return;
    const seen=new Set();
    const retrofit=[];
    for(const entry of entries){
      const [mountId,outfitId,...tail]=entry.split('=');
      const retrofitOption=retrofitOptions(base.hullId).find(row=>row.mountId===mountId);
      if(retrofitOption){
        if(tail.length||retrofit.some(r=>r.mountId===mountId))return;
        const [optionId,installedOutfit]=outfitId.includes(':')?outfitId.split(':'):['',''];
        const option=retrofitOptions(base.hullId).find(row=>row.mountId===mountId&&row.id===optionId);
        if(!option||!installedOutfit)return;
        const definition=retrofitDefinition(base.hullId,option,installedOutfit);
        if(!definition)return;
        retrofit.push(definition);
        if(!retrofitFrameMarkers.includes(installedOutfit)){
          const outfit=fitCatalog.get(installedOutfit);
          if(!outfit?.weapon)return;
          mounts.push({mount:mountId,outfit:installedOutfit,trigger:weaponTrigger(outfit),rounds:outfit.magazine??0,massRounds:0});
        }
        continue;
      }
      const mount=base.hull.mounts.find(m=>m.extra && m.id===mountId);
      if(tail.length || !mount || seen.has(mountId))return;
      seen.add(mountId);
      const idx=mounts.findIndex(item=>item.mount===mountId);
      if(outfitId==='-'){ // a factory-fitted mount left empty
        if(idx===-1)return;
        mounts.splice(idx,1);
        continue;
      }
      const outfit=fitCatalog.get(outfitId);
      if(!outfit?.weapon)return;
      const trigger=weaponTrigger(outfit);
      const item={mount:mountId,outfit:outfitId,trigger,rounds:outfit.magazine ?? 0};
      if(idx===-1)mounts.push(item);
      else mounts[idx]=item;
    }
    if(fitId(base,mounts,retrofit)!==id)return;
    try{return cacheFit(fitLoadout({...origin,id,baseFitId:base.id,hangarOnly:true,fit:mounts,...(retrofit.length&&{retrofitMounts:retrofit,retrofitMount:retrofit[0]})}),key);}
    catch{return;}
  }
  const parts=id.split('~');
  if(parts.length<3 || parts.length>5+systemSlots.length+trailingSystemSlots.length) return;
  const [baseId,primary,screen,secondary,...mountedSystems]=parts;
  const base=index.get(baseId);
  if(!base) return;
  const mage=mountedSystems[systemSlots.length];
  if(mage && fitCatalog.get(mage)?.category!=='mage-utility')return;
  const slots=[['primary',primary],['shield',screen],['secondary',secondary],['mage-utility',mage]];
  const mounts=[];
  for(const item of base.fit) {
    if(base.hull.mounts.find(m=>m.id===item.mount)?.extra){mounts.push(item);continue;}
    // The head mounts are named by position: the primary slot is the first primary mount whatever trigger its weapon uses.
    const slot=item.trigger ?? (equipment.outfits[item.outfit].shield?'shield':item.mount);
    const next=slots.find(([category])=>category===slot)?.[1];
    if(next==='-' && (slot==='primary' || slot==='secondary'))continue; // hardpoint left empty
    if(!next || next===item.outfit) {mounts.push(item);continue;}
    const offer=fitCatalog.get(next);
    const headSlot=slot==='primary' || slot==='secondary';
    if(!offer || (headSlot ? !offer.weapon : slot!==offer.category))return;
    if(headSlot){
      const trigger=weaponTrigger(offer);
      const {rounds:_r,massRounds:_m,...rest}=item;
      mounts.push({...rest,outfit:next,trigger,...(trigger==='secondary'?{rounds:offer.magazine ?? 0}:{})});
    }else mounts.push({...item,outfit:next});
  }
  if(screen && !base.shield && base.hull.mounts.some(m=>m.id==='shield')){
    if(fitCatalog.get(screen)?.category!=='shield')return;
    mounts.push({mount:'shield',outfit:screen});
  }
  for(const [i,slot] of systemSlots.entries()) {
    const outfit=mountedSystems[i];
    if(!outfit)continue;
    if(fitCatalog.get(outfit)?.category!==slot)return;
    const at=mounts.findIndex(m=>m.mount===slot);
    if(at>=0)mounts[at]={mount:slot,outfit};else mounts.push({mount:slot,outfit});
  }
  if(mage && !mounts.some(m=>m.mount==='mage-utility'))mounts.push({mount:'mage-utility',outfit:mage});
  for(const [i,slot] of trailingSystemSlots.entries()){
    const outfit=mountedSystems[systemSlots.length+1+i];
    if(!outfit)continue;
    const category=slot===auxiliaryReactorSlot?'reactor':slot;
    if(fitCatalog.get(outfit)?.category!==category||!base.hull.mounts.some(m=>m.id===slot))return;
    const at=mounts.findIndex(m=>m.mount===slot);
    if(at>=0)mounts[at]={mount:slot,outfit};else mounts.push({mount:slot,outfit});
  }
  if(fitId(base,mounts)!==id)return;
  try {
    const fit=fitLoadout({...base,fit:mounts,id,baseFitId:base.id,hangarOnly:true,...(capacityRanks&&{capacityRanks}),...(mage && {mageTool:(fitCatalog.get(mage)?.baseOutfitId ?? mage).slice(5)})});
    return cacheFit(fit,key);
  } catch { return undefined; } // Incompatible sockets and overloaded fits are unavailable.
}

// Authored mount records are data keyed by stable hull ID. Keep this catalog
// limited to placements with reviewed source data; adding a hull is a catalog
// change and does not require changing the resolver or order machinery.
const retrofitCatalog={
  meridian:{mountId:'retrofit-port',massKg:85,price:180,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-6.7,-1.03,6.5],fitMarker:'frame'},
    {id:'rack',group:'secondary',socket:'rack',size:1,offset:[-6.7,-1.03,6.5],fitMarker:'frame-rack'},
    // Added after the first rollout: a primary-trigger gun frame at the same authored position. Existing 'gun' and 'rack' records keep their IDs.
    {id:'primary-gun',group:'primary',socket:'gun',size:1,offset:[-6.7,-1.03,6.5],fitMarker:'frame-primary'},
  ]},
  // Fleet candidates come from the 2026-11-24 production-mesh survey. The
  // survey checks one representative weapon and a static forward ray only;
  // authored supports are visible but still need flight/art acceptance.
  kestrel:{mountId:'retrofit-kestrel-port',massKg:100,price:260,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-9.175576,-0.354643,-4.356],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[-7.875576,-0.354643,-5.706],receiverOffset:[0,0,-1.35],receiver:[-9.175576,-0.354643,-5.706],surveySourceMount:'keel',surveyClearanceM:1.3}},
  ]},
  frontier:{mountId:'retrofit-frontier-port',massKg:145,price:220,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-10.091017,0.142857,-8.8805],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[-9.541017,0.142857,-10.2305],receiverOffset:[0,0,-1.35],receiver:[-10.091017,0.142857,-10.2305],surveySourceMount:'flank',surveyClearanceM:.55}},
  ]},
  sentri:{mountId:'retrofit-sentri-port',massKg:105,price:280,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-10.872005,-0.215457,5.286243],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[-10.322005,-0.215457,3.936243],receiverOffset:[0,0,-1.35],receiver:[-10.872005,-0.215457,3.936243],surveySourceMount:'keel',surveyClearanceM:.55}},
  ]},
  frazi:{mountId:'retrofit-frazi-port',massKg:120,price:340,options:[
    {id:'rack',group:'secondary',socket:'rack',size:1,offset:[-4.650609,2.944171,-5.755],fitMarker:'frame-rack',support:{kind:'twin-strut-bridge',hullContact:[-3.850609,2.944171,-7.105],receiverOffset:[0,0,-1.35],receiver:[-4.650609,2.944171,-7.105],surveySourceMount:'rack',surveyClearanceM:.8}},
  ]},
  flyer:{mountId:'retrofit-flyer-port',massKg:95,price:210,options:[
    {id:'rack',group:'secondary',socket:'rack',size:1,offset:[-6.83967,1.387869,-2.738],fitMarker:'frame-rack',support:{kind:'twin-strut-bridge',hullContact:[-6.03967,1.387869,-4.088],receiverOffset:[0,0,-1.0],receiver:[-6.83967,1.387869,-3.738],surveySourceMount:'rack',surveyClearanceM:.8}},
  ]},
  sky_serpent:{mountId:'retrofit-sky-serpent-port',massKg:115,price:390,options:[
    {id:'rack',group:'secondary',socket:'rack',size:1,offset:[-5.55,-0.886086,-.09],fitMarker:'frame-rack',support:{kind:'twin-strut-bridge',hullContact:[-4.75,-0.886086,-1.44],receiverOffset:[0,0,-1.35],receiver:[-5.55,-0.886086,-1.44],surveySourceMount:'rack',surveyClearanceM:.8}},
  ]},
  nial:{mountId:'retrofit-nial-port',massKg:135,price:520,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[7.45,-2.654066,-3.153],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[5.263727,-2.654066,-4.503],receiverOffset:[0,0,-1.35],receiver:[7.45,-2.654066,-4.503],surveySourceMount:'keel',surveyClearanceM:2.186273}},
  ]},
  aurora:{mountId:'retrofit-aurora-port',massKg:115,price:320,options:[
    {id:'rack',group:'secondary',socket:'rack',size:1,offset:[-2.098548,.777143,-2.22305],fitMarker:'frame-rack',support:{kind:'twin-strut-bridge',hullContact:[-.498548,.777143,-3.57305],receiverOffset:[0,0,-1.35],receiver:[-2.098548,.777143,-3.57305],surveySourceMount:'rack',surveyClearanceM:1.6}},
  ]},
  lantern:{mountId:'retrofit-lantern-port',massKg:90,price:240,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[3.628049,-.857143,-7.19025],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[3.078049,-.857143,-8.54025],receiverOffset:[0,0,-1.35],receiver:[3.628049,-.857143,-8.54025],surveySourceMount:'flank',surveyClearanceM:.55}},
  ]},
  gantry:{mountId:'retrofit-gantry-port',massKg:180,price:310,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[6.49,-.104286,-3.948],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[5.94,-.104286,-5.298],receiverOffset:[0,0,-1.35],receiver:[6.49,-.104286,-5.298],surveySourceMount:'flank',surveyClearanceM:.55}},
  ]},
  swift:{mountId:'retrofit-swift-port',massKg:70,price:230,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-3.997683,.226771,-5.584],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[-3.447683,.226771,-6.934],receiverOffset:[0,0,-1.35],receiver:[-3.997683,.226771,-6.934],surveySourceMount:'flank',surveyClearanceM:.55}},
  ]},
  // Caravan: a ventral frame under the forward spine segment, between the cargo-box pairs (caravan.mjs frame).
  caravan:{mountId:'retrofit-caravan-ventral',massKg:320,price:520,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[0,-4.51,6.314],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[0,-2.87,4.964],receiverOffset:[0,0,-1.35],receiver:[0,-4.51,4.964],surveySourceMount:'dorsal-turret',surveyClearanceM:1.64}},
  ]},
  // Techno-mage transport: a port frame under the wing root. Sun-Hawk: a port frame under the forward hull, ahead of the wing.
  technomage:{mountId:'retrofit-technomage-port',massKg:90,price:420,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-4.6,-1.6,4.35],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[-3.1,-1.6,3],receiverOffset:[0,0,-1.35],receiver:[-4.6,-1.6,3]}},
  ]},
  'sun-hawk':{mountId:'retrofit-sun-hawk-port',massKg:300,price:640,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-6.4,-4.4,33.35],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[-4.4,-3.6,32],receiverOffset:[0,0,-1.35],receiver:[-6.4,-4.4,32]}},
  ]},
  'white-star':{mountId:'retrofit-white-star-port',massKg:450,price:1250,options:[
    {id:'gun',group:'secondary',socket:'gun',size:1,offset:[-15.221222,-.450731,1.35],fitMarker:'frame',support:{kind:'twin-strut-bridge',hullContact:[-14.421222,-.450731,0],receiverOffset:[0,0,-1.35],receiver:[-15.221222,-.450731,0],surveySourceMount:'port-forward',surveyClearanceM:.8}},
  ]},
};
// Retrofit position classes (owner decision 2026-11-28): small ships get 1 paid position, medium 2, capital 4,
// cargo vessels 4. Every position takes any weapon; only fitting mass limits what is fitted. Position 1 is the
// authored frame above; later positions are derived below by mirroring it across the hull axis and, for the
// third and fourth, stepping aft. The class table is the single source for the position count.
export const retrofitClass={
  swift:'small',kestrel:'small',sentri:'small',frazi:'small',nial:'small',flyer:'small',sky_serpent:'small',aurora:'small',
  meridian:'small',technomage:'small', // a shuttle and a transport are small ships (owner: the Meridian has only the left-front position)
  lantern:'medium','sun-hawk':'medium', // frigate-sized hulls
  'white-star':'capital',
  frontier:'cargo',gantry:'cargo',caravan:'cargo',
};
export const retrofitPositionCounts={small:1,medium:2,capital:4,cargo:4};
const maxRetrofitPositions=4;
// Kept for older callers: small hulls are 'small', everything else 'large'.
export const retrofitSizeClass=Object.fromEntries(Object.entries(retrofitClass).map(([hull,cls])=>[hull,cls==='small'?'small':cls==='medium'?'medium':'large']));
// Aft step (m) between the first and the second pair, and the aft shift of the mirrored second position when
// the stock mounts would sit within a few metres of its mirror image. Chosen from each hull's mount spread.
const positionSteps={meridian:{mirrorDz:-4},lantern:{mirrorDz:-3},technomage:{mirrorDz:0},
  'white-star':{pairDz:-9},'sun-hawk':{pairDz:-14},frontier:{pairDz:-5.5},gantry:{pairDz:-7},caravan:{pairDz:-22}};
const mirrorX=v=>[-v[0],v[1],v[2]];
function shiftedPosition(source,{mirror,dz}){
  const move=v=>{const m=mirror?mirrorX(v):[...v];m[2]+=dz;return m;};
  const support=source.support&&{...source.support,hullContact:move(source.support.hullContact),receiver:move(source.support.receiver),receiverOffset:[...source.support.receiverOffset]};
  return {offset:move(source.offset),...(support&&{support})};
}
for(const [hullId,record] of Object.entries(retrofitCatalog)){
  const count=retrofitPositionCounts[retrofitClass[hullId]],source=record.options[0],steps=positionSteps[hullId]??{};
  // A hull whose frame sits on the centre line steps aft instead of mirroring.
  const layout=Math.abs(source.offset[0])<.5?[1,2,3].map(k=>({mirror:false,dz:k*(steps.pairDz??-12)})):
    [{mirror:true,dz:steps.mirrorDz??0},{mirror:false,dz:steps.pairDz??0},{mirror:true,dz:steps.pairDz??0}];
  for(let index=2;index<=count;index++){
    const spot=layout[index-2];
    record.options.push({...source,...shiftedPosition(source,spot),id:'gun-'+index,mountId:record.mountId.replace(/-(port|ventral)$/,'')+'-'+index,
      group:'secondary',socket:'gun',size:1,fitMarker:'frame',position:index,legacy:false});
  }
  // Translate the whole retrofit with its hull contact. Purchased equipment
  // keeps its own length and the surveyed clearance above the surface.
  const factor=hullSpatialScale(hullId);
  if(factor!==1)for(const option of record.options){
    const anchor=option.support?.hullContact??option.offset;
    const translate=point=>point.map((v,i)=>v+anchor[i]*(factor-1));
    option.offset=translate(option.offset);
    if(option.support)option.support={...option.support,hullContact:translate(anchor),receiver:translate(option.support.receiver)};
  }
}
const retrofitMountIds=new Set();
// Static mesh review of the primary frame with the stocked size 1 primary gun
// (docs/reviews/evidence/fleet-retrofit-primary-spotcheck-20261125): Frontier, Gantry and Aurora
// intersect their thruster housings, so those three get no primary frame and stay unchanged.
const primaryFrameBlocked=new Set(['frontier','gantry','aurora']);
for(const [hullId,record] of Object.entries(retrofitCatalog)){
  // The Meridian and Technomage keep their original 'gun' frame as the offered one (saves and ids unchanged).
  const small=retrofitSizeClass[hullId]==='small'&&!primaryFrameBlocked.has(hullId)&&!['meridian','technomage'].includes(hullId);
  if(!record.options.some(option=>option.id==='primary-gun')&&!primaryFrameBlocked.has(hullId)){
    const source=record.options[0];
    const primary={...source,id:'primary-gun',group:'primary',socket:'gun',size:1,fitMarker:'frame-primary'};
    if(small)record.options.unshift(primary);else record.options.push(primary);
  }
  if(small)for(const option of record.options)if(option.group==='secondary')option.legacy=true;
  // Position 1 offers one frame; the older socket variants (rack, primary) stay resolvable for old records only.
  let offered=false;
  for(const option of record.options){
    option.position??=1;
    retrofitMountIds.add(option.mountId??record.mountId);
    if(option.position!==1)continue;
    if(!option.legacy&&!offered)offered=true;else option.legacy=true;
  }
}
// Frame markers appear in saved loadout IDs.
const retrofitFrameMarkers=['frame','frame-rack','frame-primary'];
const retrofitIds=new Set();
for(const [hullId,record] of Object.entries(retrofitCatalog)){
  const hull=equipment.hulls[hullId];
  check(!!hull&&typeof record.mountId==='string'&&record.mountId.startsWith('retrofit-'),'retrofit hull '+hullId);
  check(!retrofitIds.has(record.mountId)&&!hull.mounts.some(mount=>mount.id===record.mountId),'retrofit mount ID '+record.mountId);
  retrofitIds.add(record.mountId);
  check(Number.isFinite(record.massKg)&&record.massKg>0&&Number.isSafeInteger(record.price)&&record.price>0,'retrofit price/mass '+hullId);
  check(Array.isArray(record.options),'retrofit options '+hullId);
  const optionIds=new Set();
  for(const option of record.options){
    check(!optionIds.has(option.id)&&typeof option.id==='string','retrofit option ID '+hullId);
    optionIds.add(option.id);
    check(['primary','secondary'].includes(option.group)&&['gun','rack','torpedo','silo'].includes(option.socket)&&
      Number.isSafeInteger(option.size)&&option.size>0&&option.size<=hull.mounts.reduce((max,mount)=>Math.max(max,mount.size??0),0),
      'retrofit socket '+hullId+'/'+option.id);
    check(Array.isArray(option.offset)&&option.offset.length===3&&option.offset.every(Number.isFinite),'retrofit transform '+hullId+'/'+option.id);
    check(typeof option.fitMarker==='string'&&option.fitMarker.length>0,'retrofit marker '+hullId+'/'+option.id);
    if(option.support){
      const support=option.support;
      check(support.kind==='twin-strut-bridge'&&Array.isArray(support.hullContact)&&support.hullContact.length===3&&
        support.hullContact.every(Number.isFinite)&&Array.isArray(support.receiver)&&support.receiver.length===3&&
        support.receiver.every(Number.isFinite)&&Array.isArray(support.receiverOffset)&&support.receiverOffset.length===3&&
        support.receiverOffset.every(Number.isFinite),'retrofit support anchors '+hullId+'/'+option.id);
      check(support.receiver.every((value,index)=>Math.abs(value-option.offset[index]-support.receiverOffset[index])<.002),
        'retrofit receiver transform '+hullId+'/'+option.id);
    }
  }
}
function retrofitDefinition(hullId,option,installedOutfit){
  const row=retrofitCatalog[hullId];if(!row||!option)return;
  if(retrofitFrameMarkers.includes(installedOutfit)){
    if(installedOutfit!==option.fitMarker)return;
  }else{
    const outfit=fitCatalog.get(installedOutfit);
    if(!outfit?.weapon)return; // the retrofit is one more weapon mount: any weapon fits
  }
  return {...row,...option,optionId:option.id};
}
export function retrofitOptions(hullId){
  const row=retrofitCatalog[hullId];if(!row)return [];
  return row.options.map(choice=>({...row,...choice,offset:[...choice.offset]}));
}
// Frames a player may buy now. retrofitOptions also returns legacy frames so saved ships still resolve.
export function retrofitOffers(hullId){return retrofitOptions(hullId).filter(option=>!option.legacy);}
export function retrofitOffer(hullId){return retrofitOffers(hullId)[0];}
/** For per-tick and view code: never undefined for a pilot with a known base fit. A fit that disagrees with its retrofit record falls back to the base ship, so one bad seat cannot crash the host. */
export function resolvePilotLoadoutSafe(pilot){
  return resolvePilotLoadout(pilot)??(pilot?.loadoutId?describePilotFit(pilot,baseLoadoutId(pilot.loadoutId)):undefined);
}
export function resolvePilotLoadout(pilot){
  if(!pilot?.loadoutId)return;
  const id=pilot.loadoutId,record=pilot.account?.activeRetrofit;
  if(!record)return describePilotFit(pilot,baseLoadoutId(id));
  if(record.version!==1||record.shipId!==pilot.account?.activeShipId||record.hullId!==pilot.hullId||record.fitId!==id)return;
  const fit=describePilotFit(pilot);
  const positions=retrofitRecordPositions(record,pilot.account);
  if(!fit||fit.hullId!==pilot.hullId||fit.retrofitMounts?.length!==positions.length)return;
  const entries=id.slice(id.indexOf('@')+1).split(',');
  let ammoMassKg=0;
  for(const position of positions){
    const option=retrofitOptions(record.hullId).find(entry=>entry.id===position.optionId&&entry.mountId===position.mountId);
    const item=position.itemId&&pilot.account?.items?.find(row=>row.id===position.itemId);
    const binding=pilot.account?.hardwareMounts?.[position.mountId];
    const mounted=fit.retrofitMounts.find(r=>r.mountId===position.mountId);
    if(!option||!mounted||mounted.group!==option.group||mounted.socket!==option.socket||mounted.size!==option.size)return;
    const ext=entries.find(entry=>entry.startsWith(position.mountId+'='));
    const marker=position.itemId?item?.outfitId:option.fitMarker;
    if(!marker||ext!==position.mountId+'='+position.optionId+':'+marker)return;
    if(position.itemId){
      if(!item||item.template!=='hardware'||item.category!=='weapon'||binding?.itemId!==item.id||
        !fit.installed.some(row=>row.mountId===position.mountId&&row.id===item.outfitId))return;
    }else if(binding)return;
    const retrofitWeapon=[...fit.weaponGroups.primary,...fit.weaponGroups.secondary].find(weapon=>weapon.mountId===position.mountId);
    const loaded=retrofitWeapon?.ammo ? pilot.mountAmmo?.[position.mountId]??0 : 0;
    ammoMassKg+=loaded*(equipment.ammunition[retrofitWeapon?.ammo]?.massKg??0);
  }
  if(!ammoMassKg)return fit;
  const massKg=fit.massKg+ammoMassKg;
  const drive={...fit.drive,loadedMassKg:fit.hull.dryMassKg+massKg};
  const ratio=hullHandlingScale({hullId:fit.hullId},drive.loadedMassKg)/hullHandlingScale({hullId:fit.hullId},fit.drive.loadedMassKg);
  drive.turnScale*=ratio;drive.rollScale*=ratio;
  return {...fit,massKg,drive};
}
function cacheFit(fit,key){
  if(customFits.size>=customFitCacheLimit)customFits.delete(customFits.keys().next().value);
  customFits.set(key,fit);
  return fit;
}
// Purchases use a fixed, validated catalog; the client never supplies a price.
function validateShipSale(sale){
  const fit=describeLoadout(sale.loadoutId);
  check(fit && fit.hullId===sale.hullId && Number.isSafeInteger(sale.price) && (sale.commissionOnly?sale.price===0:sale.price>0),'invalid ship sale');
  return {...sale,name:fit.hull.name,cargoCrates:fit.hull.cargoCrates};
}
export const shipSales=equipment.shipSales.map(validateShipSale);
const fleetSale=hullId=>({hullId,loadoutId:prizeLoadoutId(hullId),price:prizeValue(hullId)});
export const navalShipSales=navalDealers.flatMap(dealer=>dealer.hulls.flatMap(([level,minStanding,...hulls])=>hulls.map(hullId=>
  validateShipSale({...fleetSale(hullId),naval:true,ports:[dealer.portId],vendor:dealer.vendor,level,faction:dealer.faction,minStanding}))));
export const yardShipSales=[...shipSales,...navalShipSales];
const publicSaleHulls=new Set(yardShipSales.map(s=>s.hullId));
check(publicSaleHulls.size===yardShipSales.length,'duplicate ship sale');
export const testShipSales=[...yardShipSales,...Object.keys(playerFleetHulls).filter(id=>!publicSaleHulls.has(id)).map(id=>validateShipSale(fleetSale(id)))];

/** Shop fits use stable IDs so room snapshots and old saves need no extra resolver. */
export function replacementFit(current, outfitId,mountId) {
  return replacementPreview(current,outfitId,false,mountId).fit;
}

export function replacementPreview(current,outfitId,includeProjection=true,mountId) {
  const base=index.get(current?.baseFitId || current?.id);
  const original=base?.fit.find(item=>item.outfit===outfitId);
  const outfit=fitCatalog.get(outfitId) ?? (original && {
    ...equipment.outfits[outfitId],group:original.trigger,category:equipment.outfits[outfitId].shield?'shield':undefined,
  });
  if(!base || !outfit) return {limits:['Unknown outfit or ship configuration.']};
  // A weapon's own kind picks its trigger; the mount only supplies the place and the muzzle (owner decision 2026-11-27).
  const trigger=outfit.weapon ? weaponTrigger(outfit) : undefined;
  const slot=outfit.weapon ? trigger : outfit.category;
  const isExtraMount=item=>!!current.hull.mounts.find(m=>m.id===item.mount)?.extra;
  // With no mount named, a weapon takes an empty head mount (the one whose stock trigger matches first), else replaces the head mount holding a weapon of its trigger (owner 2026-11-28).
  if(mountId===undefined && outfit.weapon){
    const heads=current.hull.mounts.filter(m=>!m.extra&&isWeaponMount(m));
    const empty=m=>!current.fit.some(item=>item.mount===m.id);
    mountId=(heads.find(m=>empty(m)&&m.group===trigger)??heads.find(empty)??
      heads.find(m=>current.fit.some(item=>item.mount===m.id&&item.trigger===trigger)))?.id;
    if(mountId===undefined)return {limits:['Every weapon mount is in use. Choose the mount to refit.']};
  }
  const selected=mountId===undefined?undefined:current.hull.mounts.find(m=>m.id===mountId);
  if(mountId!==undefined){
    if(outfit.weapon&&!isWeaponMount(selected))return {limits:['Weapons fit weapon mounts only.']};
    if(!outfit.weapon&&(outfit.category!=='reactor'||selected?.socket!=='reactor'))return {limits:[
      mountId===auxiliaryReactorSlot?'Requires an auxiliary reactor bay and a reactor upgrade.':'This outfit cannot be fitted to the selected mount.',
    ]};
    if(mountId===auxiliaryReactorSlot&&!isReactorUpgrade(outfit))return {limits:['The auxiliary reactor bay requires a reactor upgrade.']};
  }
  const target=selected?current.fit.find(item=>item.mount===mountId):current.fit.find(item=>slot==='shield' ? equipment.outfits[item.outfit].shield : item.mount===slot);
  if(target?.outfit===outfitId)return {installed:true,limits:[]};
  if(!target && !selected && !current.hull.mounts.some(m=>m.id===slot))return {limits:['Requires '+slot+' mount ('+outfit.socket+', size '+outfit.size+'). This hull has none.']};
  const retrofitMount=!!current.retrofitMounts?.some(r=>r.mountId===mountId);
  const weaponItem=item=>{
    const {rounds:_r,massRounds:_m,...rest}=item;
    const ammo=trigger==='secondary';
    return {...rest,outfit:outfitId,trigger,...(ammo&&{rounds:retrofitMount?(outfit.magazine??0):Math.min(original?.rounds ?? outfit.magazine ?? 0,outfit.magazine ?? 0),...(retrofitMount&&{massRounds:0})})};
  };
  const mounts=target?current.fit.map(item=>item===target?(outfit.weapon?weaponItem(item):{...item,outfit:outfitId}):item):
    [...current.fit,{mount:mountId ?? slot,outfit:outfitId,...(outfit.weapon && {trigger,rounds:outfit.magazine ?? 0,...(retrofitMount&&{massRounds:0})})}];
  const id=fitId(base,mounts,current.retrofitMounts),fit=describeLoadout(id,current.capacityRanks),limits=[];
  if(fit || !includeProjection)return {fit,limits};
  const projected=evaluateFit({...base,id,capacityRanks:current.capacityRanks,fit:mounts,...(current.retrofitMounts&&{retrofitMounts:current.retrofitMounts})},limits);
  if(!limits.length)limits.push('This configuration cannot be installed on the active hull.');
  return {projected,limits};
}

export function removeSystemFit(current,category) {
  const base=index.get(current?.baseFitId || current?.id);
  if(!base || !systemSlots.includes(category) || !current.fit.some(item=>item.mount===category))return;
  return describeLoadout(fitId(base,current.fit.filter(item=>item.mount!==category),current.retrofitMounts),current.capacityRanks);
}

export function restoreHardwareMount(current,binding) {
  return restoreHardwarePreview(current,binding).fit;
}
// What returning the item bound to this mount would do: the restored fit when it is legal, otherwise
// the reasons (for example the factory gun that comes back is heavier than the fitting mass allows).
export function restoreHardwarePreview(current,binding) {
  if(current?.retrofitMounts?.some(r=>r.mountId===binding.mount)){
    // Empty only this position in the CURRENT fit id. The fit recorded when the weapon was mounted is stale once other
    // positions were bought or fitted afterwards (owner crash 2026-11-28), so it is only a fallback.
    const mountId=binding.mount,at=typeof current.id==='string'?current.id.indexOf('@'):-1;
    let fit;
    if(at>=0){
      const entries=current.id.slice(at+1).split(',').map(entry=>{
        if(entry.split('=')[0]!==mountId)return entry;
        const optionId=entry.slice(mountId.length+1).split(':')[0];
        const option=retrofitOptions(current.hullId).find(o=>o.id===optionId&&o.mountId===mountId);
        return option?mountId+'='+optionId+':'+option.fitMarker:entry;
      });
      const next=describeLoadout(current.id.slice(0,at+1)+entries.join(','),current.capacityRanks);
      if(next?.retrofitMounts?.length===current.retrofitMounts.length)fit=next;
    }
    if(!fit){const previousFit=describeLoadout(binding.previousFitId,current.capacityRanks);fit=previousFit?.retrofitMount?previousFit:undefined;}
    return {fit,limits:fit?[]:['The ship fit recorded before this weapon was mounted can no longer be restored.']};
  }
  const base=index.get(current.baseFitId || current.id);
  // An unfitted weapon or auxiliary reactor leaves its slot empty. Removing mass can never overload the fit.
  const fitted=current.fit.find(m=>m.mount===binding.mount);
  if(base && fitted && (binding.mount===auxiliaryReactorSlot||equipment.outfits[fitted.outfit]?.weapon)){
    const mounts=current.fit.filter(m=>m!==fitted);
    const id=fitId(base,mounts,current.retrofitMounts),fit=describeLoadout(id,current.capacityRanks);
    return fit ? {fit,limits:[],emptied:true,removedOutfitId:fitted.outfit} : {limits:['The unfitted ship configuration is not valid.']};
  }
  // A historical fit may predate a refund. Only read its component here,
  // then validate the replacement against the pilot's current allowance.
  const previous=describeLoadout(binding.previousFitId,{'mass-1':5})?.fit.find(m=>m.mount===binding.mount);
  if(!base || (previous?.outfit??undefined)!==binding.previousOutfitId)return {limits:['The ship fit recorded before this item was mounted can no longer be restored.']};
  const mounts=current.fit.flatMap(m=>m.mount===binding.mount ? (previous?[previous]:[]) : [m]);
  const id=fitId(base,mounts,current.retrofitMounts),fit=describeLoadout(id,current.capacityRanks);
  const restored=previous&&equipment.outfits[previous.outfit]?.name;
  if(fit)return {fit,limits:[],restored};
  const limits=[];
  try{evaluateFit({...base,id,capacityRanks:current.capacityRanks,fit:mounts,...(current.retrofitMounts&&{retrofitMounts:current.retrofitMounts})},limits);}catch{}
  if(!limits.length)limits.push('The restored ship fit is not valid.');
  return {limits,restored};
}
/** The fit with the hull's own factory weapon back on an empty mount: {fit, outfitId}, or undefined when the mount is taken, was issued empty or the fit is not legal. */
export function factoryWeaponFit(current,mountId){
  const base=index.get(current?.baseFitId||current?.id),stock=base?.fit.find(item=>item.mount===mountId);
  if(!stock||!equipment.outfits[stock.outfit]?.weapon||current.fit.some(item=>item.mount===mountId))return;
  const fit=describeLoadout(fitId(base,[...current.fit,stock],current.retrofitMounts),current.capacityRanks);
  return fit&&{fit,outfitId:stock.outfit};
}
export function retrofitLoadoutId(currentId,outfitId='frame',optionId='gun',mountId='retrofit-port'){
  const at=currentId.indexOf('@'),base=at<0?currentId:currentId.slice(0,at),entries=at<0?[]:currentId.slice(at+1).split(',').filter(v=>!retrofitMountId(v.split('=')[0]));
  entries.push(mountId+'='+optionId+':'+outfitId);
  return base+'@'+entries.join(',');
}
// Every position's frame entry stays; only the one being re-bought is replaced.
export function addRetrofitLoadoutId(currentId,outfitId,optionId,mountId){
  const at=currentId.indexOf('@'),base=at<0?currentId:currentId.slice(0,at),entries=at<0?[]:currentId.slice(at+1).split(',').filter(v=>v.split('=')[0]!==mountId);
  entries.push(mountId+'='+optionId+':'+outfitId);
  return base+'@'+entries.join(',');
}
export function baseLoadoutId(currentId){
  if(typeof currentId!=='string')return currentId;
  const at=currentId.indexOf('@');if(at<0)return currentId;
  const base=currentId.slice(0,at),entries=currentId.slice(at+1).split(',').filter(entry=>!retrofitMountId(entry.split('=')[0]));
  return entries.length?base+'@'+entries.join(','):base;
}
function fitId(base,mounts,retrofit) {
  const extra=base.hull.mounts.filter(m=>m.extra).flatMap(m=>{
    const item=mounts.find(item=>item.mount===m.id),stock=base.fit.find(stock=>stock.mount===m.id);
    if(!item)return stock?[m.id+'=-']:[]; // a factory-fitted mount left empty
    return item.outfit!==stock?.outfit?[m.id+'='+item.outfit]:[];
  });
  const retrofits=[].concat(retrofit??[]);
  for(const position of retrofits){
    const installed=mounts.find(item=>item.mount===position.mountId);
    extra.push(position.mountId+'='+position.optionId+':'+(installed?.outfit ?? position.fitMarker ?? 'frame'));
  }
  if(extra.length){
    const isExtra=id=>!!base.hull.mounts.find(m=>m.id===id)?.extra;
    const fixed=[...mounts.filter(item=>!retrofits.some(r=>r.mountId===item.mount)&&!isExtra(item.mount)),...base.fit.filter(stock=>isExtra(stock.mount))];
    return fitId(base,fixed,undefined)+'@'+extra.join(',');
  }
  // The head mounts are the hull's first primary and first secondary mount; the weapon in either may use either trigger.
  // '-' marks a head mount with nothing fitted (the factory gun was unfitted).
  const headOf=group=>base.hull.mounts.find(m=>!m.extra&&isWeaponMount(m)&&m.group===group)?.id;
  const primary=mounts.find(item=>item.mount===headOf('primary'))?.outfit ?? '-';
  const screen=mounts.find(item=>equipment.outfits[item.outfit].shield)?.outfit ?? '';
  const secondary=mounts.find(item=>item.mount===headOf('secondary'))?.outfit ?? '-';
  const baseSecondary=base.fit.find(item=>item.mount===headOf('secondary'))?.outfit ?? '-';
  // A system slot still holding the hull's own part is not encoded, so ids of unmodified ships are unchanged.
  const systemIds=systemSlots.map(slot=>{const outfit=mounts.find(item=>item.mount===slot)?.outfit ?? '';return outfit===base.fit.find(stock=>stock.mount===slot)?.outfit?'':outfit;});
  const mage=mounts.find(m=>m.mount==='mage-utility')?.outfit;
  const trailing=trailingSystemSlots.map(slot=>{const outfit=mounts.find(m=>m.mount===slot)?.outfit ?? '';return outfit===base.fit.find(stock=>stock.mount===slot)?.outfit?'':outfit;});
  const extended=[secondary===baseSecondary?'':secondary,...systemIds,mage===base.fit.find(m=>m.mount==='mage-utility')?.outfit?'':(mage??''),...trailing];
  while(extended.length && !extended.at(-1))extended.pop();
  const unchanged=mounts.length===base.fit.length && mounts.every(item=>base.fit.some(stock=>stock.mount===item.mount && stock.outfit===item.outfit));
  return unchanged?base.id:[base.id,primary,screen,...extended].join('~');
}

function retrofitMountId(id){return retrofitMountIds.has(id);}
/**
 * A saved fit id can name a mount that no longer exists (for example an extra mount removed from a hull design).
 * Returns the id without those entries and the removed mount ids; unchanged when the id already resolves or
 * cannot be repaired. The caller returns any weapon bound to a removed mount to the ship locker.
 */
export function repairRemovedMounts(loadoutId,ranks){
  const unchanged={loadoutId,removed:[]};
  if(typeof loadoutId!=='string'||describeLoadout(loadoutId,ranks))return unchanged;
  const at=loadoutId.indexOf('@'),base=at<0?undefined:describeLoadout(loadoutId.slice(0,at),ranks);
  if(!base)return unchanged;
  const kept=[],removed=[];
  for(const entry of loadoutId.slice(at+1).split(',')){
    const mountId=entry.split('=')[0];
    if(base.hull.mounts.some(m=>m.extra&&m.id===mountId)||retrofitMountId(mountId))kept.push(entry);else removed.push(mountId);
  }
  const repaired=kept.length?loadoutId.slice(0,at)+'@'+kept.join(','):loadoutId.slice(0,at);
  return removed.length&&describeLoadout(repaired,ranks)?{loadoutId:repaired,removed}:unchanged;
}
/**
 * The nav launcher mount was retired (owner 2026-12-05): the beacon launcher fits the scanner slot. A saved fit id from before names
 * the launcher in a 13th, trailing part. Returns the id without that part and the launcher's outfit id. When the hull has no scanner
 * (none is built with one) and the id names none, the launcher moves into the scanner slot (`toScanner`); otherwise it is dropped from
 * the id and the caller returns it to the ship locker. Unchanged when the id has no launcher or the result would not resolve.
 */
export function retireNavMountId(loadoutId,ranks){
  const unchanged={loadoutId,launcherId:'',toScanner:false};
  if(typeof loadoutId!=='string' || describeLoadout(loadoutId,ranks))return unchanged;
  const at=loadoutId.indexOf('@'),head=at<0?loadoutId:loadoutId.slice(0,at),tail=at<0?'':loadoutId.slice(at);
  const parts=head.split('~');
  // Historical layout: four head fields, six system fields, the mage tool and the original hold field.
  const navAt=12;
  const launcherId=parts[navAt];
  if(parts.length!==navAt+1 || !launcherId || !index.get(parts[0]))return unchanged;
  const scannerAt=4+systemSlots.indexOf('scanner');
  const free=!parts[scannerAt] && !index.get(parts[0]).fit.some(item=>item.mount==='scanner');
  const keep=parts.slice(0,navAt);
  if(free)keep[scannerAt]=launcherId;
  while(keep.length>4 && !keep.at(-1))keep.pop();
  const repaired=keep.join('~')+tail;
  if(!describeLoadout(repaired,ranks))return unchanged;
  return {loadoutId:repaired,launcherId,toScanner:free};
}
/** The record's positions in purchase order: position 1 is the record itself, the rest are in `more`. */
export function retrofitRecordPositions(record,account){
  if(!record)return [];
  return [{mountId:record.mountId,optionId:record.optionId,itemId:record.itemId??null},
    ...(record.more??[]).map(p=>({mountId:p.mountId,optionId:p.optionId,itemId:account?.hardwareMounts?.[p.mountId]?.itemId??null}))];
}
export function isRetrofitMountId(id){return retrofitMountId(id);}
export function hasRetrofitLoadoutMarker(id){
  if(typeof id!=='string')return false;
  const at=id.indexOf('@');return at>=0&&id.slice(at+1).split(',').some(entry=>retrofitMountId(entry.split('=')[0]));
}




