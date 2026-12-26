// What the stat card says besides its core numbers: the identity line and the grouped "Show detailed stats" rows.
// The triage per category is docs/reviews/stat-card-triage-20261205.md. Never here: base and final rows, duplicates of a
// core stat, engine values (intercept strength, burst size, base cooldown, hit radius, socket ids, raw multipliers).
import {damageTypes,ammunition,weapons} from '../../packages/sim/flight-content.mjs';
import {overdriveText,stockOverdrive} from '../../packages/sim/overdrive-profile.mjs';
import {weaponCycleSeconds,weaponShotDamage} from '../../packages/sim/catalog-presentation.mjs';
import {mageTools} from '../../packages/sim/mage-tools.mjs';
import {BOARDING_MAX_PERCENT} from '../../packages/sim/boarding.mjs';

const numberFormats=new Map();
export function fmt(value,decimals=0){
  if(!numberFormats.has(decimals))numberFormats.set(decimals,new Intl.NumberFormat('en-US',{maximumFractionDigits:decimals}));
  return numberFormats.get(decimals).format(value);
}
const finite=Number.isFinite;

export function weaponOf(subject){return subject.outfit?.weapon?weapons[subject.outfit.weapon]:undefined;}

// One plain line saying what the item is and what it is good against.
export function identityLine(subject,strong){
  const {kind,outfit}=subject;
  if(kind==='weapon'){
    const w=weaponOf(subject);
    if(!w)return;
    const good=strong?' · '+strong.toLowerCase():'';
    if(w.trackingTurret)return 'Hold primary fire to track the selected ship. No missile defense.';
    if(w.pointDefense)return 'Point defense: shoots down missiles on its own, fires on ships you target';
    const text={beam:'Beam: hits at once, no aiming ahead',projectile:'Bolts: aim ahead of moving targets',guided_projectile:'Guided missile: lock on for '+fmt(w.lockSeconds??0,1)+' s, then fire',
      charged_projectile:'Accelerator: hold '+fmt(w.chargeSeconds??0,1)+' s to charge, full damage all the way',burst_projectile:'Burst gun: fires in short volleys'}[w.primitive];
    return text&&text+good;
  }
  if(kind==='mage-utility'){
    const tool=mageTools[String(outfit.id).replace(/^mage_/,'')];
    return tool?.effect;
  }
  if(kind==='auxiliary'){
    const {def}=subject;
    return {focus:'Raises weapon damage',regulator:'Cuts capacitor cost per shot',screen:'Raises shield recharge',capacitor:'Raises capacitor recharge','drive-speed':'Raises top speed','plunder-chance':'Adds boarding chance'}[def.effect];
  }
  return undefined;
}

const group=(title,rows)=>{const kept=rows.filter(Boolean);return kept.length?{title,rows:kept}:undefined;};
const row=(label,value,unit='',decimals=0)=>finite(value)?[label,fmt(value,decimals)+unit]:undefined;

function weaponGroups(subject){
  const w=weaponOf(subject);
  if(!w)return [];
  const cycle=weaponCycleSeconds(w);
  const out=[];
  if(w.pointDefense){
    out.push(group('Missile defense',[
      finite(w.acquireSeconds)?['Lock-on',fmt(w.acquireSeconds,2)+' s, '+(w.acquireSeconds>=.4?'slow on salvos':'fast')]:undefined,
      row('Missile reserve',w.missileReserveRounds)]));
    out.push(group('Ship fire',[row('Damage per shot',weaponShotDamage(w),'',1),row('Fire rate',1/cycle,' /s',1),row('Full damage to',w.fullRange,' m'),
      row('Capacitor per shot',w.energyCost,'',2)]));
  }else{
    const layers=damageTypes[w.damageType];
    const direct=w.primitive!=='guided_projectile'&&w.primitive!=='charged_projectile';
    out.push(group('Damage',[
      direct&&w.fullRange>0&&w.fullRange<w.range?row('Full damage to',w.fullRange,' m'):undefined,
      direct&&w.falloffRange&&w.falloffDamage?row('Damage at '+fmt(w.falloffRange)+' m',w.damage*w.falloffDamage,'',1):undefined,
      direct&&finite(w.endDamage)&&w.endDamage!==1?row('Damage at '+fmt(w.range)+' m',w.damage*w.endDamage,'',1):undefined,
      layers?['Shield / armor / hull',[layers.shield,layers.armor,layers.hull].map(n=>fmt(n*100)).join(' / ')+' %']:undefined]));
    const energy=w.chargeSeconds?'Capacitor per full wind':w.burstShots>1?'Capacitor per burst':'Capacitor per shot';
    out.push(group('Handling',[
      w.heldBeam?undefined:row('Fire rate',1/cycle,' /s',2),
      row(energy,w.energyCost,'',2),
      w.chargeSeconds?row('Winding draw',w.energyCost/w.chargeSeconds,' /s',1):undefined,
      w.chargeSeconds?row('Ready hold draw',w.holdEnergyPerSecond,' /s',1):undefined,
      row('Muzzle speed',w.speed,' m/s'),
      row('Arming distance',w.armingRange,' m'),
      finite(w.turnRate)?['Tracking turn rate',fmt(w.turnRate*180/Math.PI)+' °/s']:undefined,
      w.beamSeconds>0?row('Beam duration',w.beamSeconds,' s',2):undefined,
      w.beamSeconds>0&&w.heldBeam?row('Capacitor per second held',w.heldEnergyPerSecond,'',1):undefined,
      w.burstShots>1?row('Shots per burst',w.burstShots):undefined,
      w.burstShots>1&&w.burstSeconds?row('Burst length',w.burstSeconds*(w.burstShots-1),' s',2):undefined]));
  }
  if(w.ammo){
    const round=ammunition[w.ammo];
    const gun=subject.outfit.massKg,belt=(subject.outfit.magazine??0)*(round?.massKg??0);
    out.push(group('Ammunition and mass',[
      row('Magazine',subject.outfit.magazine,' loads'),row('Round cost',round?.price,' cr'),
      row('Gun mass',gun,' kg',1),belt>0?row('Full belt',belt,' kg',1):undefined]));
  }
  return out.filter(Boolean);
}

// [{title,rows:[[label,value]]}], at most a handful of short rows, no prose.
export function detailGroups(subject,fit,pilot){
  const {kind,outfit}=subject;
  if(kind==='weapon')return weaponGroups(subject);
  const out=[];
  if(kind==='drive'){
    out.push(group('Drive',[
      ['Overdrive',overdriveText(outfit.overdrive??stockOverdrive).replace(/^Overdrive /,'')],
      outfit.thrustMultiplier&&outfit.thrustMultiplier!==1?['Thrust',(outfit.thrustMultiplier>1?'+':'')+fmt((outfit.thrustMultiplier-1)*100)+' %']:undefined,
      row('Drive reach',outfit.jumpHops,outfit.jumpHops===1?' hop':' hops')]));
  }else if(kind==='reactor'&&outfit.reactorBonusW>0){
    out.push(group('Reactor',[['Over the hull','+'+fmt(outfit.reactorBonusW/1e6,1)+' MW']]));
  }else if(kind==='scanner'&&outfit.scanHops){
    out.push(group('Scanner',[['Boarding survey','+6 first scan, +4 second']]));
  }else if(kind==='marines'){
    out.push(group('Boarding',[['Chance tops out at',BOARDING_MAX_PERCENT+' %']]));
  }
  return out.filter(Boolean);
}
