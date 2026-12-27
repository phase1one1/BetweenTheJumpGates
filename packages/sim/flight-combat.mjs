import {applySceneHold} from './scene-hold.mjs';
import {noteClashHit} from './clash-aid.mjs';
import {nearerEscort} from './hired-contacts.mjs';
import {measuredPilots} from './pilot-observer.mjs';
import {immuneTo} from './named-killer.mjs';
import {blastCanHitPilot,blastDamage} from './ship-blast.mjs';
import {recordNpcDestruction} from './pilot-record.mjs';
import {resolvePrizeDamage} from './boarding.mjs';
import {prizeChampions} from './prize-champions.mjs';
import {reportCivilianAssault} from './npc-captains.mjs';
import {poweredShieldRecharge} from './outfit-performance.mjs';
import {activeMageTool} from './mage-tools.mjs';
import {admittedTargets,recordPlayerHit,safeSpace} from './space-law.mjs';
import {describeLoadout,resolvePilotLoadoutSafe as resolvePilotLoadout,weapons,ammunition} from './flight-content.mjs';
import {sweptContact} from './flight-collisions.mjs';
import {combatPursuitRange,destroyShip,protectedPilot,reactToAttack,trafficContacts,trafficWeapon} from './flight-traffic.mjs';
import {standingDown} from './mission-stance.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {fightingRetreat} from './fleet-withdraw.mjs';
import {distressHit} from './distress-rescue.mjs';
import {npcCapacitor,npcCooldown,rechargeNpcCapacitors} from './npc-energy.mjs';
import {rechargeNpcShields} from './npc-shields.mjs';
import {derivePilotTrainingEffects} from './pilot-training.mjs';
import {pilotColdPoint} from './pilot-training-runtime.mjs';
import {shotProfile} from './hit-volumes.mjs';
import * as traits from './unique-weapon-traits.mjs';
import {eliteGuidance,eliteShieldRecoveryFactor,eliteNpcActor} from './elite-weapon-runtime.mjs';
import {eliteUtilityRecharge,eliteUtilityShieldDelay,eliteAuxPulseAfter} from './elite-utility-traits.mjs';
import {eliteMageDecoy} from './elite-mage-tools.mjs';
import {elitePhaseGuidanceBlocked,eliteSystemRechargeFactor,eliteSystemShieldDelay} from './elite-system-traits.mjs';
import {traitRechargeFactor} from './unique-traits.mjs';
import {veiled,length,between,unit,dot,launchFrame,along,faceEscortTarget,escortMuzzle} from './combat-math.mjs';
import {missileFlightFraction,missileSpeedAt,guide} from './missile-guidance.mjs';
import {damageAtRange,applyHit,groundImpact,combatCandidates,closestContact,stationOfShooter,traceBeam,recordImpact,expireBeamBreaks,visibleImpacts,strikeContact,strikeContactBase,launch,launchInheriting,firstMissile,hitMissile,recoverFromNpcDefeat,strikeNpcResponse} from './combat-strike.mjs';
import {advanceSustainedBeam,windAccelerator} from './player-fire.mjs';
import {engagePointDefense} from './point-defense.mjs';
import {planetBlocks,planetWall} from './planet-flight.mjs';
import {npcBeamAxis,fireTrafficWeapon,fireCapitalSecondary,fireNpcGroups,engageNpcPointDefense} from './npc-firing.mjs';
import {crewHasContact} from './npc-crew-track.mjs';
import {groupArcs} from './npc-weapon-groups.mjs';
import {routePatrolTargets} from './route-battle-state.mjs';
import {sensorRange} from './npc-engagement.mjs';
import {recoverParts,spotPoint} from './capital-parts.mjs';

// Exports that moved to the split-out combat modules, re-exported so importers need no change.
export {combatSystems,carryAmmo,carryMountAmmo,createDrone,refitPilot} from './loadout-swap.mjs';
export {missileFlight,missileFlightFraction,missileSpeedAt,missileTurnAt,missileGuidance,missileAimPoint} from './missile-guidance.mjs';
export {rockDamageAtRange,applyHit,contactDistance,launchInheriting,recoverFromNpcDefeat} from './combat-strike.mjs';
export {launchFrame,faceEscortTarget,cycleSeconds} from './combat-math.mjs';
export {updateSecondaryTrigger,fireMount,stepBursts} from './player-fire.mjs';
export {aimError,closeError} from './aim-error.mjs';
export {interceptReserve} from './point-defense.mjs';
export {npcGunnery} from './npc-firing.mjs';
// A queued trait effect (the Second blast's delayed explosion) lands on its target if it is still close to where the missile hit.
function applyDueTrait(world,due){
  const owner=world.pilots.get(due.ownerId);
  const target=[...world.targets,...trafficContacts(world),...world.pilots.values()].find(craft=>craft.id===due.targetId);
  if(!owner || !target || !(target.hull>0) || target.destroyed || target.docked || target.jump)return;
  const gap=length(between(due.point,target));
  if(gap>due.reach+(target.radius ?? 0)+60)return;
  const at={x:target.x,y:target.y,z:target.z};
  traits.traitCue(world,owner,'secondBlast',at);
  strikeContactBase(world,target,owner.id,due.weapon,0,admittedTargets(world,owner),at,owner.account);
}
// AREA BLAST (ammunition.blast = {radius,fullRadius}): a warhead that detonates on a hit hurts every ship around the burst point.
// Full damage inside fullRadius, linear to nothing at radius. Friendly fire is deliberate: allies, bystanders and the shooter all
// take it. The direct target has already taken its full ordinary hit. An optional EMP
// follows ordinary damage in the same pass, at full strength on the direct target.
// A missile shot down by point defence never reaches this: it is removed before it strikes.
export const blastFraction=(blast,distance)=>distance<=blast.fullRadius?1:distance>=blast.radius?0:(blast.radius-distance)/(blast.radius-blast.fullRadius);
function areaBlast(world,shot,weapon,point,direct){
  const blast=ammunition[weapon.ammo]?.blast,emp=weapon.emp;
  if(!blast)return;
  world.impacts.push({id:++world.serial,tick:world.tick,weaponId:weapon.id,layer:'blast',x:point.x,y:point.y,z:point.z,
    blastRadius:blast.radius,blastFull:blast.fullRadius,...(emp&&{empRadius:emp.radius}),expiresAt:world.tick+9});
  const attacker=world.pilots.get(shot.ownerId);
  const source={world,attackerId:shot.ownerId,kind:'missile',attacker,weaponName:weapon.name};
  const ships=new Set([...world.pilots.values(),...world.targets,...trafficContacts(world)]);
  for(const ship of ships){
    if((ship===direct && !emp) || immuneTo(ship,shot.ownerId) || ship.hull<=0 || ship.destroyed || ship.docked || ship.jump || ship.inTransit || ship.withdrawal==='transit' ||
      ship.trainingRecoverySeconds || !Number.isFinite(ship.x))continue;
    if(ship.account && safeSpace(world,ship))continue;
    const distance=ship===direct?0:length(between(point,ship));
    const fraction=ship===direct?0:blastFraction(blast,distance)*(weapon.splashFactor??1);
    const pulse=emp?weapon.damage*emp.damageFactor*blastFraction(emp,distance):0;
    if(!(fraction>0 || (pulse>0 && ship.shield>0)))continue;
    const hullBefore=ship.hull,healthBefore=hullBefore+(ship.armor??0)+(ship.shield??0),downBefore=ship.disabled||hullBefore<=0;
    if(fraction>0)applyHit(ship,{...weapon,damage:weapon.damage*fraction},0,null,source);
    if(pulse>0 && ship.shield>0){
      const shieldBefore=ship.shield;
      applyHit(ship,{...weapon,damage:pulse,shieldPulse:true},0,null,source);
      if(ship===direct || (fraction===0 && ship.shield===shieldBefore))continue;
    }
    if(ship.account){
      ship.shieldDelay=eliteUtilityShieldDelay(ship,eliteSystemShieldDelay(ship,1.4,world));
      if(attacker && ship!==attacker)recordPlayerHit(world,attacker,ship);
      else recoverFromNpcDefeat(world,ship);
      resolvePrizeDamage(world,ship,hullBefore);
      continue;
    }
    if(attacker){
      if(!downBefore && ship.fleetFaction)noteClashHit(world,attacker,ship,healthBefore-(ship.hull+(ship.armor??0)+(ship.shield??0)),{collateral:true});
      reportCivilianAssault(world,ship,attacker);
      recordNpcDestruction(world,attacker.account,ship,hullBefore,attacker.legalId ?? attacker.id);
      if(ship.frontierEventId)distressHit(world,attacker,ship);
      if(!downBefore && ship.hull>0 && !ship.disabled && !('hp' in ship))
        reactToAttack(world,ship,attacker,healthBefore-(ship.hull+(ship.armor??0)+(ship.shield??0)),false);
    }
    if(!resolvePrizeDamage(world,ship,hullBefore) && ship.hull<=0)destroyShip(world,ship,shot.ownerId);
  }
}
function planetImpact(world,shot,distance) {
  world.impacts.push({id:++world.serial,tick:world.tick,ownerId:shot.ownerId,weaponId:shot.weaponId,layer:'structure',
    x:shot.x+shot.direction.x*distance,y:shot.y+shot.direction.y*distance,z:shot.z+shot.direction.z*distance,expiresAt:world.tick+9});
  return false;
}
export function advanceShots(world,dt,starts,serialBeforePilotFire=Infinity) {
  // Player guns launch from the end pose, after ship movement. Begin their
  // unguided flight with the next full interval of both projectile and hull motion.
  const serialAfterPilotFire=world.serial;
  const launchedAtEnd=shot=>shot.id>serialBeforePilotFire && shot.id<=serialAfterPilotFire;
  world.impacts=world.impacts.filter(impact=>impact.expiresAt>world.tick);
  expireBeamBreaks(world);
  for(const due of traits.takeDue(world))applyDueTrait(world,due); // UNIQUE TRAIT HOOK (Second blast)
  const miss=(shot)=>eliteAuxPulseAfter(world,world.pilots.get(shot.ownerId),undefined,shot,false,false);
  const intercepted=engagePointDefense(world,dt);
  for(const id of engageNpcPointDefense(world,dt))intercepted.add(id);
  // Resolve projectile crossings from a common tick origin, independent of insertion order.
  if(world.shots.some(s=>s.kind==='missile' && !(s.interceptHealth<=0))){
    for(const shot of world.shots){
      if(launchedAtEnd(shot) || shot.kind==='missile' || shot.primitive==='beam' || weapons[shot.weaponId].pointDefense || weapons[shot.weaponId].trackingTurret)continue;
      const weapon=shotProfile(world,shot.ownerId,{...weapons[shot.weaponId],...shot.trainingProfile,id:shot.weaponId,damage:shot.damage ?? weapons[shot.weaponId].damage});
      const distance=Math.min(shot.speed*dt,shot.range-shot.traveled);
      const missile=firstMissile(world,shot.ownerId,shot,shot.direction,distance,weapon.radius,dt,shot.traveled);
      if(!missile)continue;
      const solid=closestContact(world,shot,shot.direction,distance,weapon,shot.licenses,starts);
      if(solid.target && solid.range<=missile.distance)continue;
      hitMissile(world,missile.shot,shot.ownerId,weapon,(shot.traveled+missile.distance)*(shot.flightScale??1),along(shot,shot.direction,missile.distance));
      // UNIQUE TRAIT HOOK (Overpenetration): a slug that destroys a missile carries on.
      if(weapon.signatureTrait==='overpenetration' && missile.shot.interceptHealth<=0 &&
        traits.carryOn(world,shot,missile.shot,along(shot,shot.direction,missile.distance),missile.distance))continue;
      intercepted.add(shot.id);
    }
  }
  world.shots=world.shots.filter(shot=>{
    if(intercepted.has(shot.id) || shot.interceptHealth<=0){miss(shot);return false;}
    const base=weapons[shot.weaponId];
    const weapon=shotProfile(world,shot.ownerId,{...base,...shot.trainingProfile,id:shot.weaponId,mountId:shot.mountId,damage:shot.damage ?? base.damage});
    if(shot.sustained)return advanceSustainedBeam(world,shot,weapon,dt);
    if (weapon.primitive==='beam' || weapon.pointDefense) {
      if(weapon.pointDefense && shot.birthTick===world.tick)return true;
      shot.life-=dt;return shot.life>0;
    }
    if(shot.kind!=='missile' && launchedAtEnd(shot))return true;
    const owner=world.pilots.get(shot.ownerId);
    const licenses=owner && (owner.account.shipGeneration || 0)===shot.ownerGeneration && !safeSpace(world,owner)
      ? shot.licenses : undefined;
    const priorPoses=shot.birthTick===world.tick ? undefined : starts;
    if(shot.kind==='missile')shot.speed=missileSpeedAt(shot.launchSpeed??=shot.speed,missileFlightFraction(shot));
    if (shot.lockId) {
      let target=combatCandidates(world,licenses).find(t=>t.id===shot.lockId);
      const victim=world.pilots.get(shot.lockId);
      // Only NPC-guided ordnance is affected; player weapons never acquire the decoy.
      if(victim && !world.pilots.has(shot.ownerId)) {
        if(activeMageTool(victim,'mirage')) target=eliteMageDecoy(victim) ?? {x:victim.x+30,y:victim.y+10,z:victim.z-30};
        else if(veiled(victim) || elitePhaseGuidanceBlocked(world,victim,shot)) target=null;
        else target=victim;
      }
      // Cold Drift: with the drive out, every guided missile goes for the place where it was last burning.
      const cold=victim && target===victim && shot.kind==='missile' && pilotColdPoint(victim);
      if(cold)target={...cold,vx:0,vy:0,vz:0};
      // Existing shots and swept hulls begin this step at the captured poses. Preserve the current velocity
      // for tracking, but aim from the same instant as the missile rather than the target's end-of-step pose.
      const start=shot.kind==='missile' && target?.id && priorPoses?.get(target.id);
      if(start)target={x:start.x,y:start.y,z:start.z,vx:target.vx,vy:target.vy,vz:target.vz,...(shot.aimSpot&&{yaw:target.yaw,pitch:target.pitch,roll:target.roll})};
      const seeker=weapon.eliteId ? eliteGuidance(world,owner ?? eliteNpcActor(world,shot.ownerId),weapon,shot,target) : {target,weapon};
      // A missile fired at a chosen part steers for that place on the hull.
      if(seeker.target && seeker.target===target && shot.aimSpot && Number.isFinite(target.yaw))seeker.target={...spotPoint(target,shot.aimSpot),vx:target.vx,vy:target.vy,vz:target.vz};
      if (seeker.target) guide(shot,seeker.target,seeker.weapon,dt);
    }
    const flight=Math.min(shot.speed*dt,shot.range-shot.traveled);
    // The planet is solid: a round that reaches its surface this step ends there, and nothing behind it can be struck.
    const wall=planetWall(world,shot,shot.direction,flight),distance=wall??flight;
    if(shot.ground){
      const {target,range:entry}=closestContact(world,shot,shot.direction,distance,weapon,undefined,priorPoses,[],shot.ground.portId);
      if(target||wall!==null)return groundImpact(world,shot,along(shot,shot.direction,target?entry:wall),weapon.damage);
      shot.x+=shot.direction.x*distance;shot.y+=shot.direction.y*distance;shot.z+=shot.direction.z*distance;
      shot.traveled+=distance;return shot.traveled<shot.range;
    }
    if(shot.npcTrafficVictim) {
      const traffic=trafficContacts(world);
      const victim=world.pilots.get(shot.npcTrafficVictim) ?? traffic.find(c=>c.id===shot.npcTrafficVictim);
        if(!victim || victim.docked || victim.jump || victim.trainingRecoverySeconds || safeSpace(world,victim) || (victim.disabled && victim.frontierRole!=='freighter') ||
        (victim.account && (victim.account.shipGeneration || 0)!==shot.victimGeneration))return false;
      if(shot.npcCapitalMissile && veiled(victim))return false;
      const decoy=shot.npcCapitalMissile && activeMageTool(victim,'mirage') ? eliteMageDecoy(victim) ?? {x:victim.x+30,y:victim.y+10,z:victim.z-30} : null;
      if(decoy && sweptContact(shot,along(shot,shot.direction,distance),decoy,decoy,weapon.radius+7)!==Infinity)return false;
      const targets=[...(decoy?[]:[victim]),...traffic.filter(craft=>craft!==victim && craft.id!==shot.ownerId)];
      const {target,range:entry}=closestContact(world,shot,shot.direction,distance,weapon,undefined,priorPoses,targets,stationOfShooter(shot.ownerId));
      if(target) {
        if(weapon.primitive==='guided_projectile' && shot.traveled+entry<(weapon.armingRange ?? 0)){
          recordImpact(world,target,shot.ownerId,shot.weaponId,along(shot,shot.direction,entry),'unarmed');return false;
        }
        if(target===victim)measuredPilots?.get(victim)?.contact(shot);
        strikeNpcResponse(world,shot.ownerId,target,victim,weapon,(shot.traveled+entry)*(shot.flightScale??1),along(shot,shot.direction,entry),weapon.eliteId ? {...shot,rangeM:shot.traveled+entry} : undefined);
        areaBlast(world,shot,weapon,along(shot,shot.direction,entry),target);
        return false;
      }
      if(wall!==null)return planetImpact(world,shot,wall);shot.x+=shot.direction.x*distance;shot.y+=shot.direction.y*distance;shot.z+=shot.direction.z*distance;
      shot.traveled+=distance;return shot.traveled<shot.range;
    }
    if(shot.npcLaneMissile) {
      const victim=world.pilots.get(shot.lockId);
      // The turret is offline in safe space (port or gate radius + 70 m), so a lane missile cannot hit there either.
      if(!victim || victim.docked || victim.jump || victim.trainingRecoverySeconds || victim.disabled || safeSpace(world,victim) || laneProtected(world,victim))return false;
      const decoy=activeMageTool(victim,'mirage') ? eliteMageDecoy(victim) ?? {x:victim.x+30,y:victim.y+10,z:victim.z-30} : null;
      if(decoy && sweptContact(shot,along(shot,shot.direction,distance),decoy,decoy,weapon.radius+7)!==Infinity)return false;
      const {target,range:entry}=closestContact(world,shot,shot.direction,distance,weapon,undefined,priorPoses,decoy ? [] : [victim]);
      if(target?.boxes || target?.oreRock) {
        recordImpact(world,target,shot.ownerId,shot.weaponId,along(shot,shot.direction,entry),target.oreRock?'mineral':'structure');
        areaBlast(world,shot,weapon,along(shot,shot.direction,entry),target);
        return false;
      }
      if(target===victim) {
        const shieldBefore=victim.shield;
        const layer=applyHit(victim,weapon,(shot.traveled+entry)*(shot.flightScale??1),along(shot,shot.direction,entry),{world,attackerId:shot.ownerId,kind:'missile'});
        recordImpact(world,victim,shot.ownerId,shot.weaponId,along(shot,shot.direction,entry),layer,shieldBefore);
        victim.shieldDelay=eliteUtilityShieldDelay(victim,eliteSystemShieldDelay(victim,1.4,world));
        recoverFromNpcDefeat(world,victim);
        areaBlast(world,shot,weapon,along(shot,shot.direction,entry),victim);
        return false;
      }
      if(wall!==null)return planetImpact(world,shot,wall);shot.x+=shot.direction.x*distance;shot.y+=shot.direction.y*distance;shot.z+=shot.direction.z*distance;
      shot.traveled+=distance;return shot.traveled<shot.range;
    }
    const hit=closestContact(world,shot,shot.direction,distance,weapon,licenses,priorPoses);
    if (hit.target) {
      const flown=shot.traveled+hit.range,range=flown*(shot.flightScale??1); // falloff and arming are by flight time (muzzle-frame range)
      const point=along(shot,shot.direction,hit.range);
      if (flown>=(weapon.armingRange || 0)) strikeContact(world,hit.target,shot.ownerId,weapon,range,licenses,point,shot.shooterAccount,shot.shooterKey,weapon.eliteId || shot.eliteFocusPulse ? {...shot,rangeM:flown} : undefined);
      else recordImpact(world,hit.target,shot.ownerId,shot.weaponId,point,'unarmed');
      if(flown>=(weapon.armingRange || 0))areaBlast(world,shot,weapon,point,hit.target);
      // UNIQUE TRAIT HOOK (Overpenetration): a slug that destroyed a fighter flies on at half damage.
      if(weapon.signatureTrait==='overpenetration' && traits.carryOn(world,shot,hit.target,point,hit.range))return true;
      return false;
    }
    if(wall!==null){miss(shot);return planetImpact(world,shot,wall);}
    shot.x+=shot.direction.x*distance;shot.y+=shot.direction.y*distance;shot.z+=shot.direction.z*distance;
    shot.traveled+=distance;
    if(shot.traveled>=shot.range){miss(shot);return false;}
    return true;
  });
}

export function serviceScreen(pilot,dt) {
  pilot.shieldDelay=Math.max(0,pilot.shieldDelay-dt);
  if (pilot.shieldDelay===0) {
    const fit=resolvePilotLoadout(pilot);
    const effects=derivePilotTrainingEffects(pilot.account?.training?.ranks,{shieldRatio:pilot.maxShield>0?pilot.shield/pilot.maxShield:undefined});
    const recharge=poweredShieldRecharge(fit,pilot)*traitRechargeFactor(pilot)*eliteShieldRecoveryFactor(pilot)*eliteUtilityRecharge(pilot)*eliteSystemRechargeFactor(pilot)*(1+effects.shieldRecharge); // unique-traits hook
    pilot.shield=Math.min(pilot.maxShield,pilot.shield+recharge*dt);
  }
}
function damageFromBlast(world,event,ship){
  if(ship.hull<=0 || ship.id===event.targetId || ship.destroyed || ship.docked || ship.jump || ship.inTransit ||
      ship.withdrawal==='transit' || ship.trainingRecoverySeconds)return 0;
  if(ship.account && (safeSpace(world,ship) || !blastCanHitPilot(world,event,ship)))return 0;
  return blastDamage(event,ship);
}

export function impactSnapshots(world){
  return visibleImpacts(world).map(event=>impactSnapshot(world,event));
}
export function impactSnapshot(world,event){
  const {expiresAt,authority,remaining,subjectKey,...impact}=event;
  if(event.detonateTick===undefined)return impact;
  const pilots=[...world.pilots.values()];
  if(subjectKey){
    const subject=pilots.find(p=>p.trainingRecoverySeconds>0 && (p.legalId??p.id)===subjectKey);
    if(subject)impact.targetId=subject.id;
  }
  if(!event.detonated)impact.blastThreats=pilots.filter(p=>damageFromBlast(world,event,p)>0).map(p=>p.id);
  return impact;
}

export function detonateShip(world,event){
  const instigator=event.authority && [...world.pilots.values()].find(p=>(p.legalId??p.id)===event.authority.instigator);
  const candidates=new Set([...world.pilots.values(),...world.targets,...trafficContacts(world)]);
  for(const ship of candidates){
    const damage=damageFromBlast(world,event,ship);
    if(damage<=0)continue;
    const previousHull=ship.hull;
    applyHit(ship,{damage,damageType:'blast',fullRange:0,range:1,endDamage:1},0,event,
      {world,kind:'blast',attackerId:event.targetId,attackerName:event.targetName,weaponName:'Ship explosion',
        attacker:{id:event.targetId,name:event.targetName,hullId:event.hullId}});
    if(ship.account){
      ship.shieldDelay=eliteUtilityShieldDelay(ship,eliteSystemShieldDelay(ship,1.4,world));
      if(instigator && ship!==instigator)recordPlayerHit(world,instigator,ship);
      else recoverFromNpcDefeat(world,ship,event.authority);
      resolvePrizeDamage(world,ship,previousHull);
    }else{
      if(instigator){
        // No report here: a bystander caught in another ship's explosion was not attacked by the pilot who caused it.
        recordNpcDestruction(world,instigator.account,ship,previousHull,instigator.legalId ?? instigator.id);
        if(ship.frontierEventId)distressHit(world,instigator,ship);
        if(ship.hull>0 && !ship.disabled && !('hp' in ship))reactToAttack(world,ship,instigator,damage,false,{cause:'explosion'});
      }
      if(!resolvePrizeDamage(world,ship,previousHull) && ship.hull<=0)destroyShip(world,ship,event.ownerId,event.authority);
    }
  }
}

export function maneuverChampions(world,dt) {
  for(const ship of world.targets){
    const champion=prizeChampions[ship.championKey];
    if(!champion)continue;
    const pilot=world.pilots.get(ship.aggressor);
    if(!pilot || pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds ||
        veiled(pilot) || ship.disabled || ship.hull<=0){
      delete ship.combatReadout;
      delete ship.shieldRestartRemaining;
      if(ship.firingPass&&!ship.disabled)ship.vx=ship.vy=ship.vz=ship.speed=0;
      continue;
    }
    if(champion.tactic==='crossingPass'){
      if(!ship.firingPass){
        ship.firingPass={x:ship.x,y:ship.y,z:ship.z,bearing:Math.atan2(pilot.x-ship.x,pilot.z-ship.z),phase:0};
      }
      const pass=ship.firingPass;
      pass.phase=(pass.phase+dt*.65)%(Math.PI*2);
      const lateral=105*Math.sin(pass.phase),depth=26*Math.sin(2*pass.phase);
      const {x,y,z}=ship;
      ship.x=pass.x+lateral*Math.cos(pass.bearing)+depth*Math.sin(pass.bearing);
      ship.z=pass.z-lateral*Math.sin(pass.bearing)+depth*Math.cos(pass.bearing);
      ship.y=pass.y+18*Math.sin(2*pass.phase);
      if(dt>0){
        ship.vx=(ship.x-x)/dt;ship.vy=(ship.y-y)/dt;ship.vz=(ship.z-z)/dt;
        ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
      }
      faceEscortTarget(ship,pilot);
      ship.combatReadout='Crossing firing pass';
    }
    if(champion.tactic==='shieldRestart'){
      if(ship.shield<=ship.maxShield*.25 && !ship.shieldReserveSpent){
        ship.shieldReserveSpent=true;
        ship.shieldRestartRemaining=4;
        ship.combatReadout='Shield relay restarting · guns offline · hit to interrupt';
      }
      if(ship.shieldRestartRemaining>0){
        ship.shieldRestartRemaining=Math.max(0,ship.shieldRestartRemaining-dt);
        if(ship.shieldRestartRemaining===0){
          ship.shield=Math.min(ship.maxShield,ship.shield+ship.maxShield*.5*eliteShieldRecoveryFactor(ship));
          ship.combatReadout='Shield relay restored · reserve spent';
        }
      }
    }
  }
}

// Per-tick NPC recharge, called from the same tick as the pilots' recharge (flight.mjs).
export function rechargeNpcs(world,dt) {
  const ships=[...world.targets,...trafficContacts(world)];
  rechargeNpcCapacitors(ships,dt,world.tick);
  rechargeNpcShields(ships,dt);
  recoverParts(ships,dt);
}

export function trainingResponse(world,dt) {
  applySceneHold(world);// story scene hold: ambient ships drop held pilots and mission ships before anything fires
  const traffic=trafficContacts(world);
  const armedTraffic=traffic.filter(craft=>(craft.aggressor || craft.npcTarget) && trafficWeapon(craft));
  for (const drone of [...world.targets,...armedTraffic]) {
    if ((!drone.aggressor && !drone.npcTarget) || !drone.hull || drone.disabled || (drone.withdrawal || drone.retreating)&&!fightingRetreat(drone) || drone.missionFleeing || drone.inTransit || drone.shieldRestartRemaining>0) continue;
    if(drone.missionHold||drone.missionHoldFire)continue;
    const pilot=nearerEscort(world,drone,world.pilots.get(drone.aggressor)) ?? traffic.find(other=>other.id===drone.npcTarget);
    // Mission orders can change between movement and the next firing tick.
    if(pilot?.missionEntity&&standingDown(pilot,!pilot.missionHostile))continue;
    if(drone.missionEntity&&pilot?.account&&protectedPilot(world,pilot))continue;
    if (pilot?.account && veiled(pilot)) continue;
    if (!pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds>0 || (drone.championKey && pilot.disabled)) {drone.aggressor=null;continue;}
    measuredPilots?.get(pilot)?.targeted(drone);
    const configured=trafficWeapon(drone);
    const weapon=configured || weapons.trainer;
    const delta=between(drone,pilot),range=length(delta);
    // A friendly report supplies a bearing for interception. Weapons wait
    // for the responder's own tracking sensors to reach the hostile ship.
    if(routePatrolTargets.get(drone)===pilot.id && range>sensorRange(weapon.range))continue;
    if(planetBlocks(world,drone,pilot))continue; // never fire into the planet
    const contact=!configured||crewHasContact(drone,pilot,world.tick,dt);
    if(!drone.missionRoute?.batteriesOnly&&!drone.missionRoute?.holdWeapons)fireCapitalSecondary(world,drone,pilot,dt,contact);
    if(!contact){
      // Primary recovery and crew reaction elapse concurrently.
      if(range<=weapon.range)drone.responseDelay=Math.max(0,(drone.responseDelay??0)-dt);
      continue;
    }
    fireNpcGroups(world,drone,pilot,dt);
    if(drone.missionRoute?.batteriesOnly)continue;
    if (range>weapon.range) {
      if(!drone.alertSeconds && !drone.npcTarget && (!drone.aggressor || range>combatPursuitRange(drone,configured)))drone.aggressor=null;
      continue;
    }
    npcCapacitor(drone);
    if(weapon.chargeSeconds){
      if(drone.chargingContact!==pilot.id || drone.chargingTick!==world.tick-1)drone.chargeProgress=0;
      drone.chargingContact=pilot.id;drone.chargingTick=world.tick;
    }
    drone.responseDelay=Math.max(0,(drone.responseDelay??0)-dt);
    if (drone.responseDelay>0) continue;
    // Same capacitor rules as a player gun: no shot below its cost, one deduction per shot, and the
    // cooldown only restarts when something actually fired. Winding draws the shared capacitor too.
    if(configured) {
      // The main bank is forward. Civilian defensive turrets can cover
      // their stern, and extra groups already enforce their own arcs.
      if((drone.captainTier||drone.boardable)&&drone.kind!=='freighter'&&
          dot(delta,launchFrame(drone,[0,0,0]).direction)<range*groupArcs.forwardCos)continue;
      // A guided-missile main gun has a finite magazine (fleetFits mainMagazine, counted per craft, lazily); empty, it stays silent.
      const magazine=drone.resistanceMissiles ? (drone.mainAmmo ?? 0) : fleetFits[drone.hullId]?.mainMagazine;
      if(magazine!==undefined){
        drone.mainAmmo??=magazine;
        if(drone.mainAmmo<1)continue;
      }
      let cost=weapon.energyCost;
      if(weapon.chargeSeconds){
        windAccelerator(drone,weapon,1,0,dt);
        if(drone.chargeProgress<1)continue;
        cost=0; // the winding circuit already funded the shot; a blocked ready charge stays held (recharge suspended)
      }
      let fired=0,cycleWeapon=weapon;
      for(let i=0;i<weapon.salvoSize;i++){
        if((weapon.eliteId && weapon.chargeSeconds && fired>0) || (magazine!==undefined && fired>=drone.mainAmmo))break;
        if(pilot.trainingRecoverySeconds || pilot.destroyed || pilot.hull<=0 || drone.capacitor<cost)break;
        drone.capacitor-=cost;
        cycleWeapon=fireTrafficWeapon(world,drone,pilot,weapon) ?? cycleWeapon;
        fired++;
      }
      if(fired){
        drone.responseDelay=npcCooldown(drone,cycleWeapon);if(weapon.chargeSeconds)drone.chargeProgress=0;
        if(magazine!==undefined)drone.mainAmmo-=fired;
      }
      continue;
    }
    if(drone.capacitor<weapon.energyCost)continue;
    drone.capacitor-=weapon.energyCost;
    const from=drone.escortRaider ? escortMuzzle(drone,pilot) : drone;
    const shotDelta=between(from,pilot),axis=npcBeamAxis(drone,pilot,shotDelta,weapon);
    const hit=traceBeam(world,drone.id,from,axis,length(shotDelta),{...weapon,id:'trainer'},undefined,[pilot]);
    launch(world,from,axis,'trainer',drone.id,0,hit.range,null,!!hit.target || hit.intercept===true);
    drone.responseDelay=npcCooldown(drone,weapon);
    if(hit.target) {
      const shieldBefore=hit.target.shield;
      const layer=hit.target===pilot ? applyHit(pilot,weapon,hit.range,along(from,axis,hit.range),{world,attackerId:drone.id,attacker:drone}) : 'structure';
      recordImpact(world,hit.target,drone.id,'trainer',along(from,axis,hit.range),layer,shieldBefore);
      if(hit.target===pilot) {pilot.shieldDelay=eliteUtilityShieldDelay(pilot,eliteSystemShieldDelay(pilot,1.4,world));recoverFromNpcDefeat(world,pilot);}
    }
  }
}

// Raider pressure uses the configured training beam; tender is a non-player objective.
export function escortAttack(world,raider,tender) {
  const delta=between(raider,tender), range=length(delta), weapon=weapons.trainer;
  if(range>weapon.range || npcCapacitor(raider)<weapon.energyCost)return;
  raider.capacitor-=weapon.energyCost;
  const from=escortMuzzle(raider,tender),axis=unit(between(from,tender));
  const {target,range:entry,intercept}=traceBeam(world,raider.id,from,axis,length(between(from,tender)),{...weapon,id:'trainer'},undefined,[tender]);
  launch(world,from,axis,'trainer',raider.id,0,entry,null,!!target || intercept===true);
  if(target!==tender) {
    if(target) recordImpact(world,target,raider.id,'trainer',along(from,axis,entry),'structure');
    return;
  }
  const oldHull=tender.hull;
  tender.hull=Math.max(0,tender.hull-damageAtRange(weapon,entry));
  if (tender.hull<oldHull) {
    recordImpact(world,tender,raider.id,'trainer',along(from,axis,entry),'hull');
    if(tender.hull<=0)destroyShip(world,tender,raider.id);
  }
}

export function laneProtected(world,pilot) {
  return world.sites.some(site=>(site.kind==='port'||site.kind==='gate') && Math.hypot(pilot.x-site.x,pilot.y-site.y,pilot.z-site.z)<Math.max(150,site.radius));
}
export function launchLaneMissile(world,raider,pilot) {
  const weapon=weapons.laneMissile,delta=between(raider,pilot),range=length(delta);
  const rack=describeLoadout('kestrel-interceptor').secondary;
  // Player missile rule: one round from the Kestrel rack magazine (rack.rounds, 6 at full load) and the
  // weapon's energyCost per launch. Escort encounters seed laneAmmo explicitly; other raiders start full.
  if(!Number.isFinite(raider.laneAmmo))raider.laneAmmo=rack.rounds;
  if(raider.laneAmmo<1 || npcCapacitor(raider)<weapon.energyCost)return false;
  if(pilot.docked || pilot.jump || pilot.trainingRecoverySeconds || safeSpace(world,pilot) || laneProtected(world,pilot) || laneProtected(world,raider) || veiled(pilot) || range>weapon.range || range<weapon.armingRange)return false;
  faceEscortTarget(raider,pilot);
  raider.laneAmmo--;raider.capacitor-=weapon.energyCost;
  const from=launchFrame(raider,rack.offset);
  Object.assign(launchInheriting(world,from,unit(between(from,pilot)),'laneMissile',raider.id,weapon.speed,weapon.range,raider,pilot.id),{npcLaneMissile:true,muzzle:rack.offset,mountId:rack.mountId,sourceHullId:'kestrel'});
  return true;
}
