// Transient active control, with simulation-time cooldowns checkpointed on the
// account. The room supplies only region-only permissions, never effects.
import {activateTechnique,coldDriftPoint,cooldownRemaining,dogfightInputs,meditationTuning,restoreCooldowns,secondWindModifiers,shieldTransferRates,stepTechnique} from './pilot-training-active.mjs';
import {assistWeapon} from './aim-assist.mjs';
import {pilotOnOtherSide} from './npc-engagement.mjs';
import {isRaiderShip} from './pilot-record.mjs';
import {trafficContacts} from './flight-traffic.mjs';
import {stagingObstacles} from './gate-avoidance.mjs';
import {resolvePilotLoadoutSafe} from './flight-content.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {launchFrame} from './combat-math.mjs';
import {overdriveFloor,overdriveHasCharge} from './overdrive-budget.mjs';
import {canTransferToShield,markShieldTransfer,transferCanFlow,transferToShield} from './pilot-training-power.mjs';
import {interceptReserve} from './point-defense.mjs';

const records=new WeakMap(),providers=new WeakMap();
const ranks={secondWind:'active-1',dogfightAssist:'active-2',focusedMeditation:'active-3',coldDrift:'cold-1',shieldTransfer:'transfer-1'};
const axes=['turn','look','roll','thrust','strafe','lift','brake'];
function record(pilot){
  const account=pilot?.account;
  if(!account || typeof account!=='object')throw new TypeError('pilot account required');
  let r=records.get(account);
  if(!r){r={owner:pilot,world:null,time:0,state:restoreCooldowns(account.training?.cooldowns,0),held:new Set(),handoff:new Map(),helm:null};records.set(account,r);}
  if(r.owner!==pilot){r.owner=pilot;r.state={...r.state,active:null};r.helm=null;r.held.clear();r.handoff.clear();}
  return r;
}
function checkpoint(pilot,r){
  const training=pilot.account.training;if(!training)return;
  const next=cooldownRemaining(r.state,r.time),old=training.cooldowns??{};
  if(Object.keys(next).some(key=>(old[key]??0)!==next[key]))training.cooldowns=next;
}
export function setPilotTrainingContext(world,provider){
  if(typeof provider==='function')providers.set(world,provider);else providers.delete(world);
}
function roomOptions(world,pilot,options){
  if(options)return options;
  try{return providers.get(world)?.(pilot)??{};}catch{return {};}
}
function selected(world,pilot){
  const key=pilot.input?.pdTarget??'',colon=key.indexOf(':');
  if(colon<0)return {};
  const group=key.slice(0,colon),id=key.slice(colon+1);
  const rows=group==='traffic'?trafficContacts(world):group==='targets'?world.targets??[]:[];
  return {group,id,target:rows.find(row=>String(row.id)===id)};
}
function sight(pilot,target){
  if(!target)return {};
  const fit=resolvePilotLoadoutSafe(pilot),weapon=fit?.primary;
  if(!assistWeapon(weapon)||!weapon.offset)return {weaponSightSupported:false};
  const aimFrom=launchFrame(pilot,weapon.offset);
  const aim=weapon.primitive==='beam'?target:
    projectileLead(aimFrom,pilot,target,[target.vx??0,target.vy??0,target.vz??0],weapon);
  return {aim,aimFrom};
}
function blocked(pilot,target,obstacles){
  if(!target)return true;
  const dx=target.x-pilot.x,dy=target.y-pilot.y,dz=target.z-pilot.z,len2=dx*dx+dy*dy+dz*dz;
  if(!Number.isFinite(len2)||len2===0)return true;
  return obstacles.some(([x,y,z,r])=>{
    const t=Math.max(0,Math.min(1,((x-pilot.x)*dx+(y-pilot.y)*dy+(z-pilot.z)*dz)/len2));
    return Math.hypot(pilot.x+dx*t-x,pilot.y+dy*t-y,pilot.z+dz*t-z)<r;
  });
}
function context(world,pilot,options,needTarget=false){
  const o=roomOptions(world,pilot,options);
  const basic={pilot,input:pilot.input,overdrive:pilot.overdrive===true,duel:o.duel,assistEnabled:o.aimAssist===true,
    controlAvailable:o.lifecycleSafe===true&&!pilot.docked&&!pilot.jump&&!pilot.hyper&&!pilot.disabled&&pilot.hull>0&&
      !(pilot.trainingRecoverySeconds>0)&&!pilot.tradeHelm&&!pilot.gateHelm};
  if(!needTarget)return basic;
  const sel=selected(world,pilot),target=sel.target;
  let separation=125;
  const obstacles=target?stagingObstacles(world,pilot).filter(([x,y,z,r,ship])=>{
    if(!ship||Math.hypot(x-target.x,y-target.y,z-target.z)>2)return true;
    separation=Math.max(separation,r);
    return false;
  }):[];
  const hostile=!!target&&!target.missionHold&&!target.missionRetiring&&(target.missionEntity
    ? target.missionHostile===true
    : !target.bountyContract&&(isRaiderShip(target)||pilotOnOtherSide(world,target,pilot)));
  return {...basic,
    selectedId:sel.id,targetGroup:sel.group,target,sameSystem:!!target,hostile,
    protected:!target||target.invulnerable===true||!!target.killableBy,...sight(pilot,target),
    obstructed:blocked(pilot,target,obstacles),obstacles,separation};
}

export function requestPilotTechniqueForWorld(world,pilot,slot,options){
  const r=record(pilot);
  if(r.world&&r.world!==world){r.state={...r.state,active:null};r.helm=null;}
  r.world=world;
  const c=context(world,pilot,options,slot==='dogfightAssist');
  if(slot==='secondWind'&&c.controlAvailable)c.windChargeAvailable=overdriveHasCharge(pilot,overdriveFloor(world,pilot));
  if(slot==='shieldTransfer')c.transferAvailable=canTransferToShield(pilot,interceptReserve(world,pilot));
  const result=activateTechnique(r.state,slot,pilot.account.training?.ranks?.[ranks[slot]],c,r.time);
  r.state=result.state;
  if(result.accepted){
    r.helm=null;
    // Earlier steering taps (including aim assistance) must not replay as a
    // manual override after handoff. New taps and the fire controls still latch.
    r.handoff.clear();
    if(slot==='dogfightAssist')for(const key of axes){
      if(pilot.input?.[key])r.handoff.set(key,pilot.input[key]);
      if(pilot.latch)delete pilot.latch[key];
    }
  }
  checkpoint(pilot,r);
  return {accepted:result.accepted,reason:result.reason};
}
// Called once for each pilot per real-space tick, before any dock/jump early
// return and before overdrive/motion. Do not call from prediction.
export function stepPilotTechniqueForWorld(world,pilot,dt,options){
  const r=record(pilot);
  if(Number.isFinite(dt)&&dt>0&&dt<=1)r.time+=dt;
  const changedWorld=r.world&&r.world!==world;r.world=world;
  const c=context(world,pilot,options,r.state.active?.slot==='dogfightAssist');
  if(changedWorld)c.controlAvailable=false;
  if(r.handoff.size){
    c.input={...c.input};
    for(const [key,initial] of r.handoff){
      if(c.input[key]===initial)c.input[key]=key==='brake'?false:0;
      else r.handoff.delete(key);
    }
  }
  const result=stepTechnique(r.state,c,r.time);r.state=result.state;
  if(result.released)r.handoff.clear();
  if(result.released&&result.cue&&result.reason!=='manual'){
    for(const key of axes)if(pilot.input?.[key])r.held.add(key);
  }
  const helm=dogfightInputs(r.state,c);r.helm=helm;checkpoint(pilot,r);
  return {...result,helm};
}
// Observe each packet so a release and re-press between ticks still takes over.
export function observeTrainingInput(pilot,input){
  const handoff=records.get(pilot.account)?.handoff;
  if(handoff?.size)for(const [key,initial] of handoff)if(input[key]!==initial)handoff.delete(key);
}
// Discard held controls after handoff until the corresponding physical input
// returns neutral. The caller uses the returned input for the motion tick.
export function trainingManualInput(pilot,input){
  const r=record(pilot),result={...input};
  for(const key of r.held){if(!input[key])r.held.delete(key);else result[key]=key==='brake'?false:0;}
  return result;
}
export function pilotTechniqueCooldownsForWorld(world,pilot){const r=record(pilot);return cooldownRemaining(r.state,r.time);}
export function cancelPilotTechnique(pilot){
  const r=record(pilot);
  if(!r.state.active)return false;
  if(r.state.active.slot==='dogfightAssist')for(const key of axes)if(pilot.input?.[key])r.held.add(key);
  r.state={...r.state,active:null};r.helm=null;r.handoff.clear();checkpoint(pilot,r);return true;
}
export function pilotTechniqueView(world,pilot){
  const r=record(pilot),a=r.state.active;
  return {technique:a?{slot:a.slot,rank:a.rank,remaining:Math.max(0,a.until-r.time),...(a.slot==='secondWind'&&pilot.secondWindOverdrive&&{forcedOverdrive:true}),...(r.helm&&{helm:{...r.helm}})}:null,cooldowns:cooldownRemaining(r.state,r.time)};
}
export function pilotWindModifiers(pilot){
  const local=records.get(pilot?.account);
  if(local?.owner===pilot)return secondWindModifiers(local.state);
  const technique=pilot?.training?.technique;
  return secondWindModifiers(technique?.remaining>0?{active:technique}:null);
}
export function pilotColdPoint(pilot){const r=records.get(pilot?.account);return r?.owner===pilot?coldDriftPoint(r.state):null;}
// Once per real-space tick, after the technique step. A transfer that can move nothing more ends at once,
// so the guns it silences come back; its cooldown still counts from the press.
export function stepShieldTransfer(pilot,dt){
  const r=records.get(pilot?.account),rates=r?.owner===pilot?shieldTransferRates(r.state):null;
  let flows=!!rates;
  if(rates){
    const reserve=r.world?interceptReserve(r.world,pilot):0;
    transferToShield(pilot,rates,dt,reserve);
    if(!transferCanFlow(pilot,reserve)){cancelPilotTechnique(pilot);flows=false;}
  }
  markShieldTransfer(pilot,flows);
}
export function pilotMeditationTuning(pilot,base){return meditationTuning(records.get(pilot?.account)?.owner===pilot?records.get(pilot.account).state:null,base);}
