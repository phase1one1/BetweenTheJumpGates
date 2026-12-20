// Turret target choice, interception and point-defense engagement (split from flight-combat.mjs, code moved unchanged).
import {lootStat} from './loot-items.mjs';
import {admittedTargets,legalCandidates,safeSpace} from './space-law.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout,weapons} from './flight-content.mjs';
import {trafficContacts} from './flight-traffic.mjs';
import {mountControl} from './mount-controls.mjs';
import * as traits from './unique-weapon-traits.mjs';
import {eliteAcquireTime,eliteInterceptRetry,eliteInterceptSuccess} from './elite-weapon-runtime.mjs';
import {length,between,dot,unit,launchFrame,along} from './combat-math.mjs';
import {closestContact,recordImpact,strikeContact,launch} from './combat-strike.mjs';
import {seededUnits} from './aim-error.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {interceptPoint} from './projectile-lead.mjs';
// Begin acquisition before the gun envelope. A new contact requires a short
// identification interval even when it follows the previous round's bearing.
const turretTracking={lookAheadSeconds:1,acquireSeconds:.12,traverseRadiansPerSecond:5};

function validIncoming(world,pilot,shot){
  if(shot.kind!=='missile' || shot.lockId!==pilot.id || shot.interceptHealth<=0)return false;
  if(shot.npcLaneMissile || shot.npcTrafficVictim===pilot.id)return true;
  const owner=world.pilots.get(shot.ownerId);
  return owner && !safeSpace(world,owner) && (owner.account.shipGeneration || 0)===shot.ownerGeneration &&
    legalCandidates(world,shot.licenses).includes(pilot);
}

// Energy that manual fire must leave in the capacitor while an inbound missile is inside the horizon, so
// primary fire, secondary fire and railgun winding cannot starve the turret. Zero when nothing threatens.
const interceptionReserve={pulses:2,horizon:2400};
export function interceptReserve(world,pilot){
  if(pilot.disabled || !(pilot.allocation.defenses>0) || safeSpace(world,pilot))return 0;
  const guns=resolvePilotLoadout(pilot).weaponGroups.secondary.filter(weapon=>weapon.pointDefense);
  if(!guns.length)return 0;
  const near=world.shots.some(shot=>shot.kind==='missile' && shot.lockId===pilot.id &&
    length(between(pilot,shot))<=interceptionReserve.horizon && validIncoming(world,pilot,shot));
  if(!near)return 0;
  return interceptionReserve.pulses*Math.max(...guns.map(weapon=>weapon.energyCost*(1-lootStat(pilot,'regulator'))));
}

function chooseTurretThreat(world,pilot,from,weapon,threats,tracking,assigned){
  const candidates=[];
  for(const shot of threats){
    if(shot.interceptHealth<=0)continue;
    const delta=between(from,shot),range=length(delta);
    if(!range)continue;
    const axis=unit(delta);
    const closingSpeed=dot(axis,{x:pilot.vx,y:pilot.vy,z:pilot.vz})-shot.speed*dot(axis,shot.direction);
    // UNIQUE TRAIT HOOK (Umbrella): a round locked on a wingmate is covered when it is inside the gun's own range.
    const cover=shot.lockId!==pilot.id;
    if(cover ? range>weapon.range : (closingSpeed<=0 || range>weapon.range+closingSpeed*turretTracking.lookAheadSeconds))continue;
    if(closestContact(world,from,axis,range,weapon).target)continue;
    candidates.push({shot,range,axis,cover,timeToImpact:cover ? range/Math.max(1,shot.speed) : range/closingSpeed});
  }
  candidates.sort((a,b)=>Number(a.cover)-Number(b.cover) || Number(assigned.has(a.shot.id))-Number(assigned.has(b.shot.id)) ||
    Number(b.shot.id===tracking.targetId)-Number(a.shot.id===tracking.targetId) ||
    a.timeToImpact-b.timeToImpact || a.shot.id-b.shot.id);
  return candidates[0];
}

// Deterministic hit roll for a point-defense shot (owner 2026-11-29): seeded from the tick, shooter, mount and missile, never Math.random.
// Players' turrets and NPC point-defense groups share it (SIM-7): a shot lands when the roll is under the weapon's interceptChance.
function interceptRoll(world,shooterId,mountId,shot,attempt=0){
  const text=world.tick+'|'+shooterId+'|'+mountId+'|'+shot.id+(attempt ? '|'+attempt : '');
  let h=2166136261;
  for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619)>>>0;
  return seededUnits(h|0,2)[1];
}
export function interceptLands(world,shooterId,mountId,weapon,shot){
  return !(weapon.interceptChance<1) || interceptRoll(world,shooterId,mountId,shot)<weapon.interceptChance;
}

export function performEliteIntercept(world,craft,mountId,weapon,shot,budget,cost,drawShot) {
  const mounted={...weapon,mountId};
  function attempt(index) {
    craft.capacitor-=cost;
    if (weapon.ammo && Number.isFinite(budget.ammo)) budget.ammo--;
    drawShot();
    if (weapon.interceptChance<1 && interceptRoll(world,craft.id,mountId,shot,index)>=weapon.interceptChance) return false;
    if (!traits.shrugOff(world,shot)) shot.interceptHealth=(shot.interceptHealth ?? weapons[shot.weaponId].interceptHealth ?? 1)-weapon.damage;
    return true;
  }
  const first=attempt(0);
  const canPay=!(shot.interceptHealth<=0) && craft.capacitor>=cost && (!weapon.ammo || budget.ammo>0);
  const second=eliteInterceptRetry(world,craft,mounted,shot,canPay) && attempt(1);
  if (shot.interceptHealth<=0) eliteInterceptSuccess(world,craft,mounted,shot);
  return first || second;
}
export {eliteAcquireTime};

export function trackBearing(pilot,tracking,target,dt,acquireSeconds=turretTracking.acquireSeconds){
  const right=between(pilot,launchFrame(pilot,[1,0,0]));
  const up=between(pilot,launchFrame(pilot,[0,1,0]));
  const forward=launchFrame(pilot,[0,0,0]).direction;
  const bearing={x:dot(target.axis,right),y:dot(target.axis,up),z:dot(target.axis,forward)};
  if(tracking.targetId!==target.shot.id){
    const angle=tracking.bearing ? Math.acos(Math.max(-1,Math.min(1,dot(tracking.bearing,bearing)))) : 0;
    tracking.duration=acquireSeconds+angle/turretTracking.traverseRadiansPerSecond;
    tracking.remaining=tracking.duration;
    tracking.targetId=target.shot.id;
  }
  tracking.remaining=Math.max(0,tracking.remaining-dt);
  if(tracking.remaining===0)tracking.bearing=bearing;
  return 1-tracking.remaining/tracking.duration;
}

// Ship fire (owner, 2026-11-27): a point-defense turret fires on a ship only while the primary trigger is held and a
// ship is selected on the HUD, and then only at that ship. Normal law rules apply, as with manual fire. Incoming
// missiles are still engaged automatically and take priority (engagePointDefense). The turret fires with its ship
// profile: shipRange, shipFullRange and shipEndDamage override the (shorter) missile interception envelope.
function shipFireProfile(weapon,pilot){
  return {...weapon,damage:(weapon.shipDamage??weapon.damage)*(1+lootStat(pilot,'focus')),range:weapon.shipRange??weapon.range,
    fullRange:weapon.shipFullRange??weapon.fullRange,endDamage:weapon.shipEndDamage??weapon.endDamage};
}
function chooseTurretShip(world,pilot,from,weapon,licenses,tracking){
  const selected=pilot.input.fire && pilot.input.pdTarget;
  if(!selected)return undefined;
  const duelTargets=legalCandidates(world,licenses);
  const keyed=[...world.targets.map(ship=>({ship,key:'targets:'+ship.id})),...trafficContacts(world).map(ship=>({ship,key:'traffic:'+ship.id})),...[...world.pilots.values()].map(ship=>({ship,key:'pilots:'+ship.id}))];
  const all=keyed.filter(({ship})=>ship.id!==pilot.id && !ship.destroyed && !ship.docked && !ship.jump && !ship.inTransit && ship.hull>0);
  const allShips=all.map(row=>row.ship);
  const candidates=all.filter(({ship,key})=>key===selected && !ship.disabled && !ship.withdrawal && !shroudMasked(ship) && (!ship.account || duelTargets.includes(ship)));
  const visible=[];
  for(const {ship,key} of candidates){
    const delta=between(from,ship),range=length(delta);if(!range || range>weapon.range)continue;
    const axis=unit(delta),hit=closestContact(world,from,axis,weapon.range,weapon,licenses,undefined,allShips);
    if(hit.target!==ship)continue;
    visible.push({shot:{id:'ship:'+key},ship,axis,range:hit.range,selected:key===selected});
  }
  visible.sort((a,b)=>Number(b.selected)-Number(a.selected)||Number(b.shot.id===tracking.targetId)-Number(a.shot.id===tracking.targetId)||a.range-b.range||String(a.ship.id).localeCompare(String(b.ship.id)));
  return visible[0];
}

// The primary trigger is sampled only while held. A gap means the gun must
// acquire again. A refit replaces the control table and drops the old bearings.
const shipTrackers=new WeakMap();
export function trackingDirection(world,pilot,from,weapon,licenses,dt){
  if(safeSpace(world,pilot))return;
  let bank=shipTrackers.get(pilot);
  if(!bank||bank.controls!==pilot.weaponControls){
    bank={controls:pilot.weaponControls,mounts:new Map()};
    shipTrackers.set(pilot,bank);
  }
  const tracking=bank.mounts.get(weapon.mountId)??{};
  bank.mounts.set(weapon.mountId,tracking);
  const target=chooseTurretShip(world,pilot,from,weapon,licenses,tracking);
  if(!target)return;
  if(tracking.tick!==world.tick-1)tracking.targetId=null;
  tracking.tick=world.tick;
  if(weapon.primitive==='projectile'){
    const {ship}=target;
    const point=interceptPoint(from,pilot,ship,[ship.vx??0,ship.vy??0,ship.vz??0],weapon);
    if(!point)return;
    target.axis=unit(between(from,point));
  }
  if(trackBearing(pilot,tracking,target,dt)>=1)return target.axis;
}
export function engagePointDefense(world,dt) {
  const intercepted=new Set();
  for(const pilot of world.pilots.values()){
    const fit=resolvePilotLoadout(pilot);
    const guns=fit.weaponGroups.secondary.filter(weapon=>weapon.pointDefense);
    pilot.pointDefenseStatus=[];
    if(!guns.length){delete pilot.turretTracking;continue;}
    const inactive=pilot.disabled || safeSpace(world,pilot);
    const threats=inactive ? [] : world.shots.filter(shot=>validIncoming(world,pilot,shot));
    const prior=pilot.turretTracking || {};
    pilot.turretTracking={};
    const assigned=new Set();
    for(const weapon of guns){
      const control=mountControl(pilot,fit,weapon);
      const tracking=prior[weapon.mountId]?.weaponId===weapon.id ? prior[weapon.mountId] : {weaponId:weapon.id};
      pilot.turretTracking[weapon.mountId]=tracking;
      const cost=weapon.energyCost*(1-lootStat(pilot,'regulator'));
      const state=inactive ? 'inactive' : !(pilot.allocation.defenses>0) ? 'unpowered' :
        weapon.ammo && control.ammo<1 ? 'empty' : pilot.capacitor<cost ? 'low-capacitor' : 'idle';
      const status={mountId:weapon.mountId,weaponId:weapon.id,targetId:null,state,lockProgress:0,cooldown:control.cooldown,ammo:weapon.ammo ? control.ammo : null,
        ...(weapon.ammo && weapon.missileReserveRounds>0 && {reserve:weapon.missileReserveRounds})};
      const reserveHeld=weapon.ammo && weapon.missileReserveRounds>0 && control.ammo<=weapon.missileReserveRounds;
      pilot.pointDefenseStatus.push(status);
      const from=launchFrame(pilot,weapon.offset);
      const gunThreats=state==='idle' && weapon.signatureTrait ? [...threats,...traits.umbrellaThreats(world,pilot,weapon,validIncoming)] : threats; // UNIQUE TRAIT HOOK
      const acquisition=eliteAcquireTime(world,pilot,weapon,threats.some((shot)=>shot.lockId===pilot.id),turretTracking.acquireSeconds);
      const target=state==='idle' && chooseTurretThreat(world,pilot,from,weapon,gunThreats,tracking,assigned);
      if(!target){
        const licenses=state==='idle'?admittedTargets(world,pilot):{};
        const shotWeapon=shipFireProfile(weapon,pilot);
        const ship=state==='idle'&&chooseTurretShip(world,pilot,from,shotWeapon,licenses,tracking);
        if(ship){
          status.targetId=ship.ship.id;
          status.lockProgress=trackBearing(pilot,tracking,ship,dt);
          status.state=status.lockProgress<1?'tracking':control.cooldown>0?'cycling':'ready';
          // Optional ship fire never spends the pulses kept for the next missile, nor the belt's missile reserve (owner 2026-11-29).
          if(status.state==='ready' && !reserveHeld && pilot.capacitor-cost>=cost*interceptionReserve.pulses){
            pilot.capacitor-=cost;
            if(weapon.ammo){control.ammo--;status.ammo=control.ammo;}
            control.cooldown=(weapon.shipCooldown??weapon.cooldown)/(0.85+pilot.allocation.defenses*.6);
            status.cooldown=control.cooldown;status.state='cycling';
            strikeContact(world,ship.ship,pilot.id,shotWeapon,ship.range,licenses,along(from,ship.axis,ship.range),pilot.account);
            Object.assign(launch(world,from,ship.axis,weapon.id,pilot.id,0,ship.range,null,true),{muzzle:weapon.offset,mountId:weapon.mountId,sourceHullId:pilot.hullId});
          }
          continue;
        }
        tracking.targetId=null;
        if(inactive)delete tracking.bearing;
        if(state==='idle' && control.cooldown>0)status.state='cycling';
        continue;
      }
      const {shot,axis,range}=target;
      assigned.add(shot.id);
      status.targetId=shot.id;
      status.lockProgress=trackBearing(pilot,tracking,target,dt,acquisition);
      status.state=status.lockProgress<1 ? 'tracking' : control.cooldown>0 ? 'cycling' : 'ready';
      if(status.state!=='ready' || range>weapon.range)continue;
      if(weapon.eliteId){
        const hit=performEliteIntercept(world,pilot,weapon.mountId,weapon,shot,control,cost,()=>{
          Object.assign(launch(world,from,axis,weapon.id,pilot.id,0,range,null,true),{muzzle:weapon.offset,mountId:weapon.mountId,sourceHullId:pilot.hullId});
        });
        status.ammo=weapon.ammo ? control.ammo : null;
        control.cooldown=(weapon.interceptCooldown??weapon.cooldown)/(0.85+pilot.allocation.defenses*.6);
        status.cooldown=control.cooldown;status.state='cycling';
        if(shot.interceptHealth<=0)intercepted.add(shot.id);
        if(hit)recordImpact(world,{id:'missile-'+shot.id},pilot.id,weapon.id,{x:shot.x,y:shot.y,z:shot.z},shot.interceptHealth<=0?'destruction':'armor');
        continue;
      }
      pilot.capacitor-=cost;
      if(weapon.ammo){control.ammo--;status.ammo=control.ammo;}
      control.cooldown=(weapon.interceptCooldown??weapon.cooldown)/(0.85+pilot.allocation.defenses*.6);
      status.cooldown=control.cooldown;
      status.state='cycling';
      // A shot can miss (owner 2026-11-29): it still spends the energy or round and the cooldown, and does nothing.
      if(!interceptLands(world,pilot.id,weapon.mountId,weapon,shot)){
        Object.assign(launch(world,from,axis,weapon.id,pilot.id,0,range,null,true),{muzzle:weapon.offset,mountId:weapon.mountId,sourceHullId:pilot.hullId});
        continue;
      }
      // UNIQUE TRAIT HOOKS: a Hardened missile shrugs off its first hit; an Umbrella intercept for a wingmate starts its window.
      if(!traits.shrugOff(world,shot))shot.interceptHealth=(shot.interceptHealth ?? weapons[shot.weaponId].interceptHealth ?? 1)-weapon.damage;
      if(shot.lockId!==pilot.id && weapon.signatureTrait==='umbrella')traits.umbrellaCovered(world,pilot,shot);
      if(shot.interceptHealth<=0)intercepted.add(shot.id);
      Object.assign(launch(world,from,axis,weapon.id,pilot.id,0,range,null,true),{muzzle:weapon.offset,mountId:weapon.mountId,sourceHullId:pilot.hullId});
      recordImpact(world,{id:'missile-'+shot.id},pilot.id,weapon.id,{x:shot.x,y:shot.y,z:shot.z},
        shot.interceptHealth<=0 ? 'destruction' : 'armor');
    }
  }
  return intercepted;
}
