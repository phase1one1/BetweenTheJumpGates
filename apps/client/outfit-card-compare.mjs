// The compact comparison on the stat card (spec "Compact comparison", owner 2026-12-05): a fit problem first, then only
// the stats that change as "value (+delta)", ship-level effects (at most two) and one fitting line. The card's own big
// figures carry their change themselves, so they are not repeated. An empty mount says "New in the <mount>". No "— →" rows, no line against the regular version.
import {replacementPreview} from '../../packages/sim/flight-content.mjs';
import {capacitorRechargeRate,driveCapability,poweredShieldRecharge} from '../../packages/sim/outfit-performance.mjs';
import {NPC_ALLOCATION as balancedPower} from '../../packages/sim/npc-energy.mjs';
import {lootStat} from '../../packages/sim/loot-items.mjs';
import {weaponCycleSeconds,weaponDamagePerSecond} from '../../packages/sim/catalog-presentation.mjs';
import {baseCapacitorMax,trainingCapacitorMax} from '../../packages/sim/pilot-training-power.mjs';
import {mountLabel} from './mount-labels.mjs';
import {fmt,weaponOf} from './outfit-card-details.mjs';
import {applyPilotTrainingWeapon,derivePilotTrainingEffects,pilotTrainingWeaponKind} from '../../packages/sim/pilot-training.mjs';
import {auxiliaryReactorSlot} from '../../packages/sim/systems-stock.mjs';

const finite=Number.isFinite;
const MINUS='−';

export function deltaText(diff,decimals=0,unit=''){
  // Rounded to the precision the value itself shows, so "42" carries "(−1)", never "(−0.52)".
  return (diff>0?'+':MINUS)+fmt(Math.abs(diff),decimals)+unit.replace(/^ /,' ');
}
// A value as the number on screen says it, so a change is the difference between two numbers the pilot can see.
export const shown=(value,decimals=0)=>Number(fmt(value,decimals).replaceAll(',',''));
// {label,text,delta,dir} when the figure changes, else undefined. `low` means a smaller number is better.
function changed(label,value,before,unit='',decimals=0,low=false){
  if(!finite(value)||!finite(before))return;
  const diff=Number((value-before).toFixed(decimals+2));
  if(!Number(diff.toFixed(decimals)))return; // invisible at the shown precision
  return {label,text:fmt(value,decimals)+unit,delta:deltaText(diff,decimals,unit),dir:(diff>0)!==low?'up':'down'};
}

const ranksOf=pilot=>pilot?.training?.ranks??pilot?.account?.training?.ranks??{};
// The weapon as this pilot fires it: fitted auxiliaries, then trained skills. Neither applies to point defense.
export function trainedWeapon(weapon,pilot){
  if(!weapon||!pilot||weapon.pointDefense)return weapon;
  const base={...weapon,damage:weapon.damage*(1+lootStat(pilot,'focus')),energyCost:weapon.energyCost*(1-lootStat(pilot,'regulator'))};
  if(finite(weapon.heldEnergyPerSecond))base.heldEnergyPerSecond=weapon.heldEnergyPerSecond*(1-lootStat(pilot,'regulator'));
  const trained=applyPilotTrainingWeapon(base,ranksOf(pilot),{kind:pilotTrainingWeaponKind(base),energyWeapon:base.energyCost>0});
  if(base.energyCost>0&&finite(base.heldEnergyPerSecond))trained.heldEnergyPerSecond=base.heldEnergyPerSecond*trained.energyCost/base.energyCost;
  return trained;
}
/** The damage per second every card, row, tile and hover shows. Takes a card subject or a weapon profile. */
export const damagePerSecond=of=>weaponDamagePerSecond(of?.outfit?weaponOf(of):of);

/** How long a full capacitor feeds this weapon alone at the default Balanced power setting: {seconds,text}. Infinity when the reactor keeps up. */
export function capacitorLasts(weapon,fit,pilot){
  const use=weapon.heldBeam?weapon.heldEnergyPerSecond:(weapon.energyCost??0)/weaponCycleSeconds(weapon);
  const recharge=capacitorRechargeRate(driveCapability(balancedPower,fit.drive).weaponPower,fit.drive.capacitorRechargeScale)*(pilot?1+lootStat(pilot,'capacitor'):1);
  const charge=pilot?trainingCapacitorMax({training:{ranks:ranksOf(pilot)}},fit):baseCapacitorMax(fit);
  const seconds=use>recharge?charge/(use-recharge):Infinity;
  return {seconds,text:finite(seconds)?fmt(seconds,1)+' s':'does not run out'};
}
// Full damage range: matters when choosing, but is not a core stat of the card.
function fullDamageTo(w){
  return w.fullRange>0&&w.primitive!=='guided_projectile'&&w.primitive!=='charged_projectile'&&!w.pointDefense?Math.min(w.fullRange,w.range):undefined;
}
// What the comparison lists besides the big figures. With nothing in the mount there is no change to show, only how long the capacitor lasts.
function weaponRows(subject,counter,fit,{pilot,training}){
  const own=weaponOf(subject),held=counter&&weaponOf(counter);
  if(!own)return [];
  const profile=w=>training?trainedWeapon(w,pilot):w,lasts=w=>capacitorLasts(profile(w),fit,training?pilot:undefined);
  const now=lasts(own),row={label:'Capacitor lasts',text:now.text};
  if(!held)return [row];
  const before=lasts(held),rows=[changed('Full damage to',fullDamageTo(profile(own)),fullDamageTo(profile(held)),' m')];
  if(finite(now.seconds)&&finite(before.seconds))rows.push(changed(row.label,shown(now.seconds,1),shown(before.seconds,1),' s',1));
  else if(now.text!==before.text)rows.push({...row,delta:'was '+(finite(before.seconds)?before.text:'unlimited'),dir:finite(now.seconds)?'down':'up'});
  return rows.filter(Boolean);
}

function shipEffects(fit,next,pilot,training=false){
  if(!pilot?.allocation||!next?.hull?.drive)return [];
  const before=driveCapability(pilot.allocation,fit.drive),after=driveCapability(pilot.allocation,next.drive);
  const trim=1+lootStat(pilot,'drive-speed');
  const ranks=training?(pilot.training?.ranks??pilot.account?.training?.ranks??{}):{};
  const effects=derivePilotTrainingEffects(ranks);
  return [
    changed('Shield recovery',poweredShieldRecharge(next,pilot)*(1+effects.shieldRecharge),poweredShieldRecharge(fit,pilot)*(1+effects.shieldRecharge),' HP/s',1),
    changed('Acceleration',after.ratedAcceleration*(1+effects.forwardAcceleration),before.ratedAcceleration*(1+effects.forwardAcceleration),' m/s²',1),
    changed('Top speed',after.speedLimit*trim*(1+effects.forwardSpeed),before.speedLimit*trim*(1+effects.forwardSpeed),' m/s'),
  ].filter(Boolean).slice(0,2);
}

function problemOf(subject,preview,mountText,overKg){
  const limits=preview.limits??[];
  const over=limits.find(reason=>/^Mass exceeds/.test(reason));
  if(over){
    const kg=fmt(overKg??Number(over.match(/by ([\d,.]+) kg/)?.[1]?.replaceAll(',','')),1);
    return {title:'Too heavy for '+(subject.kind==='weapon'&&mountText?'the '+mountText:'this ship as fitted'),
      text:'Over the fitting limit by '+kg+' kg. Free '+kg+' kg (store or swap a fitted outfit, or use Mass expansion) or choose a lighter one.'};
  }
}

// ctx: {fit,pilot,mountId,counter,counterName,training}. Returns undefined when nothing is compared (no ship, already installed).
export function buildComparison(subject,{fit,pilot,mountId,counter,counterName,training=false}){
  if(!fit||!subject.outfit)return;
  const weapon=subject.kind==='weapon';
  const auxiliaryReactor=subject.kind==='reactor'&&mountId===auxiliaryReactorSlot;
  const preview=replacementPreview(fit,subject.outfit.id,true,weapon||subject.kind==='reactor'?mountId:undefined);
  if(preview.installed)return;
  const next=preview.fit??preview.projected;
  const selectedMount=mountId??next?.installed?.find(entry=>entry.id===subject.outfit.id&&!fit.installed.some(old=>old.mountId===entry.mountId&&old.id===entry.id))?.mountId;
  const mount=weapon&&selectedMount?fit.hull.mounts.find(m=>m.id===selectedMount):undefined;
  const figures={pilot,training};
  const mountText=mount?mountLabel(mount).toLowerCase()+' mount':weapon?'weapon mount':undefined;
  const out={rows:[],ship:[],isNew:false};
  const inUse=weapon&&!mountId?(preview.limits??[]).find(reason=>/^Every weapon mount is in use/.test(reason)):undefined;
  if(inUse){
    out.problem={title:'No free weapon mount',text:inUse.replace(/s*Choose the mount to refit.?$/,'')+' Pick a mount to replace.'};
    return out;
  }
  const after=next?.massKg,cap=next?.hull?.outfitMassKg;
  if(finite(after)&&finite(cap)){
    out.fit={before:fit.massKg,after,capacity:cap,over:Math.max(0,after-cap)};
    out.fit.text=fmt(fit.massKg)+' → '+fmt(after)+' / '+fmt(cap)+' kg'+(after<=cap?' · '+fmt(cap-after)+' free':'');
  }
  out.problem=problemOf(subject,preview,mountText,out.fit?.over);
  if(counter){
    out.header='vs '+(counterName??counter.outfit?.name);
    out.rows=weaponRows(subject,counter,fit,figures);
  }else if(weapon||auxiliaryReactor){
    out.isNew=true;
    out.header='New in the '+(auxiliaryReactor?'auxiliary reactor bay':mountText??'weapon mount');
    out.rows=weaponRows(subject,undefined,fit,figures);
  }
  out.ship=next?shipEffects(fit,next,pilot,training):[];
  if(!out.problem&&!out.rows.length&&!out.ship.length&&!out.isNew&&!out.fit)return;
  return out;
}
