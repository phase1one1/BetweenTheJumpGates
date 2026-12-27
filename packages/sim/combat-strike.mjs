// Projectile launch, contact resolution, hit application, impact records and sustained beams (split from flight-combat.mjs, code moved unchanged).
import {planetWall} from './planet-flight.mjs';
import {noteClashHit} from './clash-aid.mjs';
import {openingExchange} from './route-battle-state.mjs';
import {recordNuclearLaunch} from './nuclear-launch-events.mjs';
import {damageAsteroid,rockBroken} from './asteroid-fracture.mjs';
import {combatAsteroids,MAX_ASTEROID_SPEED} from './outer-asteroids.mjs';
import {pilotDefeatTiming} from './pilot-defeat.mjs';
import {recordNpcDestruction} from './pilot-record.mjs';
import {hiredContacts,hireThreat,silentRunning} from './hired-contacts.mjs';
import {DISABLE_HULL_FRACTION,resolvePrizeDamage} from './boarding.mjs';
import {reportCivilianAssault} from './npc-captains.mjs';
import {admittedTargets,legalCandidates,recordPlayerHit,safeSpace,settleRecovery} from './space-law.mjs';
import {damageTypes,weapons} from './flight-content.mjs';
import {noteAllyFire} from './npc-engagement.mjs';
import {pilotSheltered} from './scene-hold.mjs';
import {immuneTo,friendlyFire,boardingGuard,takeAliveClamp,takeAliveGuard} from './named-killer.mjs';
import {crippleShip,noteWardHit} from './mission-cripple.mjs';
import {shroudHit,shroudMasked} from './mission-shroud.mjs';
import {holdClamp,withdrawClamp,withdrawing} from './mission-withdraw.mjs';
import {localContactPoint,projectileSweep} from './compound-sweep.mjs';
import {sweptContact} from './flight-collisions.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {stationBodies} from './station-bodies.mjs';
import {destroyShip,reactToAttack,trafficContacts} from './flight-traffic.mjs';
import {distressHit} from './distress-rescue.mjs';
import {slugTravelLimit} from './accelerator-rating.mjs';
import {recordPilotDamage} from './damage-log.mjs';
import {measuredPilots} from './pilot-observer.mjs';
import {creditHit} from './hit-credit.mjs';
import {delayNpcShields} from './npc-shields.mjs';
import {heldForWing,noteDefenseDamage,noteGridImpact} from './mission-defense.mjs';
import {spotPoint,wearPart} from './capital-parts.mjs';
import {shieldBubbleActive,shieldBubbleEntry,shotProfile} from './hit-volumes.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import * as traits from './unique-weapon-traits.mjs';
import {traitHitBegin,traitHitEnd} from './unique-traits.mjs';
import {length,between,dot,unit,launchFrame,along} from './combat-math.mjs';
import {guide} from './missile-guidance.mjs';
import {eliteAfterHit,eliteBeforeHit,eliteBeamMiss} from './elite-weapon-runtime.mjs';
import {eliteUtilityArmorScale,eliteUtilityShieldOverflow,eliteUtilityShieldDelay,eliteUtilityDamaged,eliteAuxPulseBefore,eliteAuxPulseAfter} from './elite-utility-traits.mjs';
import {noteEliteMageHullHit} from './elite-mage-tools.mjs';
import {eliteSystemHitBegin,eliteSystemHitEnd,eliteSystemShieldDamage,eliteSystemShieldDelay} from './elite-system-traits.mjs';
import {beamCone,beamRadiusAt} from './beam-aim.mjs';
import {centerSight,SWIVEL_CONE_DEGREES} from './fixed-weapon-sight.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {lockCapOf} from './lock-cap.mjs';
export function damageAtRange(weapon,range){
  if(weapon.primitive==='guided_projectile')return weapon.damage;
  const knee=weapon.falloffRange ?? weapon.range;
  const atKnee=weapon.falloffDamage ?? weapon.endDamage;
  let damage;
  if(range<=knee || knee===weapon.range){
    const progress=Math.max(0,Math.min(1,(range-weapon.fullRange)/(knee-weapon.fullRange || 1)));
    damage=weapon.damage*(1-(1-atKnee)*progress);
  } else {
    const progress=Math.min(1,(range-knee)/(weapon.range-knee));
    damage=weapon.damage*(atKnee+(weapon.endDamage-atKnee)*progress);
  }
  if(weapon.trainingDamage?.recovery)damage=Math.min(weapon.damage,damage+Math.max(0,weapon.damage-damage)*weapon.trainingDamage.recovery);
  if(weapon.trainingDamage?.close && weapon.range>0)damage*=1+weapon.trainingDamage.close*Math.max(0,Math.min(1,(.5-range/weapon.range)/.25));
  return damage;
}
// Rock integrity is a separate budget from ship hulls: a weapon may split rocks
// harder than it hurts ships (B-R1). Absent or invalid rockDamage means x1.
export function rockDamageAtRange(weapon,range){
  const multiplier=Number.isFinite(weapon.rockDamage) && weapon.rockDamage>0 ? weapon.rockDamage : 1;
  return damageAtRange(weapon,range)*multiplier;
}
// source (optional) feeds the pilot's death report: {world,kind?,attackerId?,attacker?,weaponName?}.
export function applyHit(target,weapon,range,contact,source) {
  if(target.scriptedHullFloor&&target.disabled)return;
  if(pilotSheltered(source?.world,target))return 'shield'; // he is watching a story shot (scene-hold.mjs)
  // A pilot's fire on a mission ally, counted before any immunity (the `friendlyFire` trigger): a canon ship takes no damage and still calls.
  if(target.missionEntity&&!target.missionHostile&&!weapon.shieldPulse&&source?.kind!=='collision'&&source?.world?.pilots?.has(source.attackerId))
    noteAllyFire(source.world,target,damageAtRange(weapon,range));
  if(immuneTo(target,source?.attackerId)||friendlyFire(target,source?.world,source?.attackerId)){
    if(!weapon.shieldPulse)noteWardHit(target,source,damageAtRange(weapon,range));
    // Spawn field `partsRecover`: the ship itself is untouchable, but its parts can be silenced for a time.
    if(target.partsRecover>0&&!weapon.shieldPulse&&!friendlyFire(target,source?.world,source?.attackerId)&&
      hitPart(target,weapon,contact,source,damageAtRange(weapon,range)*damageTypes[weapon.damageType].hull))return 'armor';
    return 'shield';
  }
  if(openingExchange(target,source))return 'shield'; // a battle still waiting for a pilot (route-battle-state.mjs)
  if(shroudHit(target))return 'shroud'; // a shrouded mission hull (mission-shroud.mjs): hits pass through it until a designation unmasks it
  if(withdrawing(target))return 'shield'; // a mission ship that has reached its `withdrawAt` threshold takes no further damage while it jumps out (mission-withdraw.mjs)
  if(boardingGuard(target))return 'shield'; // an open boarding channel shields its prize from all fire
  if(takeAliveGuard(target,source?.world))return 'shield'; // just disabled, and wanted alive: the rest of the salvo does nothing (named-killer.mjs)
  // Pulse strength is already in shield HP. Respect hit immunity and credit, but never
  // run a second set of hit reactions, multiply the damage or touch the lower layers.
  if(weapon.shieldPulse){
    if(!(target.shield>0 && weapon.damage>0))return;
    const before=source && target.account ? [target.shield,target.armor,target.hull] : null;
    const removed=Math.min(target.shield,weapon.damage);
    target.shield-=removed;
    delayNpcShields(target);
    recordDamage(target,weapon,source,before,removed,target.hull);
    return 'shield';
  }
  let damage=damageAtRange(weapon,range);
  if(target.designatedSeconds>0&&target.designatedMultiplier>1)damage*=target.designatedMultiplier;// designated by a pilot (target-designation.mjs)
  const eliteDefense=eliteSystemHitBegin(target,weapon,source,contact,damage);
  if(eliteDefense?.absorbed)return 'shield';
  const oldHull=target.hull,armorBefore=target.armor,oldPool=target.shield+target.armor+target.hull;
  const before=source && target.account ? [target.shield,target.armor,target.hull] : null;
  const trait=traitHitBegin(target,weapon,source,damage); // unique-traits hook
  if(trait?.absorbed)return 'shield';
  if(trait)damage=trait.damage;
  let impactLayer;
  for (const layer of ['shield','armor','hull']) {
    const factor=damageTypes[weapon.damageType][layer]*(layer==='shield' ? weapon.shieldDamageFactor ?? 1 :
      layer==='armor' && (weapon.signatureTrait!=='kiln'||weapon.kilnHot) ? (weapon.armorPower??100)/100 : 1);
    const layerBefore=target[layer];
    const armorScale=layer==='armor' && target.armor>0 ? eliteUtilityArmorScale(source?.world,target,source) : 1;
    const defense=layer==='shield' ? eliteSystemShieldDamage(target,weapon,source,damage,factor) : undefined;
    if (defense) damage=defense.damage;
    const scale=(defense?.scale ?? 1)*armorScale*(trait?.armor&&layer==='armor'&&target.armor>0?trait.armor():1); // unique-traits hook: armour plate
    const removed=Math.min(target[layer],damage*factor*scale);
    target[layer]-=removed;
    if(removed>0) impactLayer ??= layer;
    damage=Math.max(0,damage-removed/(factor*scale));
    if(layer==='shield' && layerBefore>0 && target.shield===0)damage=eliteUtilityShieldOverflow(source?.world,target,damage,factor);
    if (!damage) break;
  }
  if(trait)traitHitEnd(trait,target,source,impactLayer); // unique-traits hook
  if(!target.account)hitPart(target,weapon,contact,source,armorBefore-target.armor+oldHull-target.hull);
  if(impactLayer && source?.world)eliteUtilityDamaged(source.world,target);
  eliteSystemHitEnd(target,weapon,source,eliteDefense,impactLayer);
  if(target.hull<oldHull && target.account && source?.world)noteEliteMageHullHit(source.world,target);
  if(target.withdrawAt>0)withdrawClamp(target); // `withdrawAt` spawn field: never below the threshold, however big the hit (mission-withdraw.mjs)
  if(target.jumpOutAt>0&&source?.world&&!source.world.pilots?.has(source.attackerId)&&heldForWing(source.world,target))holdClamp(target,oldPool);
  takeAliveClamp(target,source?.world,target.maxHull*DISABLE_HULL_FRACTION,source?.attackerId,armorBefore-target.armor+oldHull-target.hull); // `takeAlive`: the disabling hit never destroys it
  // Physical damage counts up to the reserve. Only a scripted fatal hit can finish the disabled hull.
  if(target.scriptedHullFloor&&target.hull<=Math.max(1,Math.round(target.maxHull*target.scriptedHullFloor)))crippleShip(target,target.scriptedHullFloor);
  if(contact && !impactMute && target.hull<oldHull && Number.isFinite(contact.x) && Number.isFinite(target.x)){
    const point=localContactPoint(target,contact).map(n=>Math.round(n*10)/10);
    const marks=target.hullScars ?? [];
    const id=(marks.at(-1)?.id ?? 0)+1;
    const size=Math.min(6,.85+Math.sqrt(oldHull-target.hull)*.38);
    // Repeated fire at one plate enlarges that burn without laying down coplanar decals.
    const near=marks.find(m=>Math.hypot(...point.map((v,i)=>v-m.point[i]))<size*.38);
    // A `battleDamage` ship arrives with wounds larger than any real hit leaves: they stay, at full size, while fresh hits rotate through the other places.
    const old=target.battleDamage>0?marks.filter(m=>m.id<=target.battleScars):[];
    if(!old.includes(near)){
      const fresh=marks.filter(m=>m!==near&&!old.includes(m));
      target.hullScars=[...old,...fresh.slice(-Math.max(1,5-old.length)),{id,point,size:near?Math.min(6,Math.max(near.size,size)*1.12):size}];
    }
  }
  if ('hp' in target) target.hp=target.hull;
  if(impactLayer)delayNpcShields(target);
  recordDamage(target,weapon,source,before,oldPool-(target.shield+target.armor+target.hull),oldHull);
  if (impactLayer && target.shieldRestartRemaining>0) {
    target.shieldRestartRemaining=0;
    target.combatReadout='Emergency shield relay interrupted';
  }
  return impactLayer;
}

// A hit near a part of a capital ship wears that part too (capital-parts.mjs). The one that finishes it leaves a `part` impact for the effect and the notice.
function hitPart(target,weapon,contact,source,damage){
  const hit=wearPart(target,contact,damage),world=source?.world;
  if(hit?.out&&world?.impacts)world.impacts.push({id:++world.serial,tick:world.tick,ownerId:source.attackerId,targetId:target.id,targetName:target.name,
    weaponId:weapon.id,layer:'part',part:hit.kind,localPoint:[...hit.spot],...spotPoint(target,hit.spot),expiresAt:world.tick+IMPACT_LIFE_TICKS});
  return hit;
}

function recordDamage(target,weapon,source,before,removed,oldHull){
  if(before)recordPilotDamage(target,source,before,weapon);
  else if(source?.attackerId!==undefined && !target.account){
    creditHit(target,source.attackerId,removed,oldHull);
    if(removed>0&&source.world?.pilots?.has(source.attackerId))target.stung=true;// its crew may slip aside (npc-maneuver.mjs)
    noteDefenseDamage(source.world,target,source.attackerId,removed);
  }
}

// `cone` (optional, from beamCone): the hit radius grows with the candidate's distance along the ray, so a beam's aim tolerance is an angle.
export function contactDistance(from,axis,target,distance,radius,starts,shieldVolume=false,cone) {
  if(cone && Number.isFinite(target.x)){
    const ahead=(target.x-from.x)*axis.x+(target.y-from.y)*axis.y+(target.z-from.z)*axis.z;
    radius=beamRadiusAt({...cone,base:Math.max(cone.base,radius)},Math.min(ahead,distance));
  }
  const end=along(from,axis,distance),boxes=target.boxes ?? shipBoxes(target),start=starts?.get(target.id) || target;
  let fraction=projectileSweep(from,end,start,target,boxes,radius);
  // A raised shield is a forgiving bubble around the hull; hull boxes are the precise phase.
  if(shieldVolume && shieldBubbleActive(target))fraction=Math.min(fraction,shieldBubbleEntry(from,end,start,target,boxes,radius));
  return Number.isFinite(fraction) ? fraction*distance : Infinity;
}
function selectedGunContact(world,pilot,licenses){
  const key=pilot.input?.pdTarget??'',separator=key.indexOf(':');
  if(separator<0)return;
  const group=key.slice(0,separator),id=key.slice(separator+1);
  if(group==='targets')return world.targets.find(target=>target.id===id);
  if(group==='traffic')return trafficContacts(world).find(target=>target.id===id);
  if(group==='pilots' && id!==pilot.id && licenses && Object.hasOwn(licenses,id))return world.pilots.get(id);
}

// Correct muzzle separation only when the shared sight already overlaps the selected contact or its lead.
// The convergence point stays on the pilot's bore, preserving offsets from the target's centre.
// `swivel` (from fixed-weapon-sight swivels): a projectile gun fired with a beam also turns up to SWIVEL_CONE_DEGREES to the
// intercept of the hull point the sight is on, when the sight is over the hull but not over the lead.
export function convergedDirection(world,pilot,from,weapon,licenses,swivel=false){
  const target=selectedGunContact(world,pilot,licenses);
  if(!target || target.oreRock || target.destroyed || target.docked || target.jump || target.inTransit || target.hull<=0 ||
    target.hp===0 || (target.disabled && !target.boardable) || shroudMasked(target))return;
  const sight=centerSight(pilot);
  if(length(between(sight,target))>lockCapOf(pilot))return;
  const beam=weapon.primitive==='beam',velocity=[target.vx??0,target.vy??0,target.vz??0];
  const lead=beam ? target : projectileLead(sight,pilot,target,velocity,weapon);
  const depth=lead ? dot(between(sight,lead),sight.direction) : 0;
  const profile=shotProfile(world,pilot.id,weapon);
  const overLead=lead && depth>0 && depth<=weapon.range && Number.isFinite(contactDistance(sight,sight.direction,
    beam ? target : {...target,x:lead.x,y:lead.y,z:lead.z},weapon.range,profile.radius,undefined,profile.shieldVolume,beamCone(profile)));
  if(!overLead)return swivel && !beam ? swivelDirection(sight,pilot,from,weapon,target,velocity,profile) : undefined;
  const point=along(sight,sight.direction,depth);
  // Reuse the intercept from each muzzle for moving contacts, carrying the manual offset along with them.
  const aimed=beam ? point : projectileLead(from,pilot,{
    x:target.x+point.x-lead.x,y:target.y+point.y-lead.y,z:target.z+point.z-lead.z,
  },velocity,weapon);
  if(!aimed)return;
  const delta=between(from,aimed);
  if(dot(delta,sight.direction)>0 && (!beam || length(delta)<=weapon.range))return unit(delta);
}
// The sight is over the selected hull as a beam would test it: aim the gun at where that hull point will be.
function swivelDirection(sight,pilot,from,weapon,target,velocity,profile){
  const depth=dot(between(sight,target),sight.direction);
  if(!(depth>0))return;
  const beamLike={...profile,primitive:'beam'};
  if(!Number.isFinite(contactDistance(sight,sight.direction,target,weapon.range,profile.radius,undefined,profile.shieldVolume,beamCone(beamLike))))return;
  const to=projectileLead(from,pilot,along(sight,sight.direction,depth),velocity,weapon);
  if(!to)return;
  const aim=unit(between(from,to));
  if(dot(aim,sight.direction)>=Math.cos(SWIVEL_CONE_DEGREES*Math.PI/180))return aim;
}
export function combatCandidates(world,licenses) {
  return [...world.targets,...trafficContacts(world),...legalCandidates(world,licenses)]
    .filter(candidate=>candidate.hp!==0 && candidate.hull!==0 && (!candidate.disabled || candidate.boardable || candidate.account));
}
// `ownBody` (optional): the id of the station body the shot leaves from. A station battery fires from its own hull, so that body never stops it.
export function closestContact(world,from,axis,limit,weapon,licenses,starts,targets=combatCandidates(world,licenses),ownBody) {
  // The planet is solid (owner 2026-12-03): nothing is struck, and no beam or hitscan reaches, beyond its surface.
  const wall=planetWall(world,from,axis,limit);
  if(wall!==null)limit=wall;
  let range=Infinity, target;
  const cone=beamCone(weapon);
  for (const candidate of [...stationBodies(world),...targets]) {
    if(ownBody!==undefined && candidate.id===ownBody)continue;
    const entry=contactDistance(from,axis,candidate,limit,weapon.radius,starts,weapon.shieldVolume,cone);
    if (Number.isFinite(entry) && (entry<range || (entry===range && candidate.id<target.id))) {range=entry;target=candidate;}
  }
  const end=along(from,axis,limit);
  const outer=combatAsteroids(world,along(from,axis,limit*.5),limit*.5+weapon.radius+MAX_ASTEROID_SPEED/TICK_HZ);
  for(const rock of outer){
    if(rockBroken(world,rock))continue;
    const previous=starts && rock.vx!==undefined ? {x:rock.x-rock.vx/TICK_HZ,y:rock.y-rock.vy/TICK_HZ,z:rock.z-rock.vz/TICK_HZ} : rock;
    const entry=sweptContact(from,end,previous,rock,rock.radius+weapon.radius)*limit;
    if(entry<range){range=entry;target=rock;}
  }
  return {target,range:target ? range : limit};
}
// A station battery's id is `station:<portId>:<battery>` (named-killer.mjs killerId): its port is the body it fires from.
export const stationOfShooter=owner=>typeof owner==='string'&&owner.startsWith('station:')?owner.split(':')[1]:undefined;
export function traceBeam(world,owner,from,axis,limit,weapon,licenses,targets){
  const solid=closestContact(world,from,axis,limit,weapon,licenses,undefined,targets,stationOfShooter(owner));
  if(weapon.trackingTurret)return solid;
  const missile=firstMissile(world,owner,from,axis,limit,weapon.radius,0);
  if(!missile || missile.distance>=solid.range)return solid;
  hitMissile(world,missile.shot,owner,weapon,missile.distance,along(from,axis,missile.distance));
  return {range:missile.distance,intercept:true};
}
// A sustained beam strikes every tick but only shows sparks and scars a few times a second.
let impactMute=false;
const IMPACT_LIFE_TICKS=9; // how long an impact record stays in the world snapshot (0.3 s at TICK_HZ)
// Muted shield breaks reach the renderer without becoming gameplay hits.
// Negative IDs are stable across seat snapshots, disjoint from world.serial
// and ignored by the audio high-water mark. Keep them out of saves as well.
const beamBreaks=new WeakMap();
const MAX_BEAM_BREAKS=128;
function queueBeamBreak(world,impact){
  let queue=beamBreaks.get(world);
  if(!queue){queue={id:0,events:[]};beamBreaks.set(world,queue);}
  if(queue.events.length>=MAX_BEAM_BREAKS)queue.events.shift();
  impact.id=--queue.id;
  queue.events.push({after:world.serial,impact});
}
export function expireBeamBreaks(world){
  const events=beamBreaks.get(world)?.events;
  while(events?.length && events[0].impact.expiresAt<=world.tick)events.shift();
}
// Preserve contact order, including when a later hit kills the same target.
export function visibleImpacts(world){
  const events=beamBreaks.get(world)?.events;
  if(!events?.length)return world.impacts;
  const result=[];
  let i=0;
  for(const hit of world.impacts){
    while(i<events.length && events[i].after<hit.id)result.push(events[i++].impact);
    result.push(hit);
  }
  while(i<events.length)result.push(events[i++].impact);
  return result;
}
export function recordImpact(world,target,ownerId,weaponId,point,layer,shieldBefore) {
  // A beam's ordinary sparks are throttled. Preserve the single contact
  // that actually depleted the shield, even if it also reached armour.
  const shieldBreak=shieldBefore>0 && target.shield===0;
  if (!layer || (impactMute && !shieldBreak)) return;
  const localPoint=!target.boxes && Number.isFinite(target.x) ? localContactPoint(target,point) : undefined;
  const impact={id:impactMute?0:++world.serial,tick:world.tick,ownerId,targetId:target.id,weaponId,layer,localPoint,
    ...(shieldBreak && {shieldBreak:true}),
    ...(layer==='shield' && {targetFaction:target.fleetFaction ?? target.faction,targetHullId:target.account ? target.hullId : undefined}),
    ...point,expiresAt:world.tick+IMPACT_LIFE_TICKS};
  if(impactMute)queueBeamBreak(world,impact);
  else world.impacts.push(impact);
}
// UNIQUE TRAIT HOOK: a weapon Unique's signature trait adjusts the hit before it lands and books it afterwards (unique-weapon-traits.mjs).
function eliteStrike(world,owner,target,weapon,range,shot,apply) {
  if ((!weapon.eliteId && !shot?.eliteFocusPulse) || !owner) return apply(weapon);
  const shield=target.shield,armor=target.armor,hull=target.hull;
  const rock=target.oreRock && !rockBroken(world,target);
  const before=eliteBeforeHit(world,owner,weapon,target,range,shot);
  const boost=eliteAuxPulseBefore(world,owner,target,shot);
  const result=apply(boost===1?before.weapon:{...before.weapon,damage:before.weapon.damage*boost});
  const hitShield=target.shield<shield,hitArmor=target.armor<armor;
  const landed=hitShield || hitArmor || target.hull<hull || rock;
  eliteAfterHit(world,owner,weapon,target,range,{landed,shield:hitShield,armor:hitArmor,trigger:before.trigger},shot);
  eliteAuxPulseAfter(world,owner,target,shot,landed,boost>1);
  return result;
}

export function strikeContact(world,drone,pilotId,weapon,range,licenses,point,account,ownerKey,shot) {
  if (weapon.eliteId || shot?.eliteFocusPulse) return eliteStrike(world,world.pilots.get(pilotId),drone,weapon,range,shot,
    (active)=>strikeContactBase(world,drone,pilotId,active,range,licenses,point,account,ownerKey));
  if(!weapon.signatureTrait)return strikeContactBase(world,drone,pilotId,weapon,range,licenses,point,account,ownerKey);
  const pilot=world.pilots.get(pilotId);
  strikeContactBase(world,drone,pilotId,traits.beforeHit(world,pilot,weapon,drone,range),range,licenses,point,account,ownerKey);
  traits.afterHit(world,pilot,weapon,drone,range,point);
}
export function strikeContactBase(world,drone,pilotId,weapon,range,licenses,point,account,ownerKey) {
  if(drone.oreRock){
    const layer=damageAsteroid(world,drone,rockDamageAtRange(weapon,range),world.pilots.get(pilotId));
    recordImpact(world,drone,pilotId,weapon.id,point,layer);
    return;
  }
  if (drone.boxes) {recordImpact(world,drone,pilotId,weapon.id,point,'structure');return;}
  const shieldBefore=drone.shield;
  if (drone.account) {
    const attacker=world.pilots.get(pilotId);
    if(!attacker || !licenses?.[drone.id] || safeSpace(world,attacker))return;
    const hullBefore=drone.hull;
    recordImpact(world,drone,pilotId,weapon.id,point,applyHit(drone,weapon,range,point,{world,attackerId:pilotId}),shieldBefore);
    drone.shieldDelay=eliteUtilityShieldDelay(drone,eliteSystemShieldDelay(drone,1.4,world));
    recordPlayerHit(world,attacker,drone,licenses[drone.id].mode,hullBefore-drone.hull);
    resolvePrizeDamage(world,drone,hullBefore);
    return;
  }
  const hullBefore=drone.hull,healthBefore=hullBefore+(drone.armor??0)+(drone.shield??0),downBefore=drone.disabled||hullBefore<=0;
  recordImpact(world,drone,pilotId,weapon.id,point,applyHit(drone,weapon,range,point,{world,attackerId:pilotId}),shieldBefore);
  const attacker=world.pilots.get(pilotId);
  if(!downBefore && drone.fleetFaction)noteClashHit(world,attacker,drone,healthBefore-(Math.max(0,drone.hull)+(drone.armor??0)+(drone.shield??0)));
  if(account && (!attacker || drone.disabled))reportCivilianAssault(world,drone,attacker ?? {id:ownerKey ?? pilotId,account});
  // A fired round can finish its flight after the pilot leaves. Keep its reactor
  // chain player-caused even when the original seat no longer exists.
  const authority=!attacker && account?{instigator:pilotId,generation:account.shipGeneration ?? 0}:undefined;
  if(attacker && drone.frontierEventId){
    distressHit(world,attacker,drone);
    if(drone.frontierRole==='raider' && !drone.disabled && !drone.withdrawal){
      drone.aggressor=pilotId;drone.npcTarget=null;
    }
  }
  recordNpcDestruction(world,account,drone,hullBefore,attacker?.legalId ?? ownerKey ?? pilotId);
  if (!('hp' in drone)) {
    const resolved=resolvePrizeDamage(world,drone,hullBefore);
    if(!downBefore)reactToAttack(world,drone,world.pilots.get(pilotId),healthBefore-(drone.hull+(drone.armor??0)+(drone.shield??0)),drone.disabled||drone.hull<=0);
    if(resolved)return;
    if (drone.hull<=0) destroyShip(world,drone,pilotId,authority);
    return;
  }
  if(resolvePrizeDamage(world,drone,hullBefore))return;
  if(drone.hull<=0){destroyShip(world,drone,pilotId,authority);return;}

  if (drone.aggressor!==pilotId) drone.responseDelay=0.85;
  drone.aggressor=pilotId;
}
// Sustained beams (weapon.beamSeconds) are one shot that lives for the whole discharge. Every tick it is re-aimed
// (a pilot's beam follows its manual sight; an NPC beam slews toward its victim at beamTurnRate), traced to the
// first station or rock, and strikes every hull on that line for its share of the beam's damage. The shot's total
// is weapon.damage delivered over beamSeconds, so a target held in the beam takes damage/beamSeconds each second.
export const BEAM_SPARK_TICKS=4;
const BEAM_FALLBACK_TURN=.6;
export function launchSustainedBeam(world,from,ownerId,weapon,extra){
  const {axis=from.direction,...fields}=extra;
  const shot=launch(world,from,axis,weapon.id,ownerId,0,weapon.range,null,false);
  Object.assign(shot,fields,{sustained:true,life:weapon.beamSeconds,span:weapon.beamSeconds,age:0,sparkTick:0,damage:weapon.damage});
  sustainedBeamStep(world,shot,weapon,0);
  return shot;
}
function beamOwner(world,id){
  return world.pilots.get(id) ?? world.targets.find(t=>t.id===id) ?? trafficContacts(world).find(c=>c.id===id);
}
function beamCanFire(craft){
  return craft && craft.hull>0 && !craft.disabled && !craft.docked && !craft.jump && !craft.destroyed && !craft.inTransit &&
    !craft.trainingRecoverySeconds && craft.withdrawal!=='transit';
}
// Fire laid on a point of a port or a planet (`shot.ground`, npc-firing.mjs): it ends at the first building or the ground there and hurts no ship.
// The impact is marked `ground`, so the client can show it from kilometres away (ground-hits.js).
export function groundImpact(world,shot,point,damage=0){
  noteGridImpact(world,shot.ground.portId,shot.ownerId,damage);
  world.impacts.push({id:++world.serial,tick:world.tick,ownerId:shot.ownerId,targetId:'station:'+shot.ground.portId,weaponId:shot.weaponId,layer:'structure',ground:true,
    x:point.x,y:point.y,z:point.z,expiresAt:world.tick+IMPACT_LIFE_TICKS});
  return false;
}
const GROUND_SPARK_TICKS=12;
function groundBeamStep(world,shot,base,from,dt){
  const axis=unit(between(from,shot.ground)),weapon={...base,id:shot.weaponId,damage:shot.damage};
  shot.direction=axis;shot.yaw=Math.atan2(axis.x,axis.z);shot.pitch=Math.asin(Math.max(-1,Math.min(1,axis.y)));
  shot.range=Math.min(closestContact(world,from,axis,weapon.range,weapon,undefined,undefined,[],shot.ground.portId).range,length(between(from,shot.ground)));
  shot.impact=true;
  if(dt>0&&shot.sparkTick++%GROUND_SPARK_TICKS===0)groundImpact(world,shot,along(from,axis,shot.range),shot.damage*Math.min(1,GROUND_SPARK_TICKS*dt/shot.span));
  return true;
}
export function sustainedBeamStep(world,shot,base,dt){
  const owner=beamOwner(world,shot.ownerId),pilotOwned=world.pilots.has(shot.ownerId);
  if(!beamCanFire(owner) || (pilotOwned && (owner.account.shipGeneration || 0)!==shot.ownerGeneration))return false;
  const from=launchFrame(owner,shot.muzzle);
  const licenses=pilotOwned ? admittedTargets(world,owner) : undefined;
  let victim;
  shot.x=from.x;shot.y=from.y;shot.z=from.z;
  if(pilotOwned){
    const direction=shot.centerSight && convergedDirection(world,owner,from,base,licenses);
    shot.focused=!!direction;
    shot.direction=direction || from.direction;
  }
  else if(shot.ground)return groundBeamStep(world,shot,base,from,dt);
  else{
    victim=beamOwner(world,shot.victimId);
    if(!beamCanFire(victim) || safeSpace(world,victim))return false;
    guide(shot,{x:victim.x+shot.aimOffset.x,y:victim.y+shot.aimOffset.y,z:victim.z+shot.aimOffset.z},
      {turnRate:base.beamTurnRate ?? BEAM_FALLBACK_TURN},dt);
  }
  const axis=shot.direction;
  shot.yaw=Math.atan2(axis.x,axis.z);shot.pitch=Math.asin(Math.max(-1,Math.min(1,axis.y)));
  const profile=shotProfile(world,shot.ownerId,{...base,id:shot.weaponId,damage:shot.damage});
  const share=dt>0 ? Math.min(dt,shot.life)/shot.span : 0;
  const tick=share>0 ? {...profile,damage:shot.damage*share,mountId:shot.mountId} : profile;
  // Stations and rocks stop the beam; hulls on the line do not. A live missile in the line is burned first.
  const solid=closestContact(world,from,axis,profile.range,profile,licenses,undefined,[]);
  let reach=solid.range,blocker=solid.target;
  const missile=firstMissile(world,shot.ownerId,from,axis,reach,profile.radius,0);
  if(missile){
    reach=missile.distance;blocker=undefined;
    if(share>0)hitMissile(world,missile.shot,shot.ownerId,tick,reach,along(from,axis,reach));
  }
  const hits=[],cone=beamCone(profile);
  for(const candidate of pilotOwned ? combatCandidates(world,licenses) : [victim]){
    const entry=contactDistance(from,axis,candidate,reach,profile.radius,undefined,profile.shieldVolume,cone);
    if(Number.isFinite(entry))hits.push({candidate,entry});
  }
  hits.sort((a,b)=>a.entry-b.entry || (a.candidate.id<b.candidate.id ? -1 : 1));
  if(blocker)hits.push({candidate:blocker,entry:reach});
  shot.range=reach;shot.impact=hits.length>0 || !!missile;
  if(share>0){
    impactMute=shot.sparkTick++%BEAM_SPARK_TICKS!==0;
    try{
      for(const {candidate,entry} of hits){
        const point=along(from,axis,entry);
        const context=tick.eliteId ? {...shot,contactSeconds:dt} : undefined;
        if(pilotOwned)strikeContact(world,candidate,shot.ownerId,tick,entry,licenses,point,owner.account,undefined,context);
        else{
          if(candidate===victim)measuredPilots?.get(victim)?.contact(shot);
          strikeNpcResponse(world,shot.ownerId,candidate,victim,tick,entry,point,context);
        }
      }
    }finally{impactMute=false;}
  }
  return true;
}
export function launch(world,from,axis,weaponId,ownerId,speed,distance,lockId=null,impact=false) {
  const weapon=weapons[weaponId];
  if(weapon.primitive==='charged_projectile')distance=Math.min(distance,slugTravelLimit(from,axis));
  const shot={id:++world.serial,ownerId,weaponId,primitive:weapon.primitive,
    kind:weapon.primitive==='guided_projectile' ? 'missile' : weapon.ammo || weapon.damageType==='impact' || weapon.damageType==='penetrator' ? 'kinetic' : 'energy',
    x:from.x,y:from.y,z:from.z,yaw:Math.atan2(axis.x,axis.z),pitch:Math.asin(Math.max(-1,Math.min(1,axis.y))),
    direction:axis,speed,launchSpeed:speed,range:distance,traveled:0,life:weapon.flashSeconds || 0,lockId,impact,birthTick:world.tick};
  world.shots.push(shot);
  recordNuclearLaunch(world,shot,weapon);
  return shot;
}
// Projectiles keep the shooter's full velocity (owner 2026-11-29). The round leaves at muzzle speed along `aim` plus the shooter's own
// velocity, so it flies along the vector sum at that world speed. Weapon range is a flight TIME (range / muzzle speed), not a distance: the
// world-space fuse is stretched by the speed ratio, so a charging ship reaches further and a retreating one shorter. `flightScale` (muzzle
// speed / world speed) converts distance flown back to the muzzle-frame range the damage falloff is written in, i.e. falloff is by time.
export function launchInheriting(world,from,aim,weaponId,ownerId,muzzleSpeed,range,shooter,lockId=null){
  const velocity={x:(shooter.vx||0)+aim.x*muzzleSpeed,y:(shooter.vy||0)+aim.y*muzzleSpeed,z:(shooter.vz||0)+aim.z*muzzleSpeed};
  const worldSpeed=length(velocity);
  if(!(muzzleSpeed>0) || worldSpeed<1)return launch(world,from,aim,weaponId,ownerId,muzzleSpeed,range,lockId);
  const shot=launch(world,from,unit(velocity),weaponId,ownerId,worldSpeed,range*worldSpeed/muzzleSpeed,lockId);
  shot.flightScale=muzzleSpeed/worldSpeed;
  return shot;
}
// A pulse remembers exactly which hull it touched, even if the strike did no damage.
// The binding expires with the shot and never enters a save.
const pulseContacts=new WeakMap();
export function publicPulseContacts(world,traffic) {
  if(!world.shots.some(shot=>pulseContacts.has(shot)))return ()=>undefined;
  const visible=target=>!shroudMasked(target) && !target.docked && !target.jump && !target.destroyed && (target.hull??target.hp)!==0 &&
    !target.trainingRecoverySeconds && !target.missionDeparted && !target.inTransit && target.withdrawal!=='transit' &&
    target.missionGateIncoming?.phase!=='waiting';
  const live=new Set([...world.pilots.values(),...world.targets,...traffic].filter(visible));
  return shot=>{
    const contact=pulseContacts.get(shot);
    if(!contact || !live.has(contact.target) || contact.target.hullId!==contact.hullId ||
       contact.target.account?.shipGeneration!==contact.generation)return undefined;
    return contact.point;
  };
}

export function fireBeamPulse(world,pilot,weapon,from,licenses,focused=false){
  const hit=traceBeam(world,pilot.id,from,from.direction,weapon.range,shotProfile(world,pilot.id,weapon),licenses);
  const target=hit.target;
  const point=target && along(from,from.direction,hit.range);
  const hullId=target?.hullId,generation=target?.account?.shipGeneration;
  const local=target && Number.isFinite(target.hull??target.hp) && !target.boxes && !target.oreRock && !shroudMasked(target)
    ? localContactPoint(target,point) : undefined;
  if(target)strikeContact(world,target,pilot.id,weapon,hit.range,licenses,point,pilot.account);
  const shot=Object.assign(launch(world,from,from.direction,weapon.id,pilot.id,0,hit.range,null,!!target || hit.intercept===true),
    {muzzle:weapon.offset,sourceHullId:pilot.hullId,mountId:weapon.mountId,...(focused && {focused})});
  if(local?.every(Number.isFinite))pulseContacts.set(shot,{target,generation,hullId,point:[target.id,...local]});
  if(weapon.eliteId && !hit.target)eliteBeamMiss(world,pilot,weapon);
  if(weapon.signatureTrait)traits.onBeamPulse(world,pilot,weapon,hit.target); // UNIQUE TRAIT HOOK
}

export function firstMissile(world,ownerId,from,axis,distance,radius,dt,previousTravel=0) {
  const end=along(from,axis,distance);
  let best;
  for(const shot of world.shots){
    if(shot.kind!=='missile' || shot.ownerId===ownerId || shot.interceptHealth<=0)continue;
    const travel=Math.min(shot.speed*dt,shot.range-shot.traveled);
    const next=along(shot,shot.direction,travel);
    // A pilot can graze a locked inbound round with the reticle. Limit the
    // allowance at long range and keep close misses and intervening hulls real.
    const pilotDefense=shot.lockId===ownerId && world.pilots.has(ownerId);
    const distanceFromMuzzle=previousTravel+length(between(from,shot));
    const aimAllowance=pilotDefense ? Math.min(8,distanceFromMuzzle*.005) : 0;
    const t=sweptContact(from,end,shot,next,radius+weapons[shot.weaponId].radius*1.5+aimAllowance);
    if(Number.isFinite(t) && (!best || t*distance<best.distance))best={shot,distance:t*distance};
  }
  return best;
}
export function hitMissile(world,missile,ownerId,weapon,range,point) {
  const hp=missile.interceptHealth ?? weapons[missile.weaponId].interceptHealth ?? 1;
  // A heavy casing needs two ordinary pulses or one heavy hit. Beam falloff also applies here.
  if(!traits.shrugOff(world,missile))missile.interceptHealth=hp-damageAtRange(weapon,range)/10; // UNIQUE TRAIT HOOK (Hardened)
  recordImpact(world,{id:'missile-'+missile.id},ownerId,weapon.id,point,missile.interceptHealth<=0?'destruction':'armor');
}
export function recoverFromNpcDefeat(world,pilot,authority) {
  if (pilot.hull>0 || pilot.trainingRecoverySeconds>0) return;
  destroyShip(world,pilot,null,authority);
  for (const other of world.targets) if (other.aggressor===pilot.id) other.aggressor=null;
  pilot.account.shipGeneration=(pilot.account.shipGeneration || 0)+1;
  pilot.damageChain=[];
  pilot.trainingRecoverySeconds=pilotDefeatTiming.recovery;
  pilot.vx=pilot.vy=pilot.vz=pilot.speed=0;
  settleRecovery(pilot);
}

export function strikeNpcResponse(world,attackerId,target,victim,weapon,range,point,shot) {
  let captain;
  if(typeof attackerId==='string'&&attackerId.startsWith('hire:')){
    const escort=hiredContacts(world).find(ship=>ship.id===attackerId);
    captain=escort&&world.pilots.get(escort.hireOwnerId);
    if(!hireThreat(world,captain,victim)||silentRunning(world,captain))return;
  }
  // A bombardment can strike the solid station or its aim point, never both.
  // Sustained beams pass their damage share here even on frames without sparks.
  const portId=target.boxes?target.id:target.bombardPort;
  if(portId)noteGridImpact(world,portId,attackerId,damageAtRange(weapon,range));
  const previousHull=victim.hull,previousShield=target.shield;
  const layer=target===victim ? eliteStrike(world,weapon.eliteId && beamOwner(world,attackerId),victim,weapon,range,shot,
    (active)=>applyHit(victim,active,range,point,{world,attackerId})) : target.oreRock ? 'mineral' : 'structure';
  recordImpact(world,target,attackerId,weapon.id,point,layer,previousShield);
  if(target===victim && !victim.account){
    if(!resolvePrizeDamage(world,victim,previousHull) && victim.hull<=0)destroyShip(world,victim,attackerId);
    // Crew victories count once for the captain. Damage and finishers remain
    // attributed to the actual ship, so personal mission requirements stand.
    if(captain)recordNpcDestruction(world,captain.account,victim,previousHull,captain.legalId??captain.id);
  }else if(target===victim) {
    victim.shieldDelay=eliteUtilityShieldDelay(victim,eliteSystemShieldDelay(victim,1.4,world));
    recoverFromNpcDefeat(world,victim);
  }
}
