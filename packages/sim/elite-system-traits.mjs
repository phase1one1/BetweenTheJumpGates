import {damageTypes,resolvePilotLoadoutSafe} from './flight-content.mjs';
import {eliteNow,eliteReady,eliteWindow,startEliteCooldown} from './elite-state.mjs';
import {pilotCapacitorMax} from './pilot-training-power.mjs';
import {cue} from './unique-traits.mjs';
import {duelOpponent} from './pilot-duels.mjs';
import {auxiliaryReactorSlot} from './systems-stock.mjs';

const windows=new WeakMap();
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mobile=ship=>ship?.hull>0&&!ship.destroyed&&!ship.disabled&&!ship.docked&&!ship.jump&&!ship.inTransit&&!ship.trainingRecoverySeconds;
const ratio=(value,max)=>max>0?value/max:0;
const active=(entry,now)=>entry?.state.until>now;

export function fittedEliteSystem(pilot,baseId,fit=resolvePilotLoadoutSafe(pilot)){
  return fit?.installed.find(part=>part.id===baseId+'_e'&&part.mountId!==auxiliaryReactorSlot);
}

function fittedWindow(world,pilot,baseId,fit){
  const part=fittedEliteSystem(pilot,baseId,fit);
  if(!part)return;
  return {id:part.id,mountId:part.mountId,state:eliteWindow(world,pilot,part.id,part.mountId)};
}

function start(world,pilot,entry,seconds,text){
  if(!entry||!startEliteCooldown(world,pilot,entry.id,entry.mountId))return false;
  entry.state.until=eliteNow(world)+seconds;
  cue(pilot,entry.id,text,'violet');
  return true;
}

function find(world,id){
  if(!id)return;
  return world.pilots.get(id)??[world.traffic,world.targets,world.raiders,world.ambientTraffic].flatMap(list=>list??[]).find(ship=>ship.id===id);
}

function selectedWard(world,escort){
  const id=escort.input?.pdTarget?.split(':').slice(1).join(':');
  const ward=find(world,id);
  if(!mobile(ward)||ward===escort||!(ward.maxShield>0)||range(ward,escort)>1200)return;
  const friendlyPilot=ward.account&&duelOpponent(escort)!==ward;
  const missionWard=!ward.account&&Boolean(ward.missionWardState||ward.wardCovered||ward.frontierRole==='ward');
  if(friendlyPilot||missionWard)return ward;
}

function hemisphere(target,contact,source){
  const from=contact??source?.attacker??find(source.world,source.attackerId);
  if(!from)return;
  const vector=[from.x-target.x,from.y-target.y,from.z-target.z];
  const norm=Math.hypot(...vector);
  if(norm>1e-6)return vector.map(component=>component/norm);
}

/** Before a legitimate hit enters the ordinary damage layers. */
export function eliteSystemHitBegin(target,weapon,source,contact,damage=weapon.damage){
  const world=source?.world;
  if(!world||!(target.shield>0)||!target.account)return;
  const fit=resolvePilotLoadoutSafe(target);
  const previous={shieldBefore:target.shield,hullBefore:target.hull,absorbed:false};
  const fold=fittedWindow(world,target,'vorlonSheath',fit);
  const now=eliteNow(world);
  if(fold?.state.absorbUntil>now&&target.capacitor>=20&&damage*damageTypes[weapon.damageType].shield*(weapon.shieldDamageFactor??1)>=20&&
    startEliteCooldown(world,target,fold.id,fold.mountId)){
    target.capacitor-=20;
    fold.state.absorbUntil=0;
    previous.absorbed=true;
    cue(target,fold.id,'Pericardial Fold absorbed the incoming hit.','violet');
    return previous;
  }
  const lattice=fittedWindow(world,target,'latticeShield',fit);
  if(lattice){
    const bearing=hemisphere(target,contact,source),previousHit=lattice.state.bearing;
    if(bearing){
      lattice.state.bearing={vector:bearing,at:now};
      const opposing=previousHit&&now-previousHit.at<=3&&bearing.reduce((dot,value,index)=>dot+value*previousHit.vector[index],0)<0;
      if(opposing&&start(world,target,lattice,5,'Facet Recirculator canceled the crossfire hit and restored shields.')){
        previous.absorbed=true;
        target.shield=Math.min(target.maxShield,target.shield+target.maxShield*.25);
      }
    }
  }
  return previous;
}

/** Apply guard and ward transfer in shield HP, leaving the ordinary armor/hull layers in charge of spillover. */
export function eliteSystemShieldDamage(target,weapon,source,damage,factor){
  const world=source?.world;
  if(!world||!(damage>0)||!(factor>0))return;
  const now=eliteNow(world);
  let scale=1,spent=0;
  if(target.account){
    const fit=resolvePilotLoadoutSafe(target);
    const adaptation=fittedWindow(world,target,'sheathShield',fit);
    if(target.shield>0&&active(adaptation,now))scale=adaptation.state.damageType===weapon.damageType ? .4 : 1.1;
    const guard=fittedWindow(world,target,'courierScreen',fit);
    if(active(guard,now)&&guard.state.pool>0){
      const absorbed=Math.min(damage*factor*scale,guard.state.pool);
      guard.state.pool-=absorbed;
      spent+=absorbed;
    }
  }
  const shieldDamage=damage*factor*scale-spent;
  if(target.shield>0&&shieldDamage>0){
    for(const escort of world.pilots.values()){
      if(escort===target||!mobile(escort)||!(escort.shield>0)||range(escort,target)>1200)continue;
      const transfer=fittedWindow(world,escort,'escortScreen');
      if(!transfer||duelOpponent(escort)===target)continue;
      if(!active(transfer,now)){
        if(selectedWard(world,escort)!==target||!start(world,escort,transfer,8,'Stationkeeper Coil is screening '+target.name+'.'))continue;
        transfer.state.ward=target;
      }
      if(transfer.state.ward!==target)continue;
      const points=Math.min(shieldDamage*.4,target.shield*.4,escort.shield/.6);
      escort.shield=Math.max(0,escort.shield-points*.6);
      spent+=points;
      break;
    }
  }
  if(spent||scale!==1)return {damage:Math.max(0,damage-spent/(factor*scale)),scale};
}

/** Called only after a legitimate hit has resolved. Returning defensive fields never undo armor or hull damage. */
export function eliteSystemHitEnd(pilot,weapon,source,hit,impactLayer){
  const world=source?.world;
  if(!world||!pilot.account||!impactLayer||!mobile(pilot))return;
  const fit=resolvePilotLoadoutSafe(pilot);
  if(!fit)return;
  const shieldRatio=ratio(pilot.shield,pilot.maxShield);
  if(hit?.shieldBefore>0&&pilot.shield<=0){
    const restart=fittedWindow(world,pilot,'compactScreen',fit);
    if(start(world,pilot,restart,5,'Orion Surge Cage restarted the collapsed shield.')){
      pilot.shield=pilot.maxShield*.6;
      pilot.shieldDelay=0;
    }
  }
  const adaptation=fittedWindow(world,pilot,'sheathShield',fit);
  if(shieldRatio>0&&shieldRatio<.75&&start(world,pilot,adaptation,8,'Living Counterweave adapted to the incoming attack.')){
    adaptation.state.damageType=weapon.damageType;
  }
  const fold=fittedWindow(world,pilot,'vorlonSheath',fit);
  if(fold&&shieldRatio>=.15&&shieldRatio<=.45&&!(fold.state.absorbUntil>eliteNow(world))&&eliteReady(world,pilot,fold.id,fold.mountId)){
    fold.state.absorbUntil=eliteNow(world)+6;
    cue(pilot,fold.id,'Pericardial Fold armed. Keep 20 charge in reserve.','violet');
  }
  if(ratio(pilot.hull,pilot.maxHull)<.6&&start(world,pilot,fittedWindow(world,pilot,'houseReactor',fit),7,'Palace Isolation Core restored charge.')){
    pilot.capacitor=Math.min(pilotCapacitorMax(pilot),pilot.capacitor+25);
  }
}

export function eliteSystemShieldDelay(pilot,seconds,world){
  const field=world&&pilot.account&&fittedWindow(world,pilot,'compactScreen');
  return (field?active(field,eliteNow(world)):pilot.eliteSystemFx?.quickShield)?seconds*.5:seconds;
}

export const eliteSystemRechargeFactor=pilot=>pilot.eliteSystemFx?.recharge??1;
export const eliteSystemCapacitorFactor=pilot=>pilot.eliteSystemFx?.capacitor??1;

function trackPilot(pilot,world){
  const previous=windows.get(pilot);
  const tag=[pilot.loadoutId,pilot.account?.shipGeneration,world.systemId,pilot.docked,pilot.jump?.id,pilot.disabled].join('|');
  if(previous?.tag===tag)return previous;
  const next={tag,lastPower:pilot.power,overdrive:false,driveSeconds:0,strafe:0,strafeSeconds:0,brakeSeconds:0,rollBrakeSeconds:0};
  windows.set(pilot,next);
  return next;
}

/** Only actual powered discharges reset the quiet window. */
export function eliteSystemEnergyDischarge(world,pilot){
  const resonant=fittedWindow(world,pilot,'crystalReactor');
  if(!resonant)return;
  const now=eliteNow(world),previous=resonant.state.lastDischarge??resonant.state.createdAt;
  resonant.state.lastDischarge=now;
  if(now-previous>=3)start(world,pilot,resonant,6,'Resonant Heart Core started an enhanced recharge cycle.');
}

function startScreenTransitions(world,pilot,fit,motion,now,dt){
  const charging=pilot.overdrive===true,shieldRatio=ratio(pilot.shield,pilot.maxShield);
  if(charging&&!motion.overdrive&&pilot.maxShield>0&&shieldRatio<.5){
    const guard=fittedWindow(world,pilot,'courierScreen',fit);
    if(start(world,pilot,guard,6,'Mailrunner Shield Cage is covering the overdrive escape.'))guard.state.pool=pilot.maxShield*.45;
  }
  const returnCircuit=fittedWindow(world,pilot,'rangerScreen',fit);
  if(!charging&&motion.overdrive&&pilot.maxShield>0&&shieldRatio<.5&&pilot.capacitor>=20&&
    start(world,pilot,returnCircuit,8,'Ranger Return Circuit diverted charge back to shields.')){
    pilot.capacitor-=20;
    pilot.shield+=pilot.maxShield*.15;
    returnCircuit.state.remaining=4;
  }
  if(active(returnCircuit,now)&&returnCircuit.state.remaining>0&&!(pilot.shieldDelay>0)){
    const seconds=Math.min(dt,returnCircuit.state.remaining);
    returnCircuit.state.remaining-=seconds;
    pilot.shield=Math.min(pilot.maxShield,pilot.shield+pilot.maxShield*.30/4*seconds);
  }
}

function setPowerFactors(world,pilot,fit,motion,now,fx){
  const restart=fittedWindow(world,pilot,'compactScreen',fit);
  fx.quickShield=active(restart,now);
  if(active(fittedWindow(world,pilot,'courierScreen',fit),now)&&pilot.overdrive)fx.overdriveCost=1.1;
  if(active(fittedWindow(world,pilot,'latticeShield',fit),now))fx.recharge*=2;
  const fusion=fittedWindow(world,pilot,'fusionReactor',fit);
  if(motion.lastPower!=='weapons'&&pilot.power==='weapons'&&ratio(pilot.capacitor,pilotCapacitorMax(pilot))<.5){
    start(world,pilot,fusion,6,'Shift-Change Fusion Core is recovering capacitor charge.');
  }
  if(active(fusion,now)){fx.capacitor*=1.90;fx.recharge*=.9;}
  const resonant=fittedWindow(world,pilot,'crystalReactor',fit);
  if(active(resonant,now))fx.capacitor*=2.60;
  const house=fittedWindow(world,pilot,'houseReactor',fit);
  if(active(house,now))fx.reactorMultiplier=1.35;
}

export function eliteSystemDrive(pilot,drive){
  const multiplier=pilot.eliteSystemFx?.reactorMultiplier;
  return multiplier?{...drive,reactorAvailableW:drive.reactorAvailableW*multiplier}:drive;
}

function motionWindows(world,pilot,fit,motion,now,dt,fx){
  const input=pilot.input??{};
  const speedRatio=ratio(pilot.speed,pilot.speedLimit);
  const brake=!!input.brake,strafe=Math.sign(input.strafe??0);
  const reverse=!!strafe&&!!motion.strafe&&strafe===-motion.strafe;
  if(active(fittedWindow(world,pilot,'courierDrive',fit),now))fx.exitSpeed=1.2;
  const dispatch=fittedWindow(world,pilot,'houseDrive',fit);
  if(pilot.overdrive)motion.driveSeconds+=dt;
  else if(motion.overdrive){
    motion.burnEnded=motion.driveSeconds>=2?now:undefined;
    motion.driveSeconds=0;
  }
  if(brake&&motion.burnEnded!==undefined&&now-motion.burnEnded<=3){
    if(start(world,pilot,dispatch,5,'Estate Dispatch Governor opened the retro-thrust circuit.'))motion.burnEnded=undefined;
  }
  if(active(dispatch,now))fx.braking*=1.35;
  const phase=fittedWindow(world,pilot,'phaseDrive',fit);
  if(phase){
    fx.lateral*=1.38;
    const prior=phase.state.incoming??new Set();
    const incoming=world.shots.filter(shot=>shot.lockId===pilot.id&&shot.primitive==='guided_projectile'&&!world.pilots.has(shot.ownerId));
    if(incoming.some(shot=>!prior.has(shot.id)))phase.state.lockedAt=now;
    phase.state.incoming=new Set(incoming.map(shot=>shot.id));
    if(strafe&&phase.state.lockedAt>=now-3&&start(world,pilot,phase,6,'Vanishing Step Coupler broke missile guidance.')){
      phase.state.reversed=false;
    }
    if(active(phase,now)){
      if(reverse)phase.state.reversed=true;
      if(phase.state.reversed)fx.lateral*=1.55;
    }
  }
  const cradle=fittedWindow(world,pilot,'vernierJets',fit);
  if(cradle){
    if(speedRatio<.6)fx.lateral*=1.5;
    if(speedRatio>.7)fx.roll*=.9;
    motion.brakeSeconds=brake&&speedRatio<.35?motion.brakeSeconds+dt:0;
    if(motion.brakeSeconds+1e-8>=.5&&start(world,pilot,cradle,4,'Cradle Twelve Verniers increased drift correction.'))motion.brakeSeconds=0;
    if(active(cradle,now))fx.drift=1.6;
  }
  const tug=fittedWindow(world,pilot,'pivotJets',fit);
  if(tug){
    fx.roll*=1.45;fx.lateral*=.9;
    const ratedKg=fit.hull.outfitMassKg-(fit.hull.trainingMassKg??0);
    motion.rollBrakeSeconds=brake&&fit.massKg>=ratedKg*.7?motion.rollBrakeSeconds+dt:0;
    if(motion.rollBrakeSeconds+1e-8>=.4&&start(world,pilot,tug,3,'Loaded Tug Bank doubled yaw and pitch response.'))motion.rollBrakeSeconds=0;
    if(active(tug,now)){fx.yaw*=2;fx.pitch*=2;}
  }
  const gimbal=fittedWindow(world,pilot,'gimbalJets',fit);
  if(gimbal){
    fx.lateral*=1.45;fx.roll*=.9;
    if(reverse&&motion.strafeSeconds+1e-8>=.5)start(world,pilot,gimbal,3,'Three-Axis Crossfeed increased pitch and yaw response.');
    if(active(gimbal,now)){fx.pitch*=1.5;fx.yaw*=1.5;}
  }
  motion.strafeSeconds=strafe===motion.strafe&&strafe?motion.strafeSeconds+dt:strafe?dt:0;
  motion.strafe=strafe;
}

/** Call once per system tick after the actual overdrive engage/release decision. */
export function stepEliteSystemTraits(world,pilot,dt){
  const fit=mobile(pilot)?resolvePilotLoadoutSafe(pilot):undefined;
  if(!fit?.installed.some(part=>part.mountId!==auxiliaryReactorSlot&&part.id.endsWith('_e'))){delete pilot.eliteSystemFx;return;}
  const now=eliteNow(world),motion=trackPilot(pilot,world);
  const fx={recharge:1,capacitor:1,yaw:1,pitch:1,roll:1,lateral:1,braking:1,drift:1};
  startScreenTransitions(world,pilot,fit,motion,now,dt);
  setPowerFactors(world,pilot,fit,motion,now,fx);
  motionWindows(world,pilot,fit,motion,now,dt,fx);
  motion.overdrive=pilot.overdrive===true;
  motion.lastPower=pilot.power;
  pilot.eliteSystemFx=fx;
}

/** Keep the lock target for collision handling while temporarily suppressing NPC guidance. */
export function elitePhaseGuidanceBlocked(world,pilot,shot){
  return !!pilot&&shot.primitive==='guided_projectile'&&!world.pilots.has(shot.ownerId)&&
    active(fittedWindow(world,pilot,'phaseDrive'),eliteNow(world));
}

// Manual lane recovery has already paid the shared drive cooldown.
export function eliteCourierExit(world,pilot){
  const courier=fittedWindow(world,pilot,'courierDrive');
  if(!courier)return;
  courier.state.until=eliteNow(world)+6;
  cue(pilot,courier.id,'Blue Lane Coupler boosted exit speed for 6 s.','blue');
}

/** Apply the same finite per-axis values in room and prediction. */
export function eliteSystemMotion(pilot,training){
  const fx=pilot.eliteSystemFx;
  if(!fx)return training;
  if(fx.exitSpeed)pilot.speedLimit*=fx.exitSpeed;
  pilot.yawLimit*=fx.yaw;pilot.pitchLimit*=fx.pitch;pilot.rollLimit*=fx.roll;
  return {...training,lateralAcceleration:(1+training.lateralAcceleration)*fx.lateral-1,
    braking:(1+training.braking)*fx.braking-1,driftCorrection:(1+training.driftCorrection)*fx.drift-1};
}
