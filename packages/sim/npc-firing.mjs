import {eliteAcquireTime,performEliteIntercept} from './point-defense.mjs';
import {eliteFire} from './elite-weapon-runtime.mjs';
import {windAccelerator} from './accelerator-rating.mjs';
// NPC weapon firing: aim, traffic weapons, capital secondaries, weapon groups and NPC point defense (split from flight-combat.mjs, code moved unchanged).
import {trafficSeed} from './npc-pilots.mjs';
import {safeSpace} from './space-law.mjs';
import {weapons} from './flight-content.mjs';
import {trafficContacts,trafficWeapon} from './flight-traffic.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {npcCapacitor,npcCooldown} from './npc-energy.mjs';
import {groupArcs,groupPart,groupStates,trafficGroups} from './npc-weapon-groups.mjs';
import {partOut} from './capital-parts.mjs';
import {veiled,length,between,dot,unit,launchFrame,along} from './combat-math.mjs';
import {traceBeam,recordImpact,launchSustainedBeam,launch,launchInheriting,strikeNpcResponse} from './combat-strike.mjs';
import {measuredPilots} from './pilot-observer.mjs';
import {noteDefenseFire} from './mission-defense.mjs';
import {aimError,closeError,diskOffset} from './aim-error.mjs';
import {interceptLands,trackBearing} from './point-defense.mjs';
import {lockCapOf} from './lock-cap.mjs';
// Roll per discharge, never per simulation tick. A miss travels through space
// and can still graze a large hull or strike intervening cover.
export function npcBeamAxis(craft,target,delta,weapon){
  const distance=length(delta),axis=unit(delta);
  const velocity={x:(target.vx??0)-(craft.vx??0),y:(target.vy??0)-(craft.vy??0),z:(target.vz??0)-(craft.vz??0)};
  const radial=dot(velocity,axis);
  let crossing=Math.hypot(velocity.x-radial*axis.x,velocity.y-radial*axis.y,velocity.z-radial*axis.z);
  // A pilot's live track lets allied beams compensate for their own strafing.
  // Keep target evasion and never penalize allies already matching its velocity.
  if(target.designatedSeconds>0&&target.missionHostile&&craft.missionRun&&craft.missionRun===target.missionRun&&!craft.missionHostile){
    const x=target.vx??0,y=target.vy??0,z=target.vz??0,along=x*axis.x+y*axis.y+z*axis.z;
    crossing=Math.min(crossing,Math.hypot(x-along*axis.x,y-along*axis.y,z-along*axis.z));
  }
  const far=Math.max(0,(distance-weapon.fullRange)/(weapon.range-weapon.fullRange));
  const accuracy=Math.max(.09,.88+(craft.championKey ? .07 : 0)-.48*far-.42*Math.min(1,crossing/180));
  function roll(){
    craft.beamAimSeed=(Math.imul(craft.beamAimSeed ?? trafficSeed(craft.id),1664525)+1013904223)>>>0;
    return craft.beamAimSeed/4294967296;
  }
  if(roll()<accuracy)return axis;
  const right=Math.abs(axis.y)<.99?unit({x:axis.z,y:0,z:-axis.x}):unit({x:0,y:axis.z,z:-axis.y});
  const up={x:axis.y*right.z-axis.z*right.y,y:axis.z*right.x-axis.x*right.z,z:axis.x*right.y-axis.y*right.x};
  const angle=roll()*2*Math.PI,spread=(16+distance*.032)*(1+roll());
  const side=spread*Math.cos(angle),height=spread*Math.sin(angle);
  return unit({x:delta.x+right.x*side+up.x*height,y:delta.y+right.y*side+up.y*height,z:delta.z+right.z*side+up.z*height});
}

// NPC gunnery lead. Gunners lead `leadFactor` of the calculated crossing (the rest is the dodgeable error, and it grows with flight time because the
// lead is a share of it); charged and penetrator rounds (rails) are laid more exactly. The solved flight time is capped at `leadMaxSeconds`.
export const npcGunnery={leadFactor:.9,railLeadFactor:.8,leadMaxSeconds:2.5};
function npcLeadsWeapon(weapon){return weapon.speed>0 && (weapon.primitive==='projectile' || weapon.primitive==='charged_projectile');}
function npcProjectileAxis(craft,target,from,weapon,delta,shotId=0){
  const speed=weapon.speed;
  if(!(speed>0))return unit(delta);
  // The round keeps the gunner's own velocity, so the solution is in the shooter's frame: the target moves at its velocity minus ours.
  const observed=craft.npcTrack?.id===target.id?craft.npcTrack:target;
  const absolute={x:observed.vx??0,y:observed.vy??0,z:observed.vz??0};
  const velocity={x:absolute.x-(craft.vx??0),y:absolute.y-(craft.vy??0),z:absolute.z-(craft.vz??0)};
  const a=dot(velocity,velocity)-speed*speed,b=2*dot(delta,velocity),c=dot(delta,delta);
  const discriminant=b*b-4*a*c;
  const roots=Math.abs(a)>1e-8 && discriminant>=0 ? [(-b-Math.sqrt(discriminant))/(2*a),(-b+Math.sqrt(discriminant))/(2*a)] : [];
  const intercept=roots.filter(time=>Number.isFinite(time)&&time>0).sort((left,right)=>left-right)[0];
  const flightTime=Math.min(npcGunnery.leadMaxSeconds,weapon.range/speed,intercept ?? length(delta)/speed);
  // NPC gunners lead most, but not all, of the calculated crossing so the
  // projectile remains dodgeable. npcBeamAxis adds bounded deterministic
  // spread instead of turning this into a perfect hit solution.
  const leadTime=flightTime*(weapon.primitive==='charged_projectile' || weapon.damageType==='penetrator' ? npcGunnery.railLeadFactor : npcGunnery.leadFactor);
  const lead={x:delta.x+velocity.x*leadTime,y:delta.y+velocity.y*leadTime,z:delta.z+velocity.z*leadTime};
  // Only rails (charged or penetrator rounds) carry the close-range aim error; ordinary projectile guns keep their own accuracy.
  const rail=weapon.primitive==='charged_projectile' || weapon.damageType==='penetrator';
  const miss=diskOffset(shotId,unit(lead),rail ? closeError(length(delta))*aimError.gunScale : 0);
  const aimed={x:lead.x+miss.x,y:lead.y+miss.y,z:lead.z+miss.z};
  // Rails are precision weapons (owner 2026-11-28, option A): they skip the crossing-based spread roll and keep only the close-range error above.
  if(rail)return unit(aimed);
  // Kept as it behaved before (the old spread of `velocity` here clobbered the position and left the target velocity unset): the
  // spread roll sees only the shooter's own crossing speed. Giving it the target's velocity would change every tuned NPC hit rate.
  const aimPoint={x:from.x+aimed.x,y:from.y+aimed.y,z:from.z+aimed.z};
  return npcBeamAxis(craft,aimPoint,aimed,weapon);
}

// A point on a port or a planet (`ground`: the port's id) is not a ship: it doesn't move, so the shot is laid straight on it and carries the point.
function fireAtGround(world,craft,point,weapon,from,delta,origin){
  const axis=unit(delta),ground={x:point.x,y:point.y,z:point.z,portId:point.ground};
  if(weapon.primitive==='beam')launchSustainedBeam(world,from,craft.id,{...weapon,beamSeconds:weapon.beamSeconds??weapon.flashSeconds},{...origin,axis,ground});
  else Object.assign(launch(world,from,axis,weapon.id,craft.id,weapon.speed,weapon.range),origin,{ground,damage:weapon.damage});
}

// Movement owns orientation. Turning a boardable hull here used to let one
// turret turn every other bank into arc in the middle of the same tick.
export function fireTrafficWeapon(world,craft,pilot,weapon) {
  const bank=weapon.battery[(craft.batteryCycle ?? 0)%weapon.battery.length];
  const from=launchFrame(craft,bank.offset);
  craft.batteryCycle=(craft.batteryCycle ?? 0)+1;
  const origin={muzzle:bank.offset,mountId:bank.id,sourceHullId:craft.hullId};
  const delta=between(from,pilot);
  if(weapon.primitive==='guided_projectile' && !(length(delta)<=lockCapOf(pilot)))return;
  const elite=weapon.eliteId ? eliteFire(world,craft,{...weapon,mountId:bank.id}) : undefined;
  if(elite)weapon=elite.weapon;
  if(pilot.ground)return fireAtGround(world,craft,pilot,weapon,from,delta,origin);
  if(weapon.primitive==='beam' && weapon.beamSeconds>0) {
    // Accuracy is rolled once per discharge; the beam then slews toward its (possibly offset) aim point.
    const axis=npcBeamAxis(craft,pilot,delta,weapon),reach=length(delta);
    const beam=launchSustainedBeam(world,from,craft.id,weapon,{...origin,...elite?.shot,axis,victimId:pilot.id,
      aimOffset:{x:from.x+axis.x*reach-pilot.x,y:from.y+axis.y*reach-pilot.y,z:from.z+axis.z*reach-pilot.z}});
    measuredPilots?.get(pilot)?.launch(world,craft,beam);
    noteDefenseFire(world,craft,pilot,weapon);
    return elite?.weapon;
  }
  if(weapon.primitive==='beam') {
    const axis=npcBeamAxis(craft,pilot,delta,weapon);
    const targets=[pilot,...trafficContacts(world).filter(other=>other!==craft && other!==pilot)];
    const {target,range,intercept}=traceBeam(world,craft.id,from,axis,Math.min(weapon.range,length(delta)),weapon,undefined,targets);
    Object.assign(launch(world,from,axis,weapon.id,craft.id,0,range,null,!!target || intercept===true),origin);
    measuredPilots?.get(pilot)?.launch(world,craft,null,target===pilot);
    noteDefenseFire(world,craft,pilot,weapon);
    if(target)strikeNpcResponse(world,craft.id,target,pilot,weapon,range,along(from,axis,range));
    return;
  }
  // A guided launch needs a lock, and a pilot on a hyperspace lane can be locked only within the zone's lock range (lock-cap.mjs).
  if(weapon.primitive==='guided_projectile' && !(length(delta)<=lockCapOf(pilot)))return;
  const lock=weapon.primitive==='guided_projectile'?pilot.id:null;
  const axis=npcLeadsWeapon(weapon) ? npcProjectileAxis(craft,pilot,from,weapon,delta,world.serial+1) : unit(delta);
  const shot=Object.assign(launchInheriting(world,from,axis,weapon.id,craft.id,weapon.speed,weapon.range,craft,lock),origin,{npcTrafficVictim:pilot.id,victimGeneration:pilot.account?.shipGeneration || 0,damage:weapon.damage,
    ...(elite && {eliteFullyCharged:weapon.chargeSeconds>0,eliteTracking:!!lock}),...elite?.shot});
  measuredPilots?.get(pilot)?.launch(world,craft,shot);
  noteDefenseFire(world,craft,pilot,weapon);
  return elite?.weapon;
}

export function fireCapitalSecondary(world,craft,target,dt,contact=true){
  const rack=fleetFits[craft.hullId]?.secondaryRack;
  if(!rack || !target || target.destroyed || target.hull<=0)return;
  if(!Array.isArray(craft.npcSecondaryMounts)){
    craft.npcSecondaryMounts=rack.mounts.map(mount=>({mountId:mount.id,ammo:0,cooldown:0}));
    for(let round=0;round<rack.magazine;round++)craft.npcSecondaryMounts[round%craft.npcSecondaryMounts.length].ammo++;
  }
  const mountStates=new Map(craft.npcSecondaryMounts.map(state=>[state.mountId,state]));
  const readyMounts=rack.mounts.filter(mount=>{
    const state=mountStates.get(mount.id);
    if(!state)return false;
    state.cooldown=Math.max(0,(state.cooldown ?? 0)-dt);
    return state.ammo>0 && state.cooldown===0;
  });
  craft.npcSecondaryAmmo=craft.npcSecondaryMounts.reduce((sum,state)=>sum+Math.max(0,state.ammo|0),0);
  craft.npcSecondaryCooldown=Math.min(...craft.npcSecondaryMounts.map(state=>Math.max(0,state.cooldown ?? 0)));
  if(!contact || partOut(craft,'launchers')){
    craft.npcSecondaryLockTarget=null;craft.npcSecondaryLockProgress=0;return;
  }
  if(!readyMounts.length || safeSpace(world,target))return;
  const weapon={...fleetWeapons[rack.weapon],id:rack.weapon};
  if(weapon.primitive!=='guided_projectile')return;
  const inEnvelope=mount=>{
    const from=launchFrame(craft,mount.offset),delta=between(from,target),range=length(delta);
    return range<=Math.min(weapon.range,lockCapOf(target)) && range>=weapon.armingRange && dot(unit(delta),from.direction)>=weapon.acquisitionCos;
  };
  const qualifyingMounts=readyMounts.filter(inEnvelope);
  if(!qualifyingMounts.length){
    craft.npcSecondaryLockTarget=null;craft.npcSecondaryLockProgress=0;return;
  }
  // Player missile rule (fireWeapon): a launch needs its energyCost in the capacitor and one round of ammo,
  // checked before lock accrues. There is no in-flight resupply; fresh ships start with a full magazine.
  if(npcCapacitor(craft)<weapon.energyCost)return;
  if(craft.npcSecondaryLockTarget!==target.id){
    craft.npcSecondaryLockTarget=target.id;craft.npcSecondaryLockProgress=0;
  }
  craft.npcSecondaryLockProgress=Math.min(1,(craft.npcSecondaryLockProgress ?? 0)+dt/weapon.lockSeconds);
  if(craft.npcSecondaryLockProgress<1)return;
  // Launch every ready rack in one paired salvo. Each mount spends and reloads
  // independently, so a depleted or still-cycling rack does not block its mate.
  for(const salvoMount of qualifyingMounts.filter(inEnvelope)){
    if(craft.capacitor<weapon.energyCost)break;
    craft.capacitor-=weapon.energyCost;
    const muzzle=launchFrame(craft,salvoMount.offset),aim=unit(between(muzzle,target));
    const shot=Object.assign(launchInheriting(world,muzzle,aim,weapon.id,craft.id,weapon.speed,weapon.range,craft,target.id),{muzzle:salvoMount.offset,mountId:salvoMount.id,sourceHullId:craft.hullId,
      npcTrafficVictim:target.id,victimGeneration:target.account?.shipGeneration || 0,damage:weapon.damage,npcCapitalMissile:true});
    measuredPilots?.get(target)?.launch(world,craft,shot);
    noteDefenseFire(world,craft,target,weapon);
    const state=mountStates.get(salvoMount.id);state.ammo--;state.cooldown=rack.cooldown;
  }
  craft.npcSecondaryAmmo=craft.npcSecondaryMounts.reduce((sum,state)=>sum+Math.max(0,state.ammo|0),0);
  craft.npcSecondaryCooldown=Math.min(...craft.npcSecondaryMounts.map(state=>Math.max(0,state.cooldown ?? 0)));
  craft.npcSecondaryLockTarget=null;craft.npcSecondaryLockProgress=0;
}

// NPC weapon groups (npc-weapon-groups.mjs): each extra group fires at the pilot on its own cooldown when the pilot is in the
// group's range and arc. One shot per mount per cycle, each through fireTrafficWeapon (same lead, aim error, beam and missile
// rules as the main gun), each paid from the ship's shared capacitor. Point-defence groups are handled in engageNpcPointDefense.
export function fireNpcGroups(world,craft,pilot,dt){
  const all=trafficGroups(craft);
  if(!all.some(group=>group.arc!=='pd'))return;
  const states=groupStates(world,craft,all,dt);
  if(pilot.docked || pilot.jump || pilot.destroyed || pilot.trainingRecoverySeconds>0 || safeSpace(world,pilot) || veiled(pilot))return;
  const forward=launchFrame(craft,[0,0,0]).direction,delta=between(craft,pilot),range=length(delta);
  all.forEach((group,i)=>{
    const state=states[i],weapon=group.weapon;
    if(group.fallback && (craft.mainAmmo ?? 1)>0)return; // a fallback group only fires once the main magazine is empty
    if(partOut(craft,groupPart(group)))return; // its turrets or launchers are shot out
    if(group.arc==='pd' || state.cooldown>0 || range>weapon.range || range<(weapon.armingRange ?? 0))return;
    if(group.arc==='forward' && dot(unit(delta),forward)<groupArcs.forwardCos)return;
    const requiredCharge=(weapon.eliteId||craft.hireGun) && weapon.chargeSeconds>0;
    if(requiredCharge){
      npcCapacitor(craft);
      windAccelerator(craft,weapon,1,0,dt,state);
      if(state.chargeProgress<1)return;
    }
    const guided=(weapon.eliteId||craft.hireGun) && weapon.primitive==='guided_projectile';
    if(guided){
      if(range>lockCapOf(pilot)){state.lockProgress=0;return;}
      if(state.lockTarget!==pilot.id)state.lockProgress=0;
      state.lockTarget=pilot.id;
      state.lockProgress=Math.min(1,(state.lockProgress??0)+dt/weapon.lockSeconds);
      if(state.lockProgress<1)return;
    }
    const cost=requiredCharge ? 0 : weapon.energyCost;
    let fired=0,cycleWeapon=weapon;
    const cycle=craft.batteryCycle;
    for(const mount of group.mounts){
      if((requiredCharge && fired>0) || (state.ammo!==null && state.ammo-fired<1))break;
      if(pilot.trainingRecoverySeconds || pilot.destroyed || pilot.hull<=0 || npcCapacitor(craft)<cost)break;
      craft.capacitor-=cost;
      cycleWeapon=fireTrafficWeapon(world,craft,pilot,{...weapon,battery:[mount],salvoSize:1,offset:mount.offset}) ?? cycleWeapon;
      fired++;
    }
    craft.batteryCycle=cycle; // group shots must not advance the main gun's bank rotation
    if(!fired)return;
    if(state.ammo!==null)state.ammo-=fired;
    state.cooldown=npcCooldown(craft,cycleWeapon);
    if(requiredCharge)state.chargeProgress=0;
    if(guided)state.lockProgress=0;
  });
}

// NPC point defence: a 'pd' group shoots the nearest incoming missile locked on its ship, using the same missile intercept
// health as the player's turrets (shot.interceptHealth less the group's damage). Cooldown and capacitor as other groups.
// Player rules (SIM-7, owner 2026-12-02): each mount tracks a missile for the weapon's acquire time before it fires, and a shot
// lands only on the shared intercept roll; a miss still spends the energy and the cooldown.
export function engageNpcPointDefense(world,dt){
  const intercepted=new Set();
  const missiles=world.shots.filter(shot=>shot.kind==='missile' && shot.lockId && (shot.interceptHealth ?? weapons[shot.weaponId].interceptHealth ?? 1)>0);
  if(!missiles.length)return intercepted;
  const claimed=new Set();
  for(const craft of trafficContacts(world)){
    if(craft.disabled || craft.destroyed || craft.docked || craft.jump || !(craft.hull>0) || !trafficWeapon(craft))continue;
    const groups=trafficGroups(craft);
    if(!groups.some(group=>group.arc==='pd') || partOut(craft,'turrets'))continue;
    const states=groupStates(world,craft,groups,dt);
    groups.forEach((group,i)=>{
      if(group.arc!=='pd')return;
      const weapon=group.weapon,ready=states[i].cooldown<=0;
      for(const mount of group.mounts){
        // Mounts keep tracking while the group cycles, as a player's turret does.
        const from=launchFrame(craft,mount.offset);
        const tracking=(craft.npcPdTracking??={})[mount.id]??={};
        let best=null;
        for(const shot of missiles){
          if(shot.lockId!==craft.id || shot.ownerId===craft.id || claimed.has(shot.id))continue;
          const range=length(between(from,shot));
          if(range>weapon.range)continue;
          const held=shot.id===tracking.targetId;
          if(!best || held && !best.held || held===best.held && range<best.range)best={shot,range,held};
        }
        if(!best){tracking.targetId=null;continue;}
        const {shot,range}=best,axis=unit(between(from,shot));
        claimed.add(shot.id);
        const acquisition=eliteAcquireTime(world,craft,{...weapon,mountId:mount.id},true,weapon.acquireSeconds);
        if(trackBearing(craft,tracking,{shot,axis},dt,acquisition)<1 || !ready || npcCapacitor(craft)<weapon.energyCost)continue;
        if(weapon.eliteId){
          const budget=states[i];
          if(weapon.ammo && !(budget.ammo>0))continue;
          const hit=performEliteIntercept(world,craft,mount.id,weapon,shot,budget,weapon.energyCost,()=>{
            Object.assign(launch(world,from,axis,weapon.id,craft.id,0,range,null,true),{muzzle:mount.offset,mountId:mount.id,sourceHullId:craft.hullId});
          });
          budget.cooldown=weapon.interceptCooldown??weapon.cooldown;
          if(shot.interceptHealth<=0)intercepted.add(shot.id);
          if(hit)recordImpact(world,{id:'missile-'+shot.id},craft.id,weapon.id,{x:shot.x,y:shot.y,z:shot.z},shot.interceptHealth<=0?'destruction':'armor');
          continue;
        }
        craft.capacitor-=weapon.energyCost;
        states[i].cooldown=weapon.cooldown;
        if(!interceptLands(world,craft.id,mount.id,weapon,shot)){
          Object.assign(launch(world,from,axis,weapon.id,craft.id,0,range,null,true),{muzzle:mount.offset,mountId:mount.id,sourceHullId:craft.hullId});
          continue;
        }
        shot.interceptHealth=(shot.interceptHealth ?? weapons[shot.weaponId].interceptHealth ?? 1)-weapon.damage;
        if(shot.interceptHealth<=0)intercepted.add(shot.id);
        Object.assign(launch(world,from,axis,weapon.id,craft.id,0,range,null,true),{muzzle:mount.offset,mountId:mount.id,sourceHullId:craft.hullId});
        recordImpact(world,{id:'missile-'+shot.id},craft.id,weapon.id,{x:shot.x,y:shot.y,z:shot.z},shot.interceptHealth<=0 ? 'destruction' : 'armor');
      }
    });
  }
  return intercepted;
}
