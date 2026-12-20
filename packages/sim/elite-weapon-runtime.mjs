import {between,dot,length,unit} from './combat-math.mjs';
import {eliteDesign} from './elite-uniques.mjs';
import {eliteNow,eliteReady,eliteWindow,startEliteCooldown,eliteItemAt} from './elite-state.mjs';

const targetEffects = new WeakMap();
const wingMarks = new WeakMap();
const axisSpeed = (target) => Math.hypot(target.vx ?? 0,target.vy ?? 0,target.vz ?? 0);
const type = (weapon) => eliteDesign(weapon.eliteId)?.baseOutfitId;
const ready = (world,craft,weapon) => eliteReady(world,craft,weapon.eliteId,weapon.mountId);
const arm = (world,craft,weapon) => startEliteCooldown(world,craft,weapon.eliteId,weapon.mountId);
const stateOf = (world,craft,weapon) => eliteWindow(world,craft,weapon.eliteId,weapon.mountId);
const bindingMatches=(craft,weapon,shot)=>!shot?.eliteItemId || eliteItemAt(craft,weapon.mountId,weapon.eliteId)?.id===shot.eliteItemId;
export const eliteNpcActor=(world,id)=>world.targets?.find(ship=>ship.id===id) ?? world.traffic?.find(ship=>ship.id===id) ??
  world.raiders?.find(ship=>ship.id===id) ?? world.ambientTraffic?.find(ship=>ship.id===id);
const active = (state,now) => state.until>now;
const ship = (target) => !target.oreRock && !target.boxes && Number.isFinite(target.hull);
const timed = (state,now,duration) => {state.until=now+duration;};

function suppress(world,target,key,duration,factor) {
  let effects=targetEffects.get(target);
  if (!effects || effects.world!==world) {
    effects={world};
    targetEffects.set(target,effects);
  }
  const until=eliteNow(world)+duration;
  effects[key]={until,immuneUntil:until+6,factor};
}
const suppressible=(world,target,key)=>{
  const effects=targetEffects.get(target);
  return effects?.world!==world || !(effects[key]?.immuneUntil>eliteNow(world));
};
function targetFactor(target,key) {
  const effects=targetEffects.get(target),effect=effects?.[key];
  return effect && effect.until>eliteNow(effects.world) ? effect.factor : 1;
}
export const eliteThrustFactor = (target) => targetFactor(target,'thrust');
export const eliteShieldRecoveryFactor = (target) => targetFactor(target,'shield');

function runningCount(state,target,now,window,limit) {
  if (state.sequenceTarget!==target.id) state.sequence=[];
  state.sequenceTarget=target.id;
  const recent=state.sequence?.filter((time)=>now-time<=window) ?? [];
  state.sequence=[...recent,now].slice(-limit);
  return state.sequence.length;
}
function closingSpeed(craft,target) {
  const sight=unit(between(craft,target));
  return dot(sight,{x:(craft.vx ?? 0)-(target.vx ?? 0),y:(craft.vy ?? 0)-(target.vy ?? 0),z:(craft.vz ?? 0)-(target.vz ?? 0)});
}
function markWing(world,craft,target,now) {
  const marks=wingMarks.get(world) ?? new Map();
  if (!wingMarks.has(world)) wingMarks.set(world,marks);
  for (const [key,record] of marks) if (record.until<=now) marks.delete(key);
  if (marks.size>=32) marks.delete(marks.keys().next().value);
  marks.set(craft.id,{targetId:target.id,until:now+10,team:craft.teamId});
}
/** Seat-local range mark for allies in the same wing/system. Other actors do not gain a fire solution. */
export function eliteMarksFor(world,pilot,opponents=[]) {
  const now=eliteNow(world);
  const marks=wingMarks.get(world);
  if (!pilot || !marks?.size) return [];
  const hostile=new Set(opponents);
  const result=[];
  for (const [ownerId,mark] of marks) {
    if (mark.until<=now || !world.pilots.has(ownerId) || hostile.has(ownerId)) continue;
    if (pilot.teamId!==mark.team || pilot.id===mark.targetId) continue;
    result.push({id:mark.targetId,remaining:Math.ceil((mark.until-now)*10)/10});
  }
  return result;
}

/** Initialize idle windows when a real fitted weapon first becomes available. */
export function prepareEliteWeapons(world,craft,weaponGroups) {
  for (const weapon of [...weaponGroups.primary,...weaponGroups.secondary]) {
    if (weapon.eliteId) stateOf(world,craft,weapon);
  }
}

/** Accepted release, after charge/aim/ammo gates. Only profile values and the new shot are changed. */
export function eliteFire(world,craft,weapon) {
  if (!weapon.eliteId) return {weapon};
  const now=eliteNow(world),state=stateOf(world,craft,weapon),id=type(weapon);
  const item=eliteItemAt(craft,weapon.mountId,weapon.eliteId);
  const shot=item ? {eliteItemId:item.id} : undefined;
  const idle=now-(state.lastFireAt ?? state.createdAt);
  state.lastFireAt=now;
  if (id==='pulseHead' && active(state,now)) return {weapon:{...weapon,cooldown:weapon.cooldown/1.35},shot};
  if (id==='houseEmitter') {
    if (idle>=1.5 && arm(world,craft,weapon)) {
      state.openers=3;
      timed(state,now,2);
    }
    if (state.openers>0 && active(state,now)) {
      state.openers--;
      return {weapon:{...weapon,damage:weapon.damage*2},shot};
    }
  }
  if (id==='precisionEmitter') {
    state.bonusTarget=state.nextUntil>now ? state.burstTarget : undefined;
    delete state.nextUntil;
    state.burstHits=0;
    state.burstTarget=undefined;
    state.burstMiss=false;
  }
  if (id==='rangerNeutronHead' && idle>=2 && arm(world,craft,weapon)) {
    return {weapon,shot:{...shot,eliteBeamBuffUntil:now+3}};
  }
  if (id==='missileRack' && state.nextUntil>now && state.followUps>0) {
    state.followUps--;
    return {weapon,shot:{...shot,eliteTurnUntil:now+3,eliteTurnFactor:1.5}};
  }
  return {weapon,shot};
}

export function eliteBeamContinuing(world,craft,weapon) {
  if (weapon.eliteId) stateOf(world,craft,weapon).lastFireAt=eliteNow(world);
}
export function eliteBeamMiss(world,craft,weapon) {
  if (type(weapon)==='precisionEmitter') stateOf(world,craft,weapon).burstMiss=true;
}

/** Build the hit-local modifier. Non-ship impacts and protected or blocked contacts cannot consume a cooldown. */
export function eliteBeforeHit(world,craft,weapon,target,range,shot) {
  if (!craft || !weapon.eliteId || !bindingMatches(craft,weapon,shot)) return {weapon};
  const id=type(weapon),now=eliteNow(world),state=stateOf(world,craft,weapon);
  let damage=1,rockDamage=weapon.rockDamage ?? 1,shieldDamageFactor=1,trigger;
  if (id==='heavyParticle' && target.oreRock && (active(state,now) || ready(world,craft,weapon))) rockDamage*=1.7;
  if ((id==='laserHead'||id==='surveyLance') && active(state,now) && state.targetId===target.id) damage*=1.35;
  if (id==='precisionEmitter' && state.bonusTarget && state.bonusTarget===target.id) damage*=1.4;
  if (id==='mediumLauncher' && shot?.eliteReacquired && shot.lockId===target.id) damage*=1.4;
  if (['closeEscort','nialFusion','rangerFusionHead'].includes(id) && active(state,now)) {
    damage*=id==='closeEscort'?1.4:id==='nialFusion'?1.30:1.35;
  }
  if (id==='rangerNeutronHead' && shot?.eliteBeamBuffUntil>now) damage*=1.5;
  if (id==='vorlonSparkHead' && active(state,now)) shieldDamageFactor=1.45;
  if (ship(target) && ready(world,craft,weapon)) {
    const physical=shot?.rangeM ?? range;
    if (id==='railgun' && shot?.eliteFullyCharged && physical>4000) {damage*=1.6;trigger=true;}
    if (id==='lightLauncher' && axisSpeed(target)>100) {damage*=1.45;trigger=true;}
  }
  return {weapon:{...weapon,damage:weapon.damage*damage,rockDamage,shieldDamageFactor},trigger};
}

/** Book a real hit. Gun signatures, guided shots and held beams share the same strike path. */
export function eliteAfterHit(world,craft,weapon,target,range,hit,shot) {
  if (!craft || !weapon.eliteId || !hit.landed || !bindingMatches(craft,weapon,shot)) return;
  const id=type(weapon),now=eliteNow(world),state=stateOf(world,craft,weapon);
  if (hit.trigger) {arm(world,craft,weapon);return;}
  if (id==='heavyParticle' && target.oreRock) {
    if (arm(world,craft,weapon)) timed(state,now,3);
    return;
  }
  if (!ship(target)) return;
  switch (id) {
    case 'laserHead':
      if (runningCount(state,target,now,1,3)>=3 && suppressible(world,target,'shield') && arm(world,craft,weapon)) {
        suppress(world,target,'shield',3,.5);
        timed(state,now,4);
        state.targetId=target.id;
      }
      break;
    case 'pulseHead':
      if (closingSpeed(craft,target)>75 && arm(world,craft,weapon)) timed(state,now,4);
      break;
    case 'surveyLance':
      if (range>weapon.range*.6 && arm(world,craft,weapon)) {
        timed(state,now,5);
        state.targetId=target.id;
        markWing(world,craft,target,now);
      }
      break;
    case 'precisionEmitter':
      if (state.burstMiss || (state.burstTarget && state.burstTarget!==target.id)) {state.burstMiss=true;break;}
      state.burstTarget=target.id;
      state.burstHits=(state.burstHits ?? 0)+1;
      if (state.burstHits===3 && suppressible(world,target,'thrust') && arm(world,craft,weapon)) {
        suppress(world,target,'thrust',4,.65);
        state.nextUntil=now+4;
      }
      break;
    case 'closeEscort':
      if (range<=400 && arm(world,craft,weapon)) timed(state,now,2);
      break;
    case 'vorlonLanceHead':
      if (!hit.armor || !shot?.sustained) break;
      if (state.armorTarget!==target.id || now-(state.armorAt ?? -1)>.06) state.armorTime=0;
      state.armorTarget=target.id;
      state.armorAt=now;
      state.armorTime=(state.armorTime ?? 0)+(shot.contactSeconds ?? 0);
      if (state.armorTime>=.5-1e-7 && suppressible(world,target,'thrust') && arm(world,craft,weapon)) suppress(world,target,'thrust',4,.65);
      break;
    case 'coilgun':
      if (suppressible(world,target,'thrust') && arm(world,craft,weapon)) suppress(world,target,'thrust',4,.75);
      break;
    case 'missileRack':
      if (arm(world,craft,weapon)) {
        state.nextUntil=now+5;
        state.followUps=2;
      }
      break;
    case 'nialFusion':
      if (range>weapon.range*.6 && arm(world,craft,weapon)) timed(state,now,5);
      break;
    case 'rangerFusionHead':
      if (runningCount(state,target,now,2,3)>=3 && arm(world,craft,weapon)) timed(state,now,2);
      break;
    case 'vorlonSparkHead':
      if (hit.shield && arm(world,craft,weapon)) timed(state,now,4);
      break;
  }
}

/** Only the active Cold Pursuit round changes seeker behaviour during a break; other rounds keep stock guidance. */
export function eliteGuidance(world,craft,weapon,shot,target) {
  const now=eliteNow(world);
  if (type(weapon)==='mediumLauncher' && craft && bindingMatches(craft,weapon,shot)) {
    const sight=target && between(shot,target);
    const tracking=Boolean(sight && length(sight)<=shot.range-shot.traveled &&
      dot(unit(sight),shot.direction)>weapon.acquisitionCos);
    if (shot.eliteTracking===true && !tracking && !shot.eliteCoasting && arm(world,craft,weapon)) shot.eliteCoasting=true;
    shot.eliteTracking=tracking;
    if (shot.eliteCoasting) {
      if (!tracking) return {target:undefined,weapon};
      delete shot.eliteCoasting;
      shot.eliteReacquired=true;
      shot.eliteTurnUntil=now+3;
      shot.eliteTurnFactor=1.30;
    }
  }
  return {target,weapon:shot.eliteTurnUntil>now ? {...weapon,turnRate:weapon.turnRate*shot.eliteTurnFactor} : weapon};
}

export function eliteAcquireTime(world,craft,weapon,lockAgainstCraft,defaultSeconds) {
  const baseline=weapon.acquireSeconds ?? defaultSeconds;
  if (type(weapon)!=='defenseLaser') return baseline;
  const now=eliteNow(world),state=stateOf(world,craft,weapon);
  if (lockAgainstCraft && !state.hadLock && arm(world,craft,weapon)) timed(state,now,3);
  state.hadLock=lockAgainstCraft;
  return baseline*(active(state,now)?.6:1);
}

export function eliteInterceptRetry(world,craft,weapon,shot,canPay) {
  if (type(weapon)!=='defenseMinigun') return false;
  const state=stateOf(world,craft,weapon);
  if (!state.intercepted || state.intercepted.targetId===shot.id) return false;
  const primed=state.intercepted.count>=2 && eliteNow(world)-state.intercepted.firstAt<=2;
  if (!primed) return false;
  state.intercepted=undefined;
  return canPay && arm(world,craft,weapon);
}

export function eliteInterceptSuccess(world,craft,weapon,shot) {
  if (type(weapon)!=='defenseMinigun') return;
  const now=eliteNow(world),state=stateOf(world,craft,weapon),last=state.intercepted;
  if (last?.targetId===shot.id) return;
  const prior=last && now-last.firstAt<=2 && last.count<2;
  state.intercepted={count:prior?last.count+1:1,firstAt:prior?last.firstAt:now,targetId:shot.id};
}
