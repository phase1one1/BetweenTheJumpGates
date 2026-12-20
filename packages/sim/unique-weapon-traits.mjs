// Signature capabilities of the weapon Uniques (spec 27.2; docs/reviews/item-affix-design-20261127.md 3.1). Server authoritative.
// A Unique fires its own weapon profile, which carries `signatureTrait` (packages/sim/signature-fx.mjs). flight-combat.mjs calls the
// small hooks below; everything a trait remembers lives in pilot.uniqueTraits[trait] and is never saved. A trait is visible in play
// through pilot.traitStatus (HUD pips), world.traitEvents (flash, ring, sound cue at a point) and shot.fx (a changed bolt colour),
// and every trait is limited by a window, a cooldown or an event it needs (the tuning table).
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {mountControl} from './mount-controls.mjs';
import {isCapitalHull} from './capital-hulls.mjs';

export const SECONDS_PER_TICK=1/30;
export const traitTuning={
  coldLens:{window:1,perHit:.05,maxStacks:5},
  secondGrid:{every:6,side:.7},
  heatSink:{warmSeconds:2,activeSeconds:5,cooldownSeconds:8,rate:1.2,gap:.5},
  fan:{everySeconds:4,spreadDegrees:5},
  breaker:{everySeconds:3,bonus:.5},
  surveyMark:{seconds:8,perTargetSeconds:15},
  stitch:{pauseSeconds:4,everySeconds:12},
  overpenetration:{fraction:.5},
  quickFollowUp:{everySeconds:6},
  pair:{damage:.6,side:1.4},
  secondBlast:{delaySeconds:.6,damage:.3,reach:80},
  hardened:{},
  chorus:{side:1.6},
  umbrella:{radius:600,everySeconds:1},
  closeGuard:{range:200,multiplier:2},
};
export const traitNames={coldLens:'Cold lens',secondGrid:'Second grid',heatSink:'Heat sink',fan:'Fan',breaker:'Breaker',surveyMark:'Survey mark',
  stitch:'Stitch',overpenetration:'Overpenetration',quickFollowUp:'Quick follow-up',pair:'Pair',secondBlast:'Second blast',hardened:'Hardened',
  chorus:'Chorus',umbrella:'Umbrella',closeGuard:'Close guard',kiln:'Kiln',longReach:'Long Reach'};
export const weaponTraitIds=Object.keys(traitNames);

const clock=world=>world.tick*SECONDS_PER_TICK;
const kilnWarmup=2;
const stateOf=(pilot,trait)=>((pilot.uniqueTraits??={})[trait]??={});

// A valid tracking tick preserves heat between pulses. A missed trigger or
// lost bearing breaks the chain even if it occurred entirely during cooldown.
export function trackKiln(world,pilot,weapon){
  const mounts=stateOf(pilot,'kiln'),key=weapon.mountId;
  const previous=mounts[key];
  if(previous?.tick!==world.tick-1||previous?.selected!==pilot.input.pdTarget)
    mounts[key]={selected:pilot.input.pdTarget};
  mounts[key].tick=world.tick;
}
export function coolKiln(pilot,weapon){
  delete stateOf(pilot,'kiln')[weapon.mountId];
}
const isShip=target=>!!target&&!target.oreRock&&!target.boxes&&Number.isFinite(target.hull);
const length=(x,y,z)=>Math.hypot(x,y,z);
const unit=v=>{const n=length(v.x,v.y,v.z)||1;return {x:v.x/n,y:v.y/n,z:v.z/n};};

/** A cue: one flash, ring or sound at a point, shown to every client for about 0.4 s, and the pilot's latest HUD cue. */
export function traitCue(world,pilot,type,at,extra){
  (world.traitEvents??=[]).push({id:++world.serial,tick:world.tick,type,ownerId:pilot?.id,x:at?.x??pilot?.x??0,y:at?.y??pilot?.y??0,z:at?.z??pilot?.z??0,
    expiresAt:world.tick+12,...extra});
  if(pilot)pilot.weaponTraitCue={type,tick:world.tick};
}

// ---- firing -------------------------------------------------------------------------------------------------------------------------

const ONE=Object.freeze({side:0,yaw:0,pitch:0,damage:1});
/** Rotate a unit direction by small yaw and pitch angles (radians) about the muzzle's own right and up axes. */
export function deflect(direction,yaw,pitch){
  if(!yaw&&!pitch)return direction;
  const up0=Math.abs(direction.y)>.95?{x:1,y:0,z:0}:{x:0,y:1,z:0};
  const right=unit({x:up0.y*direction.z-up0.z*direction.y,y:up0.z*direction.x-up0.x*direction.z,z:up0.x*direction.y-up0.y*direction.x});
  const up={x:direction.y*right.z-direction.z*right.y,y:direction.z*right.x-direction.x*right.z,z:direction.x*right.y-direction.y*right.x};
  const a=Math.tan(yaw),b=Math.tan(pitch);
  return unit({x:direction.x+right.x*a+up.x*b,y:direction.y+right.y*a+up.y*b,z:direction.z+right.z*a+up.z*b});
}
/** The muzzle origin shifted sideways (metres along the pilot's right axis), for the second grid and the paired rounds. */
export function shiftSide(from,pilot,metres){
  if(!metres)return from;
  const cy=Math.cos(pilot.yaw),sy=Math.sin(pilot.yaw);
  return {...from,x:from.x+cy*metres,z:from.z-sy*metres};
}

/**
 * Called by fireWeapon once the shot is certain (cooldown clear, power and ammunition paid for). Returns
 * {weapon, volley:[{side,yaw,pitch,damage,fx,shot}], ammo} - the profile to cycle with, the rounds to launch and the magazine they cost.
 */
export function onFire(world,pilot,weapon,control){
  const trait=weapon.signatureTrait,now=clock(world),state=stateOf(pilot,trait),out={weapon,volley:[ONE],ammo:1};
  switch(trait){
    case 'secondGrid':{
      state.shots=(state.shots??0)+1;
      if(state.shots>=traitTuning.secondGrid.every){
        state.shots=0;
        const side=traitTuning.secondGrid.side;
        out.volley=[{...ONE,side:-side},{...ONE,side}];
        traitCue(world,pilot,'secondGrid');
      }
      break;
    }
    case 'heatSink':{
      const t=traitTuning.heatSink;
      if(now-(state.lastShot??-9)>t.gap)state.chainStart=now;
      state.lastShot=now;
      if(!(now<(state.activeUntil??-1))&&now>=(state.coolUntil??-1)&&now-state.chainStart>=t.warmSeconds){
        state.activeUntil=now+t.activeSeconds;state.coolUntil=state.activeUntil+t.cooldownSeconds;
        traitCue(world,pilot,'heatSink');
      }
      if(now<state.activeUntil){
        // A 30 Hz tick rounds every cycle up to whole ticks, which would swallow a 20 % gain on a 0.13 s gun: carry the rounding forward.
        const scale=0.83+pilot.weaponPower*0.32,desired=weapon.cooldown/scale/t.rate,want=Math.max(0,desired-(state.carry??0));
        state.carry=Math.max(1,Math.ceil(want/SECONDS_PER_TICK-1e-6))*SECONDS_PER_TICK-want;
        out.weapon={...weapon,cooldown:want*scale};
        out.volley=[{...ONE,fx:'hot'}];
      }
      break;
    }
    case 'fan':{
      if(now>=(state.readyAt??0)){
        state.readyAt=now+traitTuning.fan.everySeconds;
        const a=traitTuning.fan.spreadDegrees*Math.PI/180;
        out.volley=[{...ONE,yaw:-a},ONE,{...ONE,yaw:a}];
        traitCue(world,pilot,'fan');
      }
      break;
    }
    case 'pair':{
      const {damage,side}=traitTuning.pair;
      out.volley=[{...ONE,side:-side,damage},{...ONE,side,damage}];
      break;
    }
    case 'chorus':{
      if(control.ammo>=2){
        out.ammo=2;
        const side=traitTuning.chorus.side;
        out.volley=[{...ONE,side:-side},{...ONE,side}];
        traitCue(world,pilot,'chorus');
      }
      break;
    }
    case 'hardened':out.volley=[{...ONE,shot:{hardened:true}}];break;
    case 'stitch':state.pulses={count:0,hits:[]};break;
    default:
  }
  return out;
}

// ---- hits ---------------------------------------------------------------------------------------------------------------------------

/** Called before a hit lands. Returns the weapon profile to apply (damage may be raised). `range` is the distance to the target. */
export function beforeHit(world,pilot,weapon,target,range){
  const trait=weapon.signatureTrait;
  if(!pilot||!trait)return weapon;
  const now=clock(world),state=stateOf(pilot,trait);
  let mult=1;
  switch(trait){
    case 'kiln':{
      const chain=state[weapon.mountId];
      if(!isShip(target)||chain?.tick!==world.tick)return weapon;
      if(chain.id!==target.id){chain.id=target.id;chain.start=world.tick;}
      return (world.tick-chain.start)*SECONDS_PER_TICK>=kilnWarmup ? {...weapon,kilnHot:true} : weapon;
    }
    case 'coldLens':{
      const t=traitTuning.coldLens;
      if(isShip(target)&&state.target===target.id&&now-state.last<=t.window)mult=1+t.perHit*Math.min(t.maxStacks,state.stacks??0);
      if(mult>1)traitCue(world,pilot,'coldLens',target,{level:Math.round((mult-1)*100)});
      break;
    }
    case 'breaker':
      if((target.oreRock||target.disabled)&&now-(state.last??-9)>=traitTuning.breaker.everySeconds){
        mult=1+traitTuning.breaker.bonus;state.last=now;traitCue(world,pilot,'breaker',target);
      }
      break;
    case 'closeGuard':
      if(weapon.pointDefense&&isShip(target)&&range<=traitTuning.closeGuard.range){
        mult=traitTuning.closeGuard.multiplier;
        if(now-(state.cueAt??-9)>.5){state.cueAt=now;traitCue(world,pilot,'closeGuard',target);}
      }
      break;
    default:
  }
  return mult===1?weapon:{...weapon,damage:weapon.damage*mult};
}

/** Called after a hit landed on `target` (any contact). `weapon` is the profile before beforeHit's change. */
export function afterHit(world,pilot,weapon,target,range,point){
  const trait=weapon.signatureTrait;
  if(!pilot||!trait)return;
  const now=clock(world),state=stateOf(pilot,trait);
  switch(trait){
    case 'coldLens':
      if(!isShip(target))break;
      if(state.target===target.id&&now-state.last<=traitTuning.coldLens.window)state.stacks=Math.min(traitTuning.coldLens.maxStacks,(state.stacks??0)+1);
      else state.stacks=1;
      state.target=target.id;state.last=now;
      break;
    case 'surveyMark':{
      if(!isShip(target))break;
      const marks=world.surveyMarks??=new Map(),entry=marks.get(target.id);
      if(entry&&now<entry.coolUntil)break;
      marks.set(target.id,{until:now+traitTuning.surveyMark.seconds,coolUntil:now+traitTuning.surveyMark.perTargetSeconds,by:pilot.id});
      traitCue(world,pilot,'surveyMark',target);
      break;
    }
    case 'secondBlast':
      if(isShip(target)&&weapon.primitive==='guided_projectile'){
        const t=traitTuning.secondBlast;
        (world.traitQueue??=[]).push({at:now+t.delaySeconds,kind:'blast',ownerId:pilot.id,targetId:target.id,point:{...point},
          weapon:{...weapon,signatureTrait:undefined,damage:weapon.damage*t.damage,radius:Math.max(weapon.radius,4)},reach:t.reach});
        traitCue(world,pilot,'secondBlastPrime',point);
      }
      break;
    case 'quickFollowUp':
      if(isShip(target)&&now>=(state.readyAt??0)&&!state.primed){state.primed=true;state.readyAt=now+traitTuning.quickFollowUp.everySeconds;traitCue(world,pilot,'quickFollowUp');}
      break;
    case 'stitch':
      if(state.pulses&&isShip(target)&&(target.maxShield>0||target.shield!==undefined))state.pulses.hits.push(target.id);
      break;
    default:
  }
}

/** A pulse of a burst beam left the muzzle (`target` undefined for a miss). Stitch closes its burst on the last pulse. */
export function onBeamPulse(world,pilot,weapon,target){
  if(weapon.signatureTrait==='kiln'&&!isShip(target))coolKiln(pilot,weapon);
  if(weapon.signatureTrait!=='stitch')return;
  const now=clock(world),state=stateOf(pilot,'stitch'),shots=weapon.burstShots??3;
  const burst=state.pulses;
  if(!burst)return;
  burst.count++;
  if(burst.count<shots)return;
  const hits=burst.hits;
  state.pulses=undefined;
  if(hits.length<shots||hits.some(id=>id!==hits[0])||now<(state.readyAt??0)||!target)return;
  if(target.id!==hits[0])return;
  state.readyAt=now+traitTuning.stitch.everySeconds;
  target.shieldDelay=Math.max(target.shieldDelay??0,traitTuning.stitch.pauseSeconds);
  target.shieldPausedUntil=now+traitTuning.stitch.pauseSeconds;
  traitCue(world,pilot,'stitch',target,{targetId:target.id});
}

/** A charged slug that destroyed a fighter or a missile carries on at half damage. Mutates `shot` and returns true when it does. */
export function carryOn(world,shot,target,point,travelled){
  if(shot.penetrated||!(shot.weaponId&&shot.damage>0))return false;
  const destroyed=target&&(target.hull<=0||target.destroyed||target.interceptHealth<=0);
  if(!destroyed||target.oreRock||target.boxes)return false;
  if(isShip(target)&&isCapitalHull(target.hullId))return false;
  const dir=shot.direction;
  Object.assign(shot,{x:point.x+dir.x*.6,y:point.y+dir.y*.6,z:point.z+dir.z*.6,traveled:shot.traveled+travelled+.6,
    damage:shot.damage*traitTuning.overpenetration.fraction,penetrated:true,fx:'carry'});
  const owner=world.pilots.get(shot.ownerId);
  traitCue(world,owner,'overpenetration',point,{ownerId:shot.ownerId});
  return true;
}

/** Hardened missiles ignore the first point-defence hit. Returns true when this hit is shrugged off. */
export function shrugOff(world,missile){
  if(!missile?.hardened||missile.hardenedSpent)return false;
  missile.hardenedSpent=true;
  const owner=world.pilots.get(missile.ownerId);
  traitCue(world,owner,'hardened',missile);
  return true;
}

// ---- charge, umbrella, queue and status -----------------------------------------------------------------------------------------

/** Quick follow-up: the next winding of a coil is instant while primed. Called by the secondary trigger before it winds. */
export function instantCharge(world,pilot,weapon){
  if(weapon.signatureTrait!=='quickFollowUp')return false;
  const state=stateOf(pilot,'quickFollowUp');
  if(!state.primed)return false;
  return true;
}
export function spendInstantCharge(world,pilot){
  const state=stateOf(pilot,'quickFollowUp');state.primed=false;
  traitCue(world,pilot,'quickFollowUpCharge');
}

/** Umbrella: missiles locked on another pilot within the radius of this one, while the cover is ready. */
export function umbrellaThreats(world,pilot,weapon,validIncoming){
  if(weapon.signatureTrait!=='umbrella')return [];
  const state=stateOf(pilot,'umbrella');
  if(clock(world)<(state.readyAt??0))return [];
  const out=[];
  for(const wing of world.pilots.values()){
    if(wing===pilot||wing.disabled||wing.docked||wing.hull<=0)continue;
    if(length(wing.x-pilot.x,wing.y-pilot.y,wing.z-pilot.z)>traitTuning.umbrella.radius)continue;
    for(const shot of world.shots)if(shot.lockId===wing.id&&validIncoming(world,wing,shot))out.push(shot);
  }
  return out;
}
export function umbrellaCovered(world,pilot,missile){
  const state=stateOf(pilot,'umbrella');
  state.readyAt=clock(world)+traitTuning.umbrella.everySeconds;
  traitCue(world,pilot,'umbrella',missile);
}

/** Queue entries that are due (removed from the queue). The caller applies them. */
export function takeDue(world){
  const queue=world.traitQueue;
  if(!queue?.length)return [];
  const now=clock(world),due=queue.filter(item=>item.at<=now);
  if(due.length)world.traitQueue=queue.filter(item=>item.at>now);
  return due;
}

/** Once per tick for each pilot: status for the HUD, expired marks and cues. */
export function stepTraits(world,pilot){
  const now=clock(world);
  if(world.traitEventsTick!==world.tick){
    world.traitEventsTick=world.tick;
    if(world.traitEvents?.length)world.traitEvents=world.traitEvents.filter(event=>event.expiresAt>world.tick);
    if(world.surveyMarks)for(const [id,mark] of world.surveyMarks)if(now>mark.coolUntil)world.surveyMarks.delete(id);
  }
  const fit=resolvePilotLoadout(pilot),status=[];
  for(const weapon of [...fit.weaponGroups.primary,...fit.weaponGroups.secondary]){
    const trait=weapon.signatureTrait;
    if(!trait)continue;
    const state=pilot.uniqueTraits?.[trait]??{},entry={trait,name:traitNames[trait],mountId:weapon.mountId,pips:0,max:0,active:false,meter:0};
    switch(trait){
      case 'kiln':{
        const chain=state[weapon.mountId];
        if(chain?.tick!==world.tick){delete state[weapon.mountId];break;}
        entry.meter=Math.min(1,(world.tick-(chain.start??world.tick))*SECONDS_PER_TICK/kilnWarmup);
        entry.active=entry.meter>=1;
        break;
      }
      case 'longReach':entry.active=true;break;
      case 'coldLens':{
        const live=state.target&&now-state.last<=traitTuning.coldLens.window;
        Object.assign(entry,{max:traitTuning.coldLens.maxStacks,pips:live?state.stacks??0:0,active:!!live&&(state.stacks??0)>0});
        break;
      }
      case 'secondGrid':Object.assign(entry,{max:traitTuning.secondGrid.every-1,pips:state.shots??0});break;
      case 'heatSink':{
        const t=traitTuning.heatSink,active=now<(state.activeUntil??-1);
        Object.assign(entry,{max:1,pips:active?1:0,active,meter:active?(state.activeUntil-now)/t.activeSeconds:
          now<(state.coolUntil??-1)?0:Math.min(1,Math.max(0,(now-(state.chainStart??now))/t.warmSeconds))});
        if(!active&&now-(state.lastShot??-9)>t.gap)entry.meter=0;
        break;
      }
      case 'fan':case 'quickFollowUp':case 'umbrella':{
        const ready=trait==='quickFollowUp'?!!state.primed:now>=(state.readyAt??0);
        Object.assign(entry,{max:1,pips:ready?1:0,active:ready});
        break;
      }
      case 'breaker':Object.assign(entry,{max:1,pips:now-(state.last??-9)>=traitTuning.breaker.everySeconds?1:0});entry.active=entry.pips>0;break;
      case 'stitch':Object.assign(entry,{max:1,pips:now>=(state.readyAt??0)?1:0});entry.active=entry.pips>0;break;
      default:
    }
    if(pilot.weaponTraitCue&&world.tick-pilot.weaponTraitCue.tick<=6)Object.assign(entry,{cue:pilot.weaponTraitCue.type,cueTick:pilot.weaponTraitCue.tick});
    status.push(entry);
  }
  pilot.traitStatus=status;
}

/** The control of the pilot's fitted weapon with this trait (for the coil's instant charge). */
export function traitControl(pilot,trait){
  const fit=resolvePilotLoadout(pilot),weapon=[...fit.weaponGroups.primary,...fit.weaponGroups.secondary].find(w=>w.signatureTrait===trait);
  return weapon&&{weapon,control:mountControl(pilot,fit,weapon)};
}

/** Snapshot rows. */
export const publicTraitEvents=world=>(world.traitEvents??[]).map(({id,tick,type,ownerId,x,y,z,level,targetId})=>({id,tick,type,ownerId,x:Math.round(x*10)/10,y:Math.round(y*10)/10,z:Math.round(z*10)/10,
  ...(level!==undefined&&{level}),...(targetId!==undefined&&{targetId})}));
export function publicMarks(world){
  if(!world.surveyMarks?.size)return [];
  const now=clock(world);
  return [...world.surveyMarks].filter(([,mark])=>now<mark.until).map(([id,mark])=>({id,remaining:Math.round((mark.until-now)*10)/10}));
}
