// Player and pilot weapon firing: triggers, racks, bursts, beams and locks (split from flight-combat.mjs, code moved unchanged).
import {serviceCounters} from './pilot-record.mjs';
import {lootStat} from './loot-items.mjs';
import {capacitorRechargeRate} from './outfit-performance.mjs';
import {eliteFire,eliteBeamContinuing,prepareEliteWeapons} from './elite-weapon-runtime.mjs';
import {eliteAuxEnergy,eliteAuxOnRelease} from './elite-utility-traits.mjs';
import {eliteSystemEnergyDischarge,eliteSystemCapacitorFactor} from './elite-system-traits.mjs';
import {admittedTargets} from './space-law.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {mountControl} from './mount-controls.mjs';
import {cruiserBatteries} from './fleet-player-weapon-balance.mjs';
import {missileLaunchState,advanceMissileRecovery} from './missile-recovery.mjs';
import {activeSecondaryId,secondaryManual,secondaryType} from './secondary-select.mjs';
import * as traits from './unique-weapon-traits.mjs';
import {traitCapacitorFactor} from './unique-traits.mjs';
import {length,between,dot,unit,launchFrame,cycleSeconds} from './combat-math.mjs';
import {combatCandidates,convergedDirection,launchSustainedBeam,sustainedBeamStep,launchInheriting,fireBeamPulse} from './combat-strike.mjs';
import {interceptReserve,trackingDirection} from './point-defense.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {lockCapOf} from './lock-cap.mjs';
import {windAccelerator} from './accelerator-rating.mjs';
import {usesCenterSight,swivels} from './fixed-weapon-sight.mjs';
export {windAccelerator};
import {applyPilotTrainingWeapon,derivePilotTrainingEffects,pilotTrainingWeaponKind} from './pilot-training.mjs';
import {pilotCapacitorMax,transferHoldsFire} from './pilot-training-power.mjs';
import {surgeFactor} from './power-surge.mjs';
import {advancePrimaryCadence,fireForwardWeapons} from './primary-fire-order.mjs';
import {craftParts,partOut,partSpot} from './capital-parts.mjs';

// A guided round locked on the selected ship steers for the part its pilot chose (capital-parts.mjs).
function chosenSpot(pilot,lock){
  const kind=pilot.input.targetPart;
  if(!kind||!lock||pilot.input.pdTarget!=='traffic:'+lock.id||!craftParts(lock)||partOut(lock,kind))return {};
  const aimSpot=partSpot(lock,kind,pilot);
  return aimSpot?{aimSpot:[...aimSpot]}:{};
}

// Recharge and cooldowns use the same rules in normal space and hyperspace.
export function rechargeWeapons(pilot,dt) {
  const extraControls=Object.values(pilot.weaponControls ?? {});
  const charged=pilot.chargeProgress>=1 || extraControls.some(s=>s.chargeProgress>=1);
  if(!charged || !pilot.input.kinetic){
    const fittedRate=capacitorRechargeRate(pilot.weaponPower,pilot.capacitorRechargeScale);
    const recharge=fittedRate*surgeFactor(pilot,'weapons')*(1+lootStat(pilot,'capacitor'))*traitCapacitorFactor(pilot)*eliteSystemCapacitorFactor(pilot);
    pilot.capacitor=Math.min(pilotCapacitorMax(pilot),pilot.capacitor+recharge*dt);
  }
  pilot.energyCooldown = Math.max(0, pilot.energyCooldown - dt);
  pilot.kineticCooldown = Math.max(0, pilot.kineticCooldown - dt);
  for(const state of extraControls)state.cooldown=Math.max(0,state.cooldown-dt);
  advancePrimaryCadence(pilot,dt);
  advanceMissileRecovery(pilot,dt);
}

function trainedWeapon(pilot,base){
  const ranks=pilot.account?.training?.ranks,kind=pilotTrainingWeaponKind(base);
  if(!ranks || !Object.keys(ranks).length)return base;
  const context={kind,energyWeapon:base.energyCost>0,chargeRatio:pilot.capacitor/pilotCapacitorMax(pilot)};
  const result=applyPilotTrainingWeapon(base,ranks,context),effects=derivePilotTrainingEffects(ranks,context);
  const recovery=kind==='beam'?effects.beamFalloffRecovery:0;
  // Close assault is evaluated at impact, using the firing pilot's rank.
  const close=['pulse','kinetic'].includes(kind)?derivePilotTrainingEffects(ranks,{rangeRatio:0}).closeDamage:0;
  if(recovery||close)result.trainingDamage={recovery,close};
  return result;
}
function shotTrainingProfile(base,weapon){
  const profile={};
  for(const key of ['range','fullRange','falloffRange','turnRate','trainingDamage'])if(weapon[key]!==base[key] && weapon[key]!==undefined)profile[key]=weapon[key];
  return Object.keys(profile).length?profile:undefined;
}
export function advanceSustainedBeam(world,shot,base,dt){
  if(shot.held){
    // A held beam (the player's White Star) lives while the trigger renews it each tick, and for at least its
    // minimum burn. fireWeapon sets `holding`; release, or a dry capacitor, leaves it unset and the beam ends.
    if(!shot.holding && shot.age>=shot.holdMin-1e-9)return false;
    shot.holding=false;
    shot.life=shot.span;
  }
  if(!sustainedBeamStep(world,shot,base,dt))return false;
  shot.age+=dt;shot.life-=dt;
  return shot.life>1e-9;
}
export function findLock(world,from,axis,weapon,licenses,cap=Infinity) {
  let lock=null, highest=weapon.acquisitionCos;
  const reach=Math.min(weapon.range,cap);// hyperspace: the zone's shorter lock range (lock-cap.mjs)
  for (const target of combatCandidates(world,licenses)) {
    if(shroudMasked(target))continue;// a shrouded hull cannot be locked (mission-shroud.mjs)
    const delta=between(from,target), range=length(delta);
    const alignment=dot(unit(delta),axis);
    if (range<=reach && range>=weapon.armingRange && alignment>highest) {highest=alignment;lock=target;}
  }
  return lock;
}

export function updateSecondaryTrigger(world,pilot,dt) {
  const fit=resolvePilotLoadout(pilot);
  const active=activeSecondaryId(pilot,fit);
  const seq=missileLaunchState(pilot);
  seq.gate=Math.max(0,seq.gate-dt);
  // Several guided racks of the active type fire one missile at a time in rotation (owner 2026-11-29). Rails and other
  // secondaries keep firing together.
  const manual=secondaryManual(fit);
  const racks=manual.filter(w=>secondaryType(w)===active && w.ammo && w.primitive==='guided_projectile' && !w.chargeSeconds);
  const sequential=racks.length>1&&pilot.input.kinetic;
  if(!sequential || seq.type!==active)seq.warmTarget=null;
  seq.type=active;
  for(const weapon of manual){
    const control=mountControl(pilot,fit,weapon);
    // Only the active type fires. A put-away type winds nothing and keeps no lock.
    if(secondaryType(weapon)!==active){control.chargeProgress=0;control.chargeTripped=false;control.lockTarget=null;control.lockProgress=0;}
    else if(!(sequential&&racks.includes(weapon)))updateSecondaryMount(world,pilot,fit,weapon,control,dt);
  }
  if(sequential)fireRackSequence(world,pilot,fit,racks,seq,dt);
}

// One trigger, many racks: the next ready rack after the last one that fired builds its lock and launches; the others wait their turn.
// The shared recovery allows at most the cadence of two racks. Keep the full-cycle wait when a group runs down to one loaded rack.
function fireRackSequence(world,pilot,fit,racks,seq,dt){
  const from=Math.max(0,racks.findIndex(w=>w.mountId===seq.last)+1);
  const order=[...racks.slice(from),...racks.slice(0,from)];
  const ready=order.find(w=>{const c=mountControl(pilot,fit,w);return !(c.cooldown>0)&&c.ammo>=1;});
  for(const weapon of racks)if(weapon!==ready){const c=mountControl(pilot,fit,weapon);c.lockTarget=null;c.lockProgress=0;}
  if(!ready)return;
  const control=mountControl(pilot,fit,ready),before=control.ammo;
  // The lock belongs to the group: while the trigger stays down, the next rack inherits the lock of the one that just fired.
  // fireWeapon still drops it when the target is lost or changes.
  if(seq.warmTarget){control.lockTarget=seq.warmTarget;control.lockProgress=1;}
  fireWeapon(world,pilot,fit,ready,control,dt,seq.gate>0);
  if(control.ammo<before){
    seq.last=ready.mountId;seq.warmTarget=control.lockTarget;
    const loaded=racks.filter(w=>mountControl(pilot,fit,w).ammo>=1).length;
    seq.gate=loaded<2?control.cooldown:0;
  }
}

function updateSecondaryMount(world,pilot,fit,weapon,control,dt){
  if(!pilot.input.kinetic){
    if(weapon.chargeSeconds && control.chargeProgress>=1)fireWeapon(world,pilot,fit,weapon,control,dt);
    control.chargeProgress=0;
    control.chargeTripped=false;
    control.lockTarget=null;
    control.lockProgress=0;
    return;
  }
  if(!weapon.chargeSeconds){fireWeapon(world,pilot,fit,weapon,control,dt);return;}
  weapon=trainedWeapon(pilot,weapon);
  // Shield Transfer: no winding, holding or release while it flows.
  if(transferHoldsFire(pilot,weapon)){control.chargeProgress=0;return;}
  if(pilot.disabled || control.cooldown>0 || (weapon.ammo && control.ammo<1) || control.chargeTripped){control.chargeProgress=0;return;}
  const efficiency=1-lootStat(pilot,'regulator');
  const interception=interceptReserve(world,pilot);
  const reserve=(pilot.input.fire ? fit.weaponGroups.primary.reduce((sum,w)=>sum+w.energyCost,0)*efficiency : 0)+interception;
  if(weapon.signatureTrait && traits.instantCharge(world,pilot,weapon)){ // UNIQUE TRAIT HOOK: Quick follow-up winds the next charge at once
    const cost=weapon.energyCost*efficiency*(1-control.chargeProgress);
    if(control.chargeProgress<1 && pilot.capacitor-reserve>=cost){pilot.capacitor-=cost;control.chargeProgress=1;traits.spendInstantCharge(world,pilot);}
  }
  const windingTime=windAccelerator(pilot,weapon,efficiency*eliteAuxEnergy(world,pilot,weapon,{winding:true}),reserve,dt,control);
  if(control.chargeProgress<1)return;
  const heldSeconds=Math.max(0,dt-windingTime);
  const upkeep=weapon.holdEnergyPerSecond*efficiency*heldSeconds;
  // A hold that would dig into the turret's reserve releases the coils, which also restores recharge.
  if(pilot.capacitor-interception+1e-9<upkeep){control.chargeTripped=true;control.chargeProgress=0;}
  pilot.capacitor=Math.max(Math.min(pilot.capacitor,interception),pilot.capacitor-upkeep);
}

export function fireMount(world,pilot,group,dt) {
  const fit=resolvePilotLoadout(pilot);
  if(group==='primary'){
    fireForwardWeapons(pilot,fit,weapon=>fireWeapon(world,pilot,fit,weapon,mountControl(pilot,fit,weapon),dt));
    return;
  }
  const active=activeSecondaryId(pilot,fit);
  for(const weapon of fit.weaponGroups.secondary){
    if(!weapon.pointDefense && secondaryType(weapon)===active)fireWeapon(world,pilot,fit,weapon,mountControl(pilot,fit,weapon),dt);
  }
}

// Burst weapons (weapon.burstShots, the thread collimator) pay for the whole burst at the trigger and then
// loose the remaining shots every burstSeconds, each from the ship's aim at that moment.
export function stepBursts(world,pilot,dt){
  traits.stepTraits(world,pilot); // UNIQUE TRAIT HOOK: HUD status, expiring cues and marks
  if(pilot.disabled || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds){
    pilot.burstLeft=0;for(const state of Object.values(pilot.weaponControls ?? {}))state.burstLeft=0;
    return;
  }
  const fit=resolvePilotLoadout(pilot);
  prepareEliteWeapons(world,pilot,fit.weaponGroups);
  for(const base of [...fit.weaponGroups.primary,...fit.weaponGroups.secondary]){
    if(!(base.burstShots>1))continue;
    const control=mountControl(pilot,fit,base);
    if(!(control.burstLeft>0))continue;
    const weapon=trainedWeapon(pilot,{...base,damage:base.damage*(1+lootStat(pilot,'focus'))});
    control.burstTimer-=dt;
    while(control.burstLeft>0 && control.burstTimer<=1e-9){
      fireFixedBeamPulse(world,pilot,fit,weapon,launchFrame(pilot,weapon.offset),admittedTargets(world,pilot));
      control.burstLeft--;control.burstTimer+=base.burstSeconds;
    }
    if(!(control.burstLeft>0)){control.burstLeft=0;control.burstTimer=0;}
  }
}
// A held beam draws heldEnergyPerSecond while the trigger is down and stops on release or when the capacitor
// cannot pay the next tick. Running dry latches pilot.beamSpent until the trigger is let go (flight.mjs clears it).
function holdBeam(world,pilot,fit,base,weapon,control,dt){
  const rate=base.heldEnergyPerSecond*(1-lootStat(pilot,'regulator'))*eliteAuxEnergy(world,pilot,base)*(1-derivePilotTrainingEffects(pilot.account?.training?.ranks,{chargeRatio:pilot.capacitor/pilotCapacitorMax(pilot)}).energyCostReduction);
  const reserve=weapon.energyCost>0 ? interceptReserve(world,pilot) : 0;
  const live=world.shots.find(s=>s.held && s.ownerId===pilot.id && s.mountId===base.mountId &&
    s.ownerGeneration===(pilot.account.shipGeneration || 0));
  if(live){
    eliteBeamContinuing(world,pilot,weapon);
    const need=live.age<live.holdMin ? 0 : rate*dt;
    if(pilot.capacitor-reserve+1e-9>=need){pilot.capacitor=Math.max(0,pilot.capacitor-need);if(need>0)eliteSystemEnergyDischarge(world,pilot);live.holding=true;control.cooldown=base.heldRecoverySeconds;}
    else pilot.beamSpent=true;
    return;
  }
  const opening=rate*base.heldMinSeconds;
  if(pilot.beamSpent || control.cooldown>0 || pilot.capacitor<opening+reserve)return;
  pilot.capacitor-=opening;
  if(opening>0)eliteSystemEnergyDischarge(world,pilot);
  control.cooldown=base.heldRecoverySeconds;
  const elite=eliteFire(world,pilot,weapon);
  launchSustainedBeam(world,launchFrame(pilot,weapon.offset),pilot.id,elite.weapon,{muzzle:weapon.offset,sourceHullId:pilot.hullId,mountId:weapon.mountId,
    ownerGeneration:pilot.account.shipGeneration || 0,held:true,holding:true,holdMin:base.heldMinSeconds,centerSight:usesCenterSight(fit,pilot,base),
    trainingProfile:shotTrainingProfile(base,weapon),...elite.shot});
}

function fireFixedBeamPulse(world,pilot,fit,weapon,from,licenses){
  const direction=usesCenterSight(fit,pilot,weapon) && convergedDirection(world,pilot,from,weapon,licenses);
  fireBeamPulse(world,pilot,weapon,direction ? {...from,direction} : from,licenses,!!direction);
}

// A support gun leaves enough charge for one installed main-battery shot.
// The reserve follows refits and is released with the primary trigger.
function mainBatteryReserve(world,pilot,fit,base){
  if(!pilot.input.fire || (fit.hull.storageClass!=='capital' && !cruiserBatteries[fit.hullId]))return 0;
  const mainId='fleet-'+fit.hullId+'-main';
  if(base.id===mainId)return 0;
  const gun=fit.weaponGroups.primary.find(w=>w.id===mainId);
  if(!gun || gun.ammo || gun.chargeSeconds)return 0;
  return firingProfile(world,pilot,gun).energyCost;
}

function firingProfile(world,pilot,base){
  return trainedWeapon(pilot,{...base,damage:base.damage*(1+lootStat(pilot,'focus')),energyCost:base.energyCost*(1-lootStat(pilot,'regulator'))*eliteAuxEnergy(world,pilot,base)});
}

function fireWeapon(world,pilot,fit,base,control,dt,hold=false) {
  if(pilot.disabled || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds)return;
  // Shield Transfer: energy guns hold fire. A burst already triggered still finishes (stepBursts).
  if(transferHoldsFire(pilot,base)){if(base.chargeSeconds)control.chargeProgress=0;return;}
  let weapon=firingProfile(world,pilot,base);
  // The winding circuit has already funded the shot. Release consumes only ammunition.
  if(base.chargeSeconds && control.chargeProgress>=1)weapon.energyCost=0;
  if(base.heldBeam){holdBeam(world,pilot,fit,base,weapon,control,dt);return;}
  // Track during cooldown so acquisition time isn't added to each firing cycle.
  const turretFrame=base.trackingTurret && launchFrame(pilot,weapon.offset);
  const turretLicenses=turretFrame && admittedTargets(world,pilot);
  if(turretFrame){
    turretFrame.direction=trackingDirection(world,pilot,turretFrame,weapon,turretLicenses,dt);
    if(!turretFrame.direction)return;
    if(weapon.signatureTrait==='kiln')traits.trackKiln(world,pilot,weapon);
  }
  // While a missile is inside the interception horizon, manual fire leaves the turret its reserve.
  if (control.cooldown>(base.alternateCadence?1e-9:0) || pilot.capacitor<weapon.energyCost+(weapon.energyCost>0 ? interceptReserve(world,pilot)+mainBatteryReserve(world,pilot,fit,base) : 0) || (weapon.ammo && control.ammo<1)) {
    if(weapon.signatureTrait==='kiln'&&control.cooldown<=0)traits.coolKiln(pilot,weapon);
    if(weapon.chargeSeconds)control.chargeProgress=0;
    return;
  }
  const from=turretFrame || launchFrame(pilot,weapon.offset);
  const licenses=turretLicenses || admittedTargets(world,pilot);
  const missile=weapon.primitive==='guided_projectile' ? missileLaunchState(pilot) : null;
  const lock=missile ? findLock(world,from,from.direction,weapon,licenses,lockCapOf(pilot)) : null;
  if (missile) {
    if (lock?.id!==control.lockTarget)control.lockProgress=0;
    control.lockTarget=lock?.id ?? null;
    if (!lock) return;
    control.lockProgress=Math.min(1,control.lockProgress+dt/weapon.lockSeconds);
    if (control.lockProgress<1) return;
    if (hold || missile.recovery>0) return; // keep the lock while the shared launch circuit recovers
    control.lockProgress=0;
  }
  // UNIQUE TRAIT HOOK: the trait may change this cycle's rate, volley and magazine cost.
  const elite=eliteFire(world,pilot,weapon);
  const eliteFocusPulse=eliteAuxOnRelease(world,pilot,weapon,base.chargeSeconds>0 && control.chargeProgress>=1);
  weapon=elite.weapon;
  const trait=weapon.signatureTrait?traits.onFire(world,pilot,weapon,control):undefined;
  control.cooldown=base.alternateCadence?base.cooldown:cycleSeconds(trait?trait.weapon:weapon,0.83+pilot.weaponPower*0.32);
  if(missile)missile.recovery=control.cooldown/2;
  pilot.capacitor-=weapon.energyCost;
  if(weapon.energyCost>0 && !weapon.chargeSeconds)eliteSystemEnergyDischarge(world,pilot);
  if (weapon.ammo)control.ammo-=trait?.ammo??1;
  if (weapon.primitive==='beam' && weapon.beamSeconds>0) {
    launchSustainedBeam(world,from,pilot.id,weapon,{muzzle:weapon.offset,sourceHullId:pilot.hullId,mountId:weapon.mountId,
      ownerGeneration:pilot.account.shipGeneration || 0,centerSight:usesCenterSight(fit,pilot,base),trainingProfile:shotTrainingProfile(base,weapon)});
    return true;
  }
  if (weapon.primitive==='beam') {
    fireFixedBeamPulse(world,pilot,fit,weapon,from,licenses);
    if(weapon.burstShots>1){control.burstLeft=weapon.burstShots-1;control.burstTimer=weapon.burstSeconds;}
    return true;
  }
  // These ledgers also belong to the saved seat if the round outlives its pilot's session.
  serviceCounters(pilot.account);
  pilot.account.localHeat ??= {};
  const direction=(usesCenterSight(fit,pilot,base) && convergedDirection(world,pilot,from,weapon,licenses,swivels(fit,pilot,base))) || from.direction;
  for(const part of trait?.volley ?? [undefined]){
    const aim=part ? traits.deflect(direction,part.yaw,part.pitch) : direction,origin=part ? traits.shiftSide(from,pilot,part.side) : from;
    Object.assign(launchInheriting(world,origin,aim,weapon.id,pilot.id,weapon.speed,weapon.range,pilot,lock?.id),{muzzle:weapon.offset,mountId:weapon.mountId,sourceHullId:pilot.hullId,
      licenses,damage:weapon.damage*(part?.damage ?? 1),trainingProfile:shotTrainingProfile(base,weapon),ownerGeneration:pilot.account.shipGeneration || 0,shooterAccount:pilot.account,shooterKey:pilot.legalId,
      ...chosenSpot(pilot,lock),
      ...(weapon.eliteId && {eliteFullyCharged:!!base.chargeSeconds,eliteTracking:!!lock}),...(eliteFocusPulse && {eliteFocusPulse:true}),...elite.shot,
      ...(part?.fx && {fx:part.fx}),...part?.shot});
  }
  return true;
}
