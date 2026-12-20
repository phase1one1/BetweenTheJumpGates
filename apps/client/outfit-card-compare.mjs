// The compact comparison on the stat card (spec "Compact comparison", owner 2026-12-05): a fit problem first, then only
// the stats that change as "value (+delta)", ship-level effects (at most two) and one fitting line. An empty mount says
// "New in the <mount>" with the three key stats. No "— →" rows, no line against the regular version.
import {replacementPreview} from '../../packages/sim/flight-content.mjs';
import {driveCapability,poweredShieldRecharge} from '../../packages/sim/outfit-performance.mjs';
import {lootStat} from '../../packages/sim/loot-items.mjs';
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
// {label,text,delta,dir} when the figure changes, else undefined. `low` means a smaller number is better.
function changed(label,value,before,unit='',decimals=0,low=false){
  if(!finite(value)||!finite(before))return;
  const diff=Number((value-before).toFixed(decimals+2));
  if(!Number(diff.toFixed(decimals)))return; // invisible at the shown precision
  return {label,text:fmt(value,decimals)+unit,delta:deltaText(diff,decimals,unit),dir:(diff>0)!==low?'up':'down'};
}

// Figures that are not core stats of the card but matter when choosing: damage per second, full damage range, capacitor cost.
function extraFigures(subject,{pilot,training=false}={}){
  let w=weaponOf(subject);
  if(!w)return [];
  if(training&&!w.pointDefense){
    const ranks=pilot?.training?.ranks??pilot?.account?.training?.ranks??{};
    const base={...w,damage:w.damage*(1+lootStat(pilot,'focus')),energyCost:w.energyCost*(1-lootStat(pilot,'regulator'))};
    w=applyPilotTrainingWeapon(base,ranks,{kind:pilotTrainingWeaponKind(base),energyWeapon:base.energyCost>0});
  }
  const cycle=(w.pointDefense?(w.shipCooldown??w.cooldown):w.cooldown)+(w.chargeSeconds||0)+(w.lockSeconds||0);
  const damage=(w.pointDefense?(w.shipDamage??w.damage):w.damage)*(w.burstShots>1&&!w.pointDefense?w.burstShots:1);
  const direct=w.primitive!=='guided_projectile'&&w.primitive!=='charged_projectile'&&!w.pointDefense;
  return [
    {label:'Damage per second',value:damage/cycle,decimals:0},
    direct&&w.fullRange>0?{label:'Full damage to',value:Math.min(w.fullRange,w.range),unit:' m'}:undefined,
    {label:'Capacitor per shot',value:w.energyCost,decimals:1,low:true},
  ].filter(Boolean);
}
export function damagePerSecond(subject){return extraFigures(subject).find(f=>f.label==='Damage per second')?.value;}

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

// ctx: {fit,pilot,mountId,counter,stats}. Returns undefined when nothing is compared (no ship, already installed).
export function buildComparison(subject,{fit,pilot,mountId,counter,stats=[],counterName,training=false}){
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
    const before=new Map(extraFigures({...subject,outfit:counter.outfit,item:counter.outfit},figures).map(f=>[f.label,f]));
    for(const f of extraFigures(subject,figures)){
      const row=changed(f.label,f.value,before.get(f.label)?.value,f.unit,f.decimals,f.low);
      if(row)out.rows.push(row);
    }
  }else if(weapon||auxiliaryReactor){
    out.isNew=true;
    out.header='New in the '+(auxiliaryReactor?'auxiliary reactor bay':mountText??'weapon mount');
    if(weapon)out.summary=stats.slice(0,3).map(row=>row.label+' '+row.text).join(' · ');
  }
  out.ship=next?shipEffects(fit,next,pilot,training):[];
  if(!out.problem&&!out.rows.length&&!out.ship.length&&!out.isNew&&!out.fit)return;
  return out;
}
