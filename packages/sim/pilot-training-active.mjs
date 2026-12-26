// Pure, transient active-technique logic. Times are simulation seconds; only
// cooldownRemaining() is saved. The room supplies authoritative context and
// must clear held helm inputs when `released` is returned.
import {aimError, AIM_ASSIST} from './aim-assist.mjs';
import {avoidanceGoal} from './gate-staging.mjs';
import {approachVelocity,automaticHelm,helmForward,helmVelocity} from './automatic-helm.mjs';
import {isFighterClass} from './npc-strafe.mjs';
import {COLD_DRIFT_SECONDS,DOGFIGHT_SECONDS,PILOT_TRAINING_RANK_FACTORS,PILOT_TRAINING_ACTIVE_BONUSES,PILOT_TRAINING_ACTIVE_RULES} from './pilot-training.mjs';

export const ACTIVE_SLOTS=Object.freeze(['secondWind','dogfightAssist','focusedMeditation','coldDrift','shieldTransfer']);
const WINDOWS={secondWind:Array(5).fill(PILOT_TRAINING_ACTIVE_RULES.secondWind.duration),dogfightAssist:DOGFIGHT_SECONDS,focusedMeditation:Array(5).fill(PILOT_TRAINING_ACTIVE_RULES.focusedMeditation.duration),
  coldDrift:COLD_DRIFT_SECONDS,shieldTransfer:Array(5).fill(PILOT_TRAINING_ACTIVE_RULES.shieldTransfer.duration)};
const COOLDOWNS=Object.fromEntries(ACTIVE_SLOTS.map(slot=>[slot,PILOT_TRAINING_ACTIVE_RULES[slot].cooldown]));
const finitePoint=p=>p&&['x','y','z'].every(k=>Number.isFinite(p[k]));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const validRank=rank=>Number.isInteger(rank)&&rank>=1&&rank<=5;
const rankGain=rank=>validRank(rank)?PILOT_TRAINING_RANK_FACTORS[rank]:0;
const manual=input=>['turn','look','roll','thrust','strafe','lift'].some(k=>Number.isFinite(input?.[k])&&input[k]!==0)||input?.brake===true;

export function restoreCooldowns(remaining={},now=0){
  if(!Number.isFinite(now))throw new TypeError('invalid simulation time');
  return {active:null,deadlines:Object.fromEntries(ACTIVE_SLOTS.map(slot=>[slot,now+clamp(Number.isFinite(remaining?.[slot])?remaining[slot]:0,0,COOLDOWNS[slot])]))};
}
export function cooldownRemaining(state,now){
  if(!Number.isFinite(now))throw new TypeError('invalid simulation time');
  return Object.fromEntries(ACTIVE_SLOTS.map(slot=>[slot,clamp((state?.deadlines?.[slot]??now)-now,0,COOLDOWNS[slot])]));
}

// Explicit flags are required: an unknown or stale target cannot earn control.
function targetEligible(c,limit){
  const t=c.target,p=c.pilot;
  return !!(finitePoint(p)&&finitePoint(t)&&Number.isFinite(p.yaw)&&Number.isFinite(p.pitch)&&Number.isFinite(t.yaw)&&Number.isFinite(t.pitch)
    && typeof t.id==='string' && t.id.length>0 && t.id===c.selectedId && ['traffic','targets'].includes(c.targetGroup)
    && c.sameSystem===true && c.hostile===true && c.protected===false && t.invulnerable!==true && t.destroyed!==true && t.disabled!==true
    && Number.isFinite(t.hull) && t.hull>0 && isFighterClass(t) && distance(p,t)<=limit);
}
function targetRejection(c){
  if(!c.target)return 'target';
  if(c.protected||c.target.invulnerable)return 'target-protected';
  if(!c.hostile)return 'target-friendly';
  if(!isFighterClass(c.target))return 'target-class';
  if(finitePoint(c.pilot)&&finitePoint(c.target)&&distance(c.pilot,c.target)>2000)return 'target-range';
  return 'target';
}
function commonUnavailable(c){
  if(c.duel!==false)return 'duel';
  if(c.controlAvailable!==true)return 'control';
  return null;
}
export const windBlocked=input=>input?.brake===true||input?.thrust<0;

// The same input shaping drives the room and prediction. Physical Shift plus
// forward thrust remains normal overdrive; only that mode earns a release hold.
export function secondWindInput(pilot,input,active){
  if(active&&windBlocked(input)){
    pilot.secondWindOverdrive=false;pilot.overdrive=false;pilot.overdriveHold=0;
    return input;
  }
  const manualBoost=input?.overdrive===true&&input.thrust>0&&!input.brake;
  if(active&&!manualBoost){
    pilot.secondWindOverdrive=true;
    return {...input,overdrive:true,thrust:1};
  }
  if(pilot.secondWindOverdrive){
    pilot.secondWindOverdrive=false;
    if(!manualBoost){pilot.overdrive=false;pilot.overdriveHold=0;}
  }
  return input;
}

export function activateTechnique(state,slot,rank,c,now){
  if(!Number.isFinite(now))throw new TypeError('invalid simulation time');
  const reason=!ACTIVE_SLOTS.includes(slot)?'unknown':!validRank(rank)?'untrained':state?.active?'overlap':
    (state?.deadlines?.[slot]??0)>now?'cooldown':commonUnavailable(c) ??
    (slot==='secondWind'&&windBlocked(c.input)?'wind-controls':null) ??
    (slot==='secondWind'&&c.windChargeAvailable!==true?'overdrive':null) ??
    (slot==='focusedMeditation'&&c.assistEnabled!==true?'assist-disabled':null) ??
    (slot==='shieldTransfer'&&c.transferAvailable!==true?'transfer':null) ??
    (slot==='dogfightAssist'&&!targetEligible(c,2000)?targetRejection(c):null) ??
    (slot==='dogfightAssist'&&c.weaponSightSupported===false?'sight':null) ??
    (slot==='dogfightAssist'&&c.obstructed!==false?'obstruction':null);
  if(reason)return {state,accepted:false,reason};
  const active={slot,rank,until:now+WINDOWS[slot][rank-1],...(slot==='dogfightAssist'?{targetId:c.selectedId,phase:'trail'}:{}),
    ...(slot==='coldDrift'&&finitePoint(c.pilot)?{cold:{x:c.pilot.x,y:c.pilot.y,z:c.pilot.z}}:{})};
  return {state:{active,deadlines:{...state?.deadlines,[slot]:now+COOLDOWNS[slot]}},accepted:true,reason:null};
}

// The caller runs this before motion. `obstructed` is the room's safety
// judgment, independent of the detours passed as obstacle spheres.
export function stepTechnique(state,c,now){
  if(!Number.isFinite(now))throw new TypeError('invalid simulation time');
  const a=state?.active;
  if(!a)return {state,released:false,reason:null};
  let reason=commonUnavailable(c);
  if(!reason&&a.slot==='secondWind'&&windBlocked(c.input))reason='wind-controls';
  if(!reason&&now+1e-9>=a.until)reason='timeout';
  if(!reason&&a.slot==='focusedMeditation'&&c.assistEnabled!==true)reason='assist-disabled';
  if(!reason&&a.slot==='dogfightAssist'){
    if(manual(c.input))reason='manual';
    else if(c.selectedId!==a.targetId||!targetEligible(c,2500))reason='target';
    else if(c.obstructed!==false)reason='obstruction';
  }
  if(reason)return {state:{...state,active:null},released:true,reason,cue:a.slot==='dogfightAssist'?'Your controls':null};
  if(a.slot==='dogfightAssist'&&a.phase==='aim'&&!finitePoint(c.aim))
    return {state:{...state,active:{...a,phase:'trail'}},released:false,reason:null};
  if(a.slot==='dogfightAssist'&&a.phase==='trail'&&finitePoint(c.aim)&&readyToAim(c))
    return {state:{...state,active:{...a,phase:'aim'}},released:false,reason:null};
  return {state,released:false,reason:null};
}

function trailPoint(t){
  const nose=helmForward(t),d=350;
  return {x:t.x-nose.x*d,y:t.y-nose.y*d,z:t.z-nose.z*d};
}
function readyToAim(c){
  return distance(c.pilot,trailPoint(c.target))<=180 ||
    (distance(c.pilot,c.target)<800 && aimError(c.pilot,c.aimFrom??c.pilot,c.aim).angle<.05);
}

// Keep tracking the stern with translation while pointing the weapon along
// its sight line. Drift decouples facing from travel only while the helm holds.
export function dogfightInputs(state,c){
  const a=state?.active;
  if(a?.slot!=='dogfightAssist'||c.selectedId!==a.targetId||!targetEligible(c,2500)||c.obstructed!==false)return null;
  const {pilot,target}=c;
  const separation=c.separation??125;
  // This sphere protects the pursuit path. The selected fighter must remain
  // outside the line-of-sight obstruction test so the pilot can aim at it.
  const blockedPath=[...(c.obstacles??[]),[target.x,target.y,target.z,separation,1]];
  const safe=avoidanceGoal(pilot,trailPoint(target),blockedPath);
  const acceleration=Math.max(10,pilot.ratedAcceleration || 60);
  const cruise=pilot.speedLimit || 200;
  const targetVelocity=helmVelocity(target);
  const velocity=approachVelocity(pilot,safe,{
    velocity:safe.avoiding?undefined:targetVelocity,
    cruise:safe.avoiding?Math.min(cruise,Math.max(45,(safe.gap+160)*.35)):cruise,
    deceleration:acceleration*.55,
    response:1.15,
  });
  const aiming=a.phase==='aim'&&finitePoint(c.aim),from=c.aimFrom??pilot;
  const shipVelocity=helmVelocity(pilot);
  // Compensate for how far the sight moves while the ship turns toward it.
  const follow=.12;
  const facing=aiming?{
    x:c.aim.x-from.x+(targetVelocity.x-shipVelocity.x)*follow,
    y:c.aim.y-from.y+(targetVelocity.y-shipVelocity.y)*follow,
    z:c.aim.z-from.z+(targetVelocity.z-shipVelocity.z)*follow,
  }:velocity;
  return {...automaticHelm(pilot,{velocity,facing,gain:aiming?7:3}),overdrive:false};
}
// The drive is out: the ship coasts and can only turn. Weapons stay with the pilot.
export const coldDriftInput=input=>({...input,thrust:0,strafe:0,lift:0,brake:false,overdrive:false,drift:true});
// Where guided missiles go while the drive is cold.
export const coldDriftPoint=state=>state?.active?.slot==='coldDrift'?state.active.cold??null:null;
// Fraction of maximum charge moved in one second, and the shield each unit of charge becomes.
export function shieldTransferRates(state){
  const active=state?.active;
  if(active?.slot!=='shieldTransfer')return null;
  const {duration}=PILOT_TRAINING_ACTIVE_RULES.shieldTransfer,bonus=PILOT_TRAINING_ACTIVE_BONUSES;
  return {charge:bonus.shieldTransferCharge/duration,conversion:bonus.shieldTransferConversion[active.rank-1]??0};
}
export function secondWindModifiers(state){
  const gain=state?.active?.slot==='secondWind'?rankGain(state.active.rank):0;
  return {speedMultiplier:1+PILOT_TRAINING_ACTIVE_BONUSES.secondWindSpeed*gain,drainMultiplier:1-PILOT_TRAINING_ACTIVE_BONUSES.secondWindDrain*gain};
}
// Preserve marker, pull caps, beam/projectile ratio and all other tuning.
export function meditationTuning(state,base=AIM_ASSIST){
  const gain=state?.active?.slot==='focusedMeditation'?rankGain(state.active.rank):0,mult=1+PILOT_TRAINING_ACTIVE_BONUSES.meditation*gain;
  return {...base,leadPullPerRad:base.leadPullPerRad*mult,beamPullPerRad:base.beamPullPerRad*mult};
}
