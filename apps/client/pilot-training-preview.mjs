// Standardized, non-mutating pilot-skill preview for an outfit and its candidate fit.
// It uses the same fitted profiles and training functions as flight; temporary
// hull damage, live power transients and conditional Unique activations are not assumed.
import {replacementPreview,weapons} from '../../packages/sim/flight-content.mjs';
import {driveCapability,poweredShieldRecharge} from '../../packages/sim/outfit-performance.mjs';
import {lootStat} from '../../packages/sim/loot-items.mjs';
import {weaponCycleSeconds,weaponDamagePerSecond} from '../../packages/sim/catalog-presentation.mjs';
import {stockOverdrive} from '../../packages/sim/overdrive-profile.mjs';
import {overdriveDrainRate} from '../../packages/sim/overdrive.mjs';
import {secondWindModifiers} from '../../packages/sim/pilot-training-active.mjs';
import {PILOT_TRAINING_SKILLS,PILOT_TRAINING_ACTIVE_RULES,applyPilotTrainingWeapon,derivePilotTrainingEffects,pilotTrainingDamageAtRange,pilotTrainingWeaponKind} from '../../packages/sim/pilot-training.mjs';
import {baseCapacitorMax,trainingCapacitorMax,trainingShieldMax} from '../../packages/sim/pilot-training-power.mjs';

const names=Object.fromEntries(PILOT_TRAINING_SKILLS.map(skill=>[skill.id,skill.name]));
export function pilotTrainingPreview(subject,{fit,pilot,mountId,installed=false}={}){
  const ranks=pilot?.training?.ranks??pilot?.account?.training?.ranks??{};
  if(!fit||!pilot||!subject?.outfit)return undefined;
  const {outfit,kind}=subject,rows=[];
  const skills=(...ids)=>ids.filter(id=>(ranks[id]??0)>0).map(id=>names[id]).join(' + ');
  const add=(key,label,fitted,effective,unit,ids,condition='',coreKey)=>{
    if(!Number.isFinite(fitted)||!Number.isFinite(effective)||Math.abs(effective-fitted)<1e-9)return;
    rows.push({key,label,fitted,effective,unit,skills:skills(...ids),condition,coreKey});
  };
  const preview=installed?undefined:replacementPreview(fit,outfit.id,true,['weapon','reactor'].includes(kind)?mountId:undefined);
  const next=installed?fit:preview?.fit??preview?.projected;
  if(kind==='weapon'){
    const raw=weapons[outfit.weapon];if(!raw)return undefined;
    if(raw.pointDefense)return {rows:[],unavailable:'Pilot weapon skills do not apply to point defense.'};
    const type=pilotTrainingWeaponKind(raw);
    const base={...raw,damage:raw.damage*(1+lootStat(pilot,'focus')),energyCost:raw.energyCost*(1-lootStat(pilot,'regulator'))};
    const context={kind:type,energyWeapon:base.energyCost>0},trained=applyPilotTrainingWeapon(base,ranks,context);
    const burst=raw.burstShots>1?raw.burstShots:1;
    add('damage','Damage',base.damage*burst,trained.damage*burst,'',['missile-3'],'', 'damage');
    add('range','Range',base.range,trained.range,' m',[type==='beam'?'beam-2':'missile-1'],'','range');
    if(type==='beam')add('fullRange','Full damage to',base.fullRange,trained.fullRange,' m',['beam-1']);
    if(type==='missile')add('turnRate','Missile turn rate',base.turnRate,trained.turnRate,'',['missile-2']);
    add('rate','Fire rate',1/weaponCycleSeconds(base),1/weaponCycleSeconds(trained),' /s',[type==='pulse'?'gun-1':'gun-2']);
    add('dps','Damage per second',weaponDamagePerSecond(base),weaponDamagePerSecond(trained),'',[type==='missile'?'missile-3':type==='pulse'?'gun-1':'gun-2'],'','dps');
    add('energy','Energy per shot',base.energyCost,trained.energyCost,'',['charge-2']);
    const low=applyPilotTrainingWeapon(base,ranks,{...context,chargeRatio:.24});
    if(ranks['charge-3'])add('lowEnergy','Energy per shot',base.energyCost,low.energyCost,'',['charge-2','charge-3'],'Below 25% charge');
    if(type==='beam')add('falloff','Damage at 50% ordinary falloff',base.damage*.5,pilotTrainingDamageAtRange(base.damage*.5,base.damage,ranks,{kind:type}),'',['beam-3'],'At an example falloff point');
    if(type==='pulse'||type==='kinetic')add('close','Damage',base.damage,pilotTrainingDamageAtRange(base.damage,base.damage,ranks,{kind:type,rangeRatio:0}),'',['gun-3'],'Maximum within 25% range; fades to zero at 50%');
    return {rows};
  }
  if(!next)return {rows:[],unavailable:'Select a compatible mount to preview ship-level effects.'};
  const normal=derivePilotTrainingEffects(ranks),low=derivePilotTrainingEffects(ranks,{shieldRatio:.2,chargeRatio:.2,speedRatio:.8,reversingLateral:true});
  if(kind==='shield'){
    add('shield','Shield capacity',next.shield,trainingShieldMax(next,{training:{ranks}}),' HP',['shield-1'],'','shield');
    if(pilot.allocation){const recharge=poweredShieldRecharge(next,pilot);
      add('recharge','Shield recharge',recharge,recharge*(1+normal.shieldRecharge),' HP/s',['shield-2'],'Current power allocation','recharge');
      if(ranks['shield-3'])add('lowShield','Shield recharge',recharge,recharge*(1+low.shieldRecharge),' HP/s',['shield-2','shield-3'],'Below 30% shield; current power allocation');}
  }else if(kind==='reactor'){
    add('capacitor','Capacitor capacity',baseCapacitorMax(next),trainingCapacitorMax({training:{ranks}},next),'',['charge-1']);
    add('cost','Energy weapon cost',100,100*(1-normal.energyCostReduction),'%',['charge-2'],'Normal charge');
    if(ranks['charge-3'])add('lowCost','Energy weapon cost',100,100*(1-low.energyCostReduction),'%',['charge-2','charge-3'],'Below 25% charge');
  }else if((kind==='drive'||kind==='thrusters')&&pilot.allocation){
    const drive=driveCapability(pilot.allocation,next.drive),speed=drive.speedLimit*(1+lootStat(pilot,'drive-speed'));
    if(kind==='drive'){
      add('speed','Ship cruise speed',speed,speed*(1+normal.forwardSpeed),' m/s',['drive-2'],'Current power allocation','speed');
      add('accel','Forward acceleration',drive.ratedAcceleration,drive.ratedAcceleration*(1+normal.forwardAcceleration),' m/s²',['drive-1'],'Pure thrust, uncapped; current power allocation');
      if(ranks['drive-3'])add('highAccel','Forward acceleration',drive.ratedAcceleration,drive.ratedAcceleration*(1+low.forwardAcceleration),' m/s²',['drive-1','drive-3'],'Above 50% rated speed; uncapped');
      const wind=secondWindModifiers({active:{slot:'secondWind',rank:ranks['active-1']??0}}),overdrive=next.drive.overdrive??stockOverdrive;
      const burst=speed*(1+normal.forwardSpeed)*(1+overdrive.speed);
      add('windSpeed','Overdrive speed',burst,burst*wind.speedMultiplier,' m/s',['active-1'],`Second Wind active · ${PILOT_TRAINING_ACTIVE_RULES.secondWind.duration} seconds`);
      const drain=overdriveDrainRate(pilot,next.drive);
      add('windDrain','Overdrive drain',drain,drain*wind.drainMultiplier,' /s',['active-1'],`Second Wind active · ${PILOT_TRAINING_ACTIVE_RULES.secondWind.duration} seconds`);
    }else{
      add('lateral','Lateral acceleration',drive.ratedAcceleration,drive.ratedAcceleration*(1+normal.lateralAcceleration),' m/s²',['jets-1'],'Pure strafe or lift, uncapped');
      if(ranks['jets-3'])add('reverse','Lateral acceleration',drive.ratedAcceleration,drive.ratedAcceleration*(1+low.lateralAcceleration),' m/s²',['jets-1','jets-3'],'Reversing lateral motion, uncapped');
      add('braking','Braking acceleration',drive.ratedAcceleration,drive.ratedAcceleration*(1+normal.braking),' m/s²',['jets-2','veteran-2'],'Uncapped motion; combined skill bonus capped at 25%');
      add('turn','Yaw response',drive.yawLimit,drive.yawLimit*(1+normal.turnResponse),' rad/s',['veteran-1']);
      if(ranks['veteran-3'])add('highTurn','Yaw response',drive.yawLimit,drive.yawLimit*(1+low.turnResponse),' rad/s',['veteran-1','veteran-3'],'Above 70% rated speed');
      add('drift','Drift correction bonus',0,normal.driftCorrection*100,'%',['veteran-2'],'Flight assist');
    }
  }
  return {rows};
}
