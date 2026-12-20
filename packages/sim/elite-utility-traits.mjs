import {resolvePilotLoadoutSafe as resolvePilotLoadout,weapons} from './flight-content.mjs';
import {eliteDesignOfItem} from './elite-uniques.mjs';
import {eliteNow,eliteReady,eliteWindow,startEliteCooldown} from './elite-state.mjs';
import {limpFactor} from './drive-limp.mjs';
import {installedItem} from './loot-items.mjs';
import {pilotCapacitorMax} from './pilot-training-power.mjs';

const fitted = (pilot,design) => (pilot.loadoutId ? resolvePilotLoadout(pilot)?.installed : undefined)
  ?.find(({id})=>id===design)?.mountId;
const aux = (pilot,design) => eliteDesignOfItem(installedItem(pilot))?.id===design ? 'auxiliary' : undefined;
const active = (state,now) => state.until>now;
const forward = (v) => Math.abs(v ?? 0)>.15;
const braking = (pilot) => pilot.input?.brake===true;
const speedOf = (pilot) => Math.hypot(pilot.vx ?? 0,pilot.vy ?? 0,pilot.vz ?? 0);
const moveFactor = (value=0,multiplier=1) => (1+value)*multiplier-1;

export function eliteUtilityMount(pilot,design) {
  return fitted(pilot,design) ?? aux(pilot,design);
}
function lasting(world,pilot,id,mount,state,seconds) {
  if (!startEliteCooldown(world,pilot,id,mount)) return false;
  state.until=eliteNow(world)+seconds;
  return true;
}
function sideReversal(row,sign,dt) {
  const reverse=sign!==0 && row.side && sign!==row.side && row.sideTime>=1;
  row.sideTime=sign && sign===row.side ? (row.sideTime ?? 0)+dt : sign ? dt : 0;
  row.side=sign;
  return reverse;
}

export function stepEliteUtilities(world,pilot,dt) {
  delete pilot.eliteUtilityFx;
  if (pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds) return;
  const fit=pilot.loadoutId && resolvePilotLoadout(pilot);
  if (!fit) return;
  const now=eliteNow(world),fx={};
  const input=pilot.input ?? {},lateral=forward(input.strafe)?Math.sign(input.strafe):0;
  const speedRatio=speedOf(pilot)/(pilot.speedLimit || fit.drive.driveSupportedSpeedMps || 1);
  const lifeRatio=pilot.maxHull>0 ? pilot.hull/pilot.maxHull : 1;
  const step=(id,handler)=>{
    const mount=eliteUtilityMount(pilot,id);
    if (mount) handler(eliteWindow(world,pilot,id,mount),mount);
  };

  step('ablativePlating_e',()=>{fx.braking=(fx.braking ?? 1)*.95;});
  step('regimePlating_e',(row,mount)=>{
    if (pilot.armor>=pilot.maxArmor) return;
    if (!active(row,now) && now-(row.lastHitAt ?? row.createdAt)>=5 &&
        lasting(world,pilot,'regimePlating_e',mount,row,5)) {
      pilot.armor=Math.min(pilot.maxArmor,pilot.armor+pilot.maxArmor*.15);
      row.regrowth=5;
    }
    if (active(row,now) && row.regrowth>0) {
      const elapsed=Math.min(row.regrowth,dt);
      row.regrowth-=elapsed;
      pilot.armor=Math.min(pilot.maxArmor,pilot.armor+pilot.maxArmor*.25/5*elapsed);
    }
  });
  step('humanBridge_e',(row,mount)=>{
    fx.pitch=(fx.pitch ?? 1)*1.34;
    fx.yaw=(fx.yaw ?? 1)*1.34;
    fx.roll=(fx.roll ?? 1)*.9;
    const command=forward(input.turn)?Math.sign(input.turn):0;
    if (command && command!==row.turn && (Math.sign(pilot.yawCommand ?? 0)===-command || row.turn===-command)) row.counter=command;
    if (!command || command!==row.counter) row.counterTime=0;
    else row.counterTime=(row.counterTime ?? 0)+dt;
    row.turn=command;
    if (row.counterTime>=.35 && lasting(world,pilot,'humanBridge_e',mount,row,3)) {row.counter=0;row.counterTime=0;}
    if (active(row,now)) fx.yaw*=1.55;
  });
  step('capacitor_e',(row,mount)=>{
    row.brakeTime=braking(pilot) && speedRatio>.45 ? (row.brakeTime ?? 0)+dt : 0;
    if (!active(row,now) && row.brakeTime>=.4 && lasting(world,pilot,'capacitor_e',mount,row,3)) row.refill=3;
    if (active(row,now) && row.refill>0) {
      fx.braking=(fx.braking ?? 1)*.85;
      const cap=pilotCapacitorMax(pilot);
      const elapsed=Math.min(row.refill,dt);
      row.refill-=elapsed;
      pilot.capacitor=Math.min(cap,pilot.capacitor+cap*.4/3*elapsed);
    }
  });
  step('drive-speed_e',(row,mount)=>{
    if (lateral && speedRatio>.6 && !active(row,now)) lasting(world,pilot,'drive-speed_e',mount,row,5);
    if (active(row,now)) {fx.lateral=(fx.lateral ?? 1)*1.65;fx.forward=(fx.forward ?? 1)*.9;}
  });
  step('massExpansionS_e',(row,mount)=>{
    if (sideReversal(row,lateral,dt)) lasting(world,pilot,'massExpansionS_e',mount,row,4);
    if (active(row,now)) {fx.lateral=(fx.lateral ?? 1)*1.45;fx.forward=(fx.forward ?? 1)*.9;}
  });
  step('massExpansionM_e',(row,mount)=>{
    row.brace=braking(pilot) && lateral ? (row.brace ?? 0)+dt : 0;
    if (row.brace>=1 && !active(row,now)) lasting(world,pilot,'massExpansionM_e',mount,row,4);
    if (active(row,now)) {fx.drift=(fx.drift ?? 1)*1.5;fx.yaw=(fx.yaw ?? 1)*.9;}
  });
  step('massExpansionL_e',(row,mount)=>{
    const priority=input.power || pilot.power;
    if (priority==='engines' && lifeRatio<.4 && limpFactor(pilot)<1){
      if (!active(row,now)) lasting(world,pilot,'massExpansionL_e',mount,row,8);
      if (active(row,now)) fx.limpRecovery=.75;
    }
  });
  if (Object.keys(fx).length) pilot.eliteUtilityFx=fx;
}

/** Shared physics and prediction consume the bounded numeric motion snapshot. */
export function eliteUtilityMotion(pilot,effects) {
  const fx=pilot.eliteUtilityFx;
  if (!fx) return effects;
  const limp=limpFactor(pilot);
  if (fx.limpRecovery && limp<1) pilot.speedLimit*=1+(1-limp)*fx.limpRecovery/limp;
  pilot.yawLimit*=fx.yaw ?? 1;
  pilot.pitchLimit*=fx.pitch ?? 1;
  pilot.rollLimit*=fx.roll ?? 1;
  return {...effects,
    forwardAcceleration:moveFactor(effects.forwardAcceleration,fx.forward),
    braking:moveFactor(effects.braking,fx.braking),
    lateralAcceleration:moveFactor(effects.lateralAcceleration,fx.lateral),
    driftCorrection:moveFactor(effects.driftCorrection,fx.drift),
  };
}
export const eliteUtilityRecharge = (pilot) => pilot.eliteUtilityFx?.shieldRecharge ?? 1;

export function eliteUtilityArmorScale(world,pilot,source) {
  if (!world || !pilot.account || source?.kind!=='collision' || !source.attacker?.oreRock) return 1;
  const design='ablativePlating_e',mount=fitted(pilot,design);
  if (!mount) return 1;
  const row=eliteWindow(world,pilot,design,mount),now=eliteNow(world);
  if (active(row,now)) return .35;
  return lasting(world,pilot,design,mount,row,4) ? .2 : 1;
}

const absorption=new WeakMap();
export function eliteUtilityShieldOverflow(world,pilot,rawDamage,factor) {
  const id='screen_e';
  if (!world || !pilot.account || !(rawDamage>0 && factor>0) || !aux(pilot,id) || !(pilot.capacitor>0)) return rawDamage;
  if (!startEliteCooldown(world,pilot,id,'auxiliary')) return rawDamage;
  const charge=Math.min(rawDamage*factor/1.5,pilot.capacitor,pilotCapacitorMax(pilot)*.30);
  pilot.capacitor-=charge;
  absorption.set(pilot,{world,at:eliteNow(world)});
  return Math.max(0,rawDamage-charge*1.5/factor);
}
export function eliteUtilityShieldDelay(pilot,delay){
  const hit=absorption.get(pilot);
  if(!hit)return delay;
  absorption.delete(pilot);
  return hit.at===eliteNow(hit.world)?delay+.5:delay;
}

export function eliteUtilityDamaged(world,pilot) {
  if (!world || !pilot.account) return;
  const id='regimePlating_e',mount=fitted(pilot,id);
  if (!mount) return;
  const row=eliteWindow(world,pilot,id,mount);
  row.lastHitAt=eliteNow(world);
  row.until=0;
}

const pulse=(weapon)=>weapon.primitive==='projectile' && !weapon.pointDefense && !weapon.ammo;
export function eliteAuxEnergy(world,pilot,weapon,{winding=false}={}) {
  const now=eliteNow(world);
  if (aux(pilot,'regulator_e')) {
    if (winding && weapon.chargeSeconds) return 1.1;
    if (!weapon.ammo && !weapon.pointDefense && (weapon.primitive==='beam' || pulse(weapon)) &&
        active(eliteWindow(world,pilot,'regulator_e','auxiliary'),now)) return .5;
  }
  return 1;
}
export function eliteAuxOnRelease(world,pilot,weapon,charged) {
  if (charged && aux(pilot,'regulator_e')) {
    const row=eliteWindow(world,pilot,'regulator_e','auxiliary');
    lasting(world,pilot,'regulator_e','auxiliary',row,5);
  }
  return aux(pilot,'focus_e') && pulse(weapon);
}
// A shot in flight may miss or hit a different ship. Only a boosted impact
// draws the surcharge, based on the actual pulse model's rated energy cost.
const focusCharge=shot=>(weapons[shot.weaponId]?.energyCost??0)*.1;
export function eliteAuxPulseBefore(world,pilot,target,shot) {
  if (!shot?.eliteFocusPulse || !pilot || !aux(pilot,'focus_e')) return 1;
  const row=eliteWindow(world,pilot,'focus_e','auxiliary');
  return active(row,eliteNow(world)) && row.targetId===target.id && row.boosts>0 && pilot.capacitor>=focusCharge(shot) ? 1.5 : 1;
}
export function eliteAuxPulseAfter(world,pilot,target,shot,landed,boosted) {
  if (!shot?.eliteFocusPulse || !pilot || !aux(pilot,'focus_e')) return;
  const id='focus_e',row=eliteWindow(world,pilot,id,'auxiliary'),now=eliteNow(world);
  if (active(row,now)) {
    if (boosted && landed && row.targetId===target?.id && row.boosts>0) {
      pilot.capacitor=Math.max(0,pilot.capacitor-focusCharge(shot));
      if (--row.boosts<=0) row.until=0;
    }
    return;
  }
  if (!landed || !target || target.oreRock || target.boxes || !Number.isFinite(target.hull)) {
    row.hits=0;
    row.startedAt=undefined;
    return;
  }
  if (row.targetId!==target.id || now-(row.startedAt ?? -Infinity)>3) {
    row.startedAt=now;
    row.hits=0;
  }
  row.targetId=target.id;
  row.hits=(row.hits ?? 0)+1;
  if (row.hits>=3 && eliteReady(world,pilot,id,'auxiliary') && lasting(world,pilot,id,'auxiliary',row,3)) {
    row.boosts=4;
    row.hits=0;
  }
}
