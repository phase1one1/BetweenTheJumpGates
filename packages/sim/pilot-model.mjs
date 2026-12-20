// A realistic player model for the balance kit (owner 2026-11-28). Opt-in: callers pass `pilot:{skill,seed}` to playFlown (or build one with
// pilotModel); nothing that does not ask for it changes. It flies through the real controls only (turn, look, thrust, brake, strafe, lift, fire,
// kinetic, cycleSecondary, power), never writes position, heading, velocity or health, and every hit is made by the real combat model.
//
// What it reproduces of a player:
//  - aim: the human model of aim-assist-eval.mjs (perception lag, a wandering hand, the lead pip from packages/sim/projectile-lead.mjs and the
//    sticky-reticle pull of packages/sim/aim-assist.mjs), with a skill-dependent error, lag and tracking rate;
//  - secondaries: picks the fitted type (cycleSecondary), holds the trigger for the real lock (lockSeconds, acquisition cone, arming range),
//    winds and releases charged weapons, respects ammo and the capacitor; missiles open a fight and finish a wounded target, one in flight at a time;
//  - movement: keeps a weapon-appropriate range, jinks (strafe and lift) after it is hit, brakes before it rams, breaks off to let shields
//    recover when they run low;
//  - reactor: moves power to defences when shields are low and the enemy is on it, to weapons when the capacitor runs dry.
// In a mission fight (fight(), 2026-12-12) it also has limited attention, picks targets by threat with stickiness, breaks off and runs
// when it is losing, uses overdrive and drift, evades a bandit lining up, overshoots passes, fires in bursts, is slow to see a friend cross
// its line of fire, and aims worse under stress. `step` alone (flyPath, the balance benches) is unchanged.
// Parameters per skill are SKILLS below; a calibration object ({average:{...}}) from tools/balance/pilot-calibration.json overrides them.
import {createHumanPilot,rng} from './aim-assist-eval.mjs';
import {shroudMasked} from './mission-shroud.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {launchFrame} from './flight-combat.mjs';
import {activeSecondaryId,activeSecondaryWeapons,secondaryTypes,secondaryManual,secondaryType} from './secondary-select.mjs';
import {mountControl} from './mount-controls.mjs';
import {steerToward,createBot} from './combat-bot.mjs';
import {OVERDRIVE_START} from './overdrive-budget.mjs';
import {createAttention} from './pilot-attention.mjs';
import {DISABLE_HULL_FRACTION} from './boarding.mjs';
import {createTargeting,createExchange,shouldRun,runOver} from './pilot-tactics.mjs';

const DEG=Math.PI/180;
// CLOSE_*: the capacitor band of an overdrive used to close on a target; CAP_*: the trigger latch of createHumanPilot (empty, resume).
const CLOSE_ENGAGE=70,CLOSE_RELEASE=45,UNSETTLE=.4,SPRAY_CHARGE=25,CAP_EMPTY=12,CAP_RESUME=40,WARD_DIE=.15,SOFT_MARGIN=.1,SOFT_DUTY=.1,EVADE_REST=3,RELEASE_PATIENCE=2,RELEASE_WIDEN=4,BLOCK_AVOID=5;
const noseOff=(pilot,point)=>{const dx=point.x-pilot.x,dy=point.y-pilot.y,dz=point.z-pilot.z,r=Math.hypot(dx,dy,dz)||1;return Math.acos(clamp((Math.sin(pilot.yaw)*Math.cos(pilot.pitch)*dx+Math.sin(pilot.pitch)*dy+Math.cos(pilot.yaw)*Math.cos(pilot.pitch)*dz)/r,-1,1));};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const healthOf=ship=>(ship.hull??0)+(ship.armor??0)+(ship.shield??0),fullOf=ship=>(ship.maxHull??0)+(ship.maxArmor??0)+(ship.maxShield??0);

// The fight() traits (2026-12-12), per tier:
//  attention (pilot-attention.mjs): viewDeg, noticeForward/noticeBehind/noticeHit/noticeMissile (s), glanceSeconds, orientSeconds;
//  targets (pilot-tactics.mjs): wMe, wWard, wWounded, wDistance (per km), wObjective (a ship the node's objective names), stickiness, minDwell (s),
//    fixateSeconds (chase past the ward leash), blockSwitch (s a friend may hold the trigger off a target before the pilot picks another);
//  fight-or-run: breakHull (hull+armour fraction), breakShield (with a losing exchange), returnShield, runMaxSeconds, runCooldown,
//    escapeRun (an outmatched pilot on a run for the gate flies for it);
//  overdrive (false or the gap in metres it closes with it), drift (reversal on a target that passed behind);
//  evasion: aimedSeconds (a hostile's nose on the pilot), evadeReact, evadeSeconds; closing: brakeError (late brake point per pass);
//  fire: settleSeconds (burst once the aim settles), holdDeg/holdSeconds (trigger held while tracking: inside holdDeg and that long after
//    leaving fireDeg), friendlyReact (let go when a friend crosses the line);
//  stress: stressAim, stressReact (aim error and reaction times grow by these factors under fire and with the hull gone).
const TRAITS={
  novice:{viewDeg:40,noticeForward:.9,noticeBehind:5,noticeHit:1.2,noticeMissile:1.6,glanceSeconds:3,orientSeconds:2.5,
    wMe:1,wWard:.3,wWounded:.5,wDistance:1.5,wObjective:.5,blockSwitch:6,stickiness:3,minDwell:6,fixateSeconds:20,maxRuns:1,
    breakHull:.12,breakShield:0,returnShield:.5,runMaxSeconds:10,runCooldown:20,escapeRun:false,overdrive:false,drift:false,
    aimedSeconds:99,evadeReact:.9,evadeSeconds:1.5,brakeError:.5,settleSeconds:0,holdDeg:38,holdSeconds:1.6,friendlyReact:.8,stressAim:.8,stressReact:.6},
  average:{viewDeg:50,noticeForward:.5,noticeBehind:3,noticeHit:.7,noticeMissile:.8,glanceSeconds:2,orientSeconds:1.5,
    wMe:1.5,wWard:1.5,wWounded:1,wDistance:1,wObjective:1,blockSwitch:4,stickiness:2,minDwell:4,fixateSeconds:8,maxRuns:2,
    breakHull:.3,breakShield:.05,returnShield:.6,runMaxSeconds:14,runCooldown:10,escapeRun:true,overdrive:3500,drift:false,
    aimedSeconds:1.5,evadeReact:.5,evadeSeconds:1.8,brakeError:.25,settleSeconds:.05,holdDeg:30,holdSeconds:1.2,friendlyReact:.45,stressAim:.5,stressReact:.4},
  skilled:{viewDeg:60,noticeForward:.3,noticeBehind:1.8,noticeHit:.4,noticeMissile:.4,glanceSeconds:1,orientSeconds:.8,
    wMe:1.5,wWard:3,wWounded:1.5,wDistance:.7,wObjective:1.5,blockSwitch:2.5,stickiness:1.5,minDwell:4,fixateSeconds:3,maxRuns:3,
    breakHull:.35,breakShield:.1,returnShield:.7,runMaxSeconds:16,runCooldown:8,escapeRun:true,overdrive:3000,drift:true,
    aimedSeconds:.8,evadeReact:.25,evadeSeconds:2,brakeError:.08,settleSeconds:.12,holdDeg:22,holdSeconds:.8,friendlyReact:.2,stressAim:.25,stressReact:.2}
};
// Aim and trigger values (errorDeg, fireDeg; holdDeg and holdSeconds in TRAITS above) calibrated 2026-12-12 with tools/balance/calibrate.mjs
// (joint fit on the fight() path, skilled traits) against one experienced player's log: 1,510 fights. Fitted vector errorDeg 3.67, fireDeg 1.56,
// holdDeg 30, holdSeconds 1.2 reproduces his beam 40.3% (model 40.8%) and pulse 34.1% (35.7%) against fighters; skilled is that player. That fit
// was flown in front of Epsilon III and counted planet hits; superseded by the 2026-12-12 errorDeg values below (skilled anchored on pulse; off the
// planet, skilled hits pulse 35%, beam 45%, heavy beam 33% (held-beam habit in fight()), kinetic 62% against the logged 34/40/42/70%). errorDeg is an effective hand
// wander, not a literal pointing error. average and novice errorDeg are set by their beam hit rate on the same scenarios (average 22-32%,
// novice 10-20%); fireDeg stays at the measured value (it moves only pulse, and a wider cone raises it). holdDeg
// and holdSeconds saturate above about 20 deg / 0.8 s (the capacitor, not the trigger, then limits fire), so the tiers sit in that flat band.
export const SKILLS=Object.freeze({
  novice:{errorDeg:2.6,delayMs:320,fireDeg:1.56,tracking:.65,reactSeconds:.7,jinkPeriod:1.9,jinkAmp:.5,retreatShield:.1,retreatSeconds:3,missileFinish:.3,missileOpener:false,powerManage:false,switchSeconds:2,...TRAITS.novice},
  average:{errorDeg:1.8,delayMs:200,fireDeg:1.56,tracking:.85,reactSeconds:.4,jinkPeriod:1.5,jinkAmp:.8,retreatShield:.2,retreatSeconds:4,missileFinish:.4,missileOpener:true,powerManage:true,switchSeconds:1.5,...TRAITS.average},
  skilled:{errorDeg:1.2,delayMs:110,fireDeg:1.56,tracking:1,reactSeconds:.2,jinkPeriod:1.1,jinkAmp:1,retreatShield:.25,retreatSeconds:5,missileFinish:.45,missileOpener:true,powerManage:true,switchSeconds:1,...TRAITS.skilled}
});
export const skillNames=Object.freeze(Object.keys(SKILLS));

/** Parameters of one skill, with a calibration ({average:{errorDeg,...}}) laid over the defaults. */
export function skillParameters(skill='average',calibration=null){
  if(!SKILLS[skill])throw new Error('unknown pilot skill '+skill+' (novice, average, skilled)');
  return {...SKILLS[skill],...(calibration?.[skill]??calibration?.parameters?.[skill]??{})};
}

/**
 * pilotModel({skill, seed, calibration, random}) -> {skill, params, stats, step(pilot,target,t,dt,{soft})}. `step` returns the control input of one
 * tick against one target (the caller picks fights and handles the line of fire, as for createHumanPilot). When `random` is not given a seeded
 * generator is made from `seed`; pass the same one the run seeds Math.random with for a reproducible run.
 */
export function pilotModel({skill='average',seed=1,calibration=null,random,preferredRange,overrides=null}={}){
  // `overrides` lays single traits over the tier (a bench switching one off: {breakHull:0,breakShield:0}, {overdrive:false}, {attention:false}).
  const params={...skillParameters(skill,calibration),...(overrides??{})},rand=random??rng(seed*104729+7);
  let human=null,humanMount=null;
  const stats={cycles:0,missileOrders:0,secondaryTicks:0,retreats:0,powerChanges:0,jinkTicks:0,openers:0,finishers:0,
    runs:0,flees:0,overdriveTicks:0,driftTicks:0,evades:0,friendlyHoldTicks:0,switches:0,chargeReleases:0,firstShotAt:null,firstFireAt:null};
  const memory={target:null,switchedAt:-99,healthSeen:null,hitAt:-99,firstHitAt:null,missileHold:-99,ammoSeen:null,cycledAt:-99,powerAt:-99,retreatUntil:-99,retreatReady:0,openerFor:new Set(),charging:0,fullSince:null};
  const aimer={label:skill,errorDeg:params.errorDeg,delayMs:params.delayMs,fireDeg:params.fireDeg};
  const humanFor=(pilot,fit)=>{
    if(!human||humanMount!==fit.primary){humanMount=fit.primary;human=createHumanPilot({aimer,assist:true,random:rand,mount:fit.primary,trigger:'fire'});}
    return human;
  };
  const ammoLeft=(pilot,fit,list)=>list.reduce((sum,weapon)=>sum+(weapon.ammo?mountControl(pilot,fit,weapon).ammo:0),0);
  function movement(pilot,cmd,{target,range,t,dt,preferred}){
    const out={strafe:0,lift:0};
    // Jink: after the first hit the player takes a beat to react, then weaves while the fire keeps coming.
    const hurt=memory.firstHitAt!==null&&t-memory.hitAt<2.5&&t-memory.firstHitAt>=params.reactSeconds;
    if(hurt&&range>90){
      const phase=2*Math.PI*t/params.jinkPeriod;
      out.strafe=Math.sign(Math.sin(phase))*params.jinkAmp;out.lift=Math.sign(Math.cos(phase*.7))*params.jinkAmp*.6;stats.jinkTicks++;
    }
    let thrust=cmd.thrust,brake=cmd.brake;
    if(range>=60){// the bot's own break-away below that range is left alone
      if(range>preferred*1.7){thrust=cmd.thrust>0?1:.6;brake=false;}
      else if(range>preferred*1.05){thrust=.45;brake=false;}
      else if(range>preferred*.6){thrust=.15;brake=pilot.speed>130;}
      else{thrust=0;brake=true;}
    }
    return {...out,thrust,brake};
  }
  function power(pilot,fit,near,t,shieldFrac,underFire){
    if(!params.powerManage||t-memory.powerAt<3)return undefined;
    const current=pilot.power??'balanced',capacitor=pilot.capacitor??100;
    let want=current;
    if(underFire&&shieldFrac<.35)want='defenses';
    else if(capacitor<25&&near)want='weapons';
    else if(!near||(shieldFrac>.7&&capacitor>60))want='balanced';
    if(want===current)return undefined;
    memory.powerAt=t;stats.powerChanges++;return want;
  }
  function missileOpportunity(weapon,target,range,t){
    if(!weapon||!(range>weapon.armingRange*1.1&&range<weapon.range*.9&&t>=memory.missileHold))return false;
    const fraction=healthOf(target)/Math.max(1,fullOf(target)||healthOf(target));
    return (params.missileOpener&&fraction>.85&&!memory.openerFor.has(target.id))||fraction<=params.missileFinish;
  }
  // A distant convoy attacker is worth turning to only if we could fire without closing.
  function inReach(pilot,target,soft,t){
    const fit=resolvePilotLoadout(pilot),range=dist(pilot,target);
    if(range<(fit.primary?.range??0)*.9)return true;
    if(soft(target))return false;
    return secondaryManual(fit).some(weapon=>{
      if(weapon.ammo&&mountControl(pilot,fit,weapon).ammo<1)return false;
      return weapon.primitive==='guided_projectile'?missileOpportunity(weapon,target,range,t):range<weapon.range*(weapon.chargeSeconds ? .85 : .9);
    });
  }
  // The secondary: which type to hold, whether to hold the trigger this tick, and whether to cycle.
  function secondary(pilot,fit,target,muzzle,range,off,fireCone,t,soft){
    const manual=secondaryManual(fit);
    if(!manual.length||soft)return {kinetic:false};
    const types=secondaryTypes(fit),activeId=activeSecondaryId(pilot,fit),active=activeSecondaryWeapons(pilot,fit);
    const missileType=types.find(type=>manual.some(w=>secondaryType(w)===type&&w.primitive==='guided_projectile'));
    const otherType=types.find(type=>type!==missileType);
    const missiles=manual.filter(w=>secondaryType(w)===missileType),ammo=missileType?ammoLeft(pilot,fit,missiles):0;
    // A fired missile shows as a magazine that dropped since the last tick: hold the next order until it has flown.
    if(missileType){
      if(memory.ammoSeen!==null&&ammo<memory.ammoSeen){memory.missileHold=t+2.2;memory.openerFor.add(target.id);}
      memory.ammoSeen=ammo;
    }
    // A missile order: the opener on a fresh target, or the finisher on a wounded one; one in flight at a time.
    const wantMissile=!!missileType&&ammo>0&&missileOpportunity(missiles[0],target,range,t);
    if(wantMissile)stats.missileOrders++;
    const want=wantMissile?missileType:otherType??missileType;
    let cycle=false;
    if(want&&want!==activeId&&types.length>1&&t-memory.cycledAt>=params.switchSeconds){cycle=true;memory.cycledAt=t;stats.cycles++;}
    const weapon=active[0];
    if(!weapon||activeId!==want)return {kinetic:false,cycleSecondary:cycle};
    const control=mountControl(pilot,fit,weapon);
    if(weapon.ammo&&ammoLeft(pilot,fit,active)<1)return {kinetic:false,cycleSecondary:cycle};
    stats.secondaryTicks++;
    if(weapon.primitive==='guided_projectile'){
      if(!wantMissile)return {kinetic:false,cycleSecondary:cycle};
      const dir=launchFrame(pilot,weapon.offset??[0,0,0]).direction,delta=[target.x-muzzle.x,target.y-muzzle.y,target.z-muzzle.z];
      const cosine=(dir.x*delta[0]+dir.y*delta[1]+dir.z*delta[2])/(range||1);
      // Hold while the target is in the seeker cone; a lock that drifts out restarts, as in the sim.
      return {kinetic:cosine>=weapon.acquisitionCos+.005,cycleSecondary:cycle,missile:weapon};
    }
    if(weapon.chargeSeconds){
      // A player winds the coil while the target is ahead and in reach, holds the full charge, and lets go as the aim crosses the target
      // (2026-12-12). Letting go of an unfinished coil cancels it (player-fire.mjs updateSecondaryMount), so a pilot who only wound while
      // already on aim (the old rule) almost never finished a charge: the kinetic secondary went unfired.
      // The release cone (2026-12-12): the coil is already paid for, so the capacitor's tight-aim discipline (fireCone halves under 40) does
      // not apply to it, and a pilot who has held a full coil grows impatient (the hold drains the capacitor): the cone widens
      // over RELEASE_PATIENCE seconds to RELEASE_WIDEN times. Without both, average and novice pilots, whose nose lags a turning fighter by several degrees, held a
      // full coil until the capacitor ran dry and never fired it.
      const full=(control.chargeProgress??0)>=1,inReach=range<weapon.range*.85;
      if(!full)memory.fullSince=null;else memory.fullSince??=t;
      const patience=full?clamp((t-memory.fullSince)/RELEASE_PATIENCE,0,1):0,releaseCone=params.fireDeg*DEG*1.2*(1+(RELEASE_WIDEN-1)*patience);
      if(full&&off<releaseCone&&inReach){stats.chargeReleases++;memory.fullSince=null;return {kinetic:false,cycleSecondary:cycle,released:true};}
      if(full)return {kinetic:true,cycleSecondary:cycle};
      const ahead=off<Math.max(fireCone*1.2,(params.holdDeg??0)*DEG);
      if(!ahead||!inReach){memory.charging=0;return {kinetic:false,cycleSecondary:cycle};}
      return {kinetic:true,cycleSecondary:cycle};
    }
    return {kinetic:off<fireCone&&range<weapon.range*.9,cycleSecondary:cycle};
  }
  function noteHits(pilot,t){
    const total=healthOf(pilot);
    if(memory.healthSeen!==null&&total<memory.healthSeen-1e-6){memory.hitAt=t;if(memory.firstHitAt===null||t-memory.hitAt>6)memory.firstHitAt=t;}
    if(t-memory.hitAt>6)memory.firstHitAt=null;
    memory.healthSeen=total;
  }
  const api={
    skill,params,stats,
    step(pilot,target,t,dt=1/30,{soft=()=>false,preferredScale=1,retreat=true}={}){
      const fit=resolvePilotLoadout(pilot),driver=humanFor(pilot,fit),mountPrimary=fit.primary;
      noteHits(pilot,t);
      const base=driver.step(pilot,target,t,dt);
      const muzzle=launchFrame(pilot,mountPrimary?.offset??[0,0,0]);
      const dx=target.x-muzzle.x,dy=target.y-muzzle.y,dz=target.z-muzzle.z,range=Math.hypot(dx,dy,dz)||1;
      const nose={x:Math.sin(pilot.yaw)*Math.cos(pilot.pitch),y:Math.sin(pilot.pitch),z:Math.cos(pilot.yaw)*Math.cos(pilot.pitch)};
      const off=Math.acos(clamp((nose.x*dx+nose.y*dy+nose.z*dz)/range,-1,1)),charge=pilot.capacitor??100;
      const fireCone=params.fireDeg*DEG*(charge<40?.5:1);
      const shieldFrac=(pilot.maxShield??0)>0?(pilot.shield??0)/pilot.maxShield:1;
      // A bench can pin the range band (preferredRange); otherwise a weapon-appropriate one: just past full-damage range, 260 to 900 m.
      const preferred=(preferredRange??clamp(mountPrimary?.fullRange?mountPrimary.fullRange*1.1:(mountPrimary?.range??1500)*.4,260,900))*preferredScale;
      const underFire=t-memory.hitAt<2.5;
      // Break off to let the shields recover (once in a while, and only while there is still a hull worth saving).
      const hullLeft=((pilot.hull??0)+(pilot.armor??0))/Math.max(1,(pilot.maxHull??0)+(pilot.maxArmor??0));
      // fight() passes retreat:false: it has its own fight-or-run on glanced values.
      if(retreat&&t>=memory.retreatUntil&&t>=memory.retreatReady&&(pilot.maxShield??0)>0&&shieldFrac<params.retreatShield&&hullLeft>.4&&underFire){
        memory.retreatUntil=t+params.retreatSeconds;memory.retreatReady=t+params.retreatSeconds+14;stats.retreats++;
      }
      let cmd;
      if(t<memory.retreatUntil){
        const away={x:pilot.x-(target.x-pilot.x)*4,y:pilot.y-(target.y-pilot.y)*4+60,z:pilot.z-(target.z-pilot.z)*4},aim=steerToward(pilot,away);
        const phase=2*Math.PI*t/params.jinkPeriod;
        cmd={turn:aim.turn*params.tracking,look:aim.look*params.tracking,thrust:1,brake:false,fire:false,kinetic:false,strafe:Math.sign(Math.sin(phase))*params.jinkAmp,lift:0};
        stats.jinkTicks++;
      }else{
        const move=movement(pilot,base,{target,range,t,dt,preferred});
        cmd={turn:base.turn*params.tracking,look:base.look*params.tracking,thrust:move.thrust,brake:move.brake,strafe:move.strafe,lift:move.lift,fire:base.fire,kinetic:false};
        const second=secondary(pilot,fit,target,muzzle,range,off,fireCone,t,soft(target));
        cmd.kinetic=!!second.kinetic;
        if(second.cycleSecondary)cmd.cycleSecondary=true;
      }
      const wanted=power(pilot,fit,true,t,shieldFrac,underFire);
      if(wanted)cmd.power=wanted;
      return cmd;
    },
    begin,fight
  };
  // ---- fight(): the whole decision of one tick in a mission fight (mission-combat-flight.mjs fly() with `pilot:`) ----
  const attention=createAttention(params),targeting=createTargeting(params),exchange=createExchange(),travel=createBot({tracking:false});
  const tactic={};
  const gauss=()=>Math.sqrt(-2*Math.log(rand()||1e-9))*Math.cos(2*Math.PI*rand());
  /** Starts a fight node: the pilot arrives knowing nothing and orients itself first. */
  function begin(t=0){
    attention.begin(t);targeting.drop();exchange.reset();
    // Every clock restarts with the node (fly() counts t from 0 again): nothing of the last fight carries a time into this one.
    Object.assign(memory,{target:null,switchedAt:-99,healthSeen:null,hitAt:-99,firstHitAt:null,missileHold:-99,cycledAt:-99,powerAt:-99,retreatUntil:-99,retreatReady:0,charging:0,fullSince:null});
    memory.openerFor.clear();
    Object.assign(tactic,{mode:'fight',runSince:-99,runReady:0,runs:0,runFrom:null,lastTarget:null,blockedSince:null,onSince:null,offSince:null,firedAt:null,resting:false,
      overdriving:false,heldFor:0,evadeAt:null,evadeUntil:-99,driftUntil:-99,brakeScale:1,passArmed:true,beamHitAt:null,softSince:null});
  }
  begin(0);
  const canOverdrive=pilot=>pilot.overdrive===true||(pilot.capacitor??0)>=OVERDRIVE_START+10;
  function setPower(cmd,pilot,want,t){
    if(!params.powerManage||t-memory.powerAt<2||(pilot.power??'balanced')===want)return;
    memory.powerAt=t;stats.powerChanges++;cmd.power=want;
  }
  function fight({pilot,world,hostiles,wards=[],orders,goal=null,escape=false,t,dt=1/30,aimOf=ship=>({target:ship,blocked:false}),soft=()=>false,objective=()=>false}){
    noteHits(pilot,t);
    const {known,missile}=attention.observe({pilot,world,hostiles,wards,t,orders}),glance=attention.glance;
    const underFire=t-memory.hitAt<2.5;
    // Stress (8): under fire and with the hull going, the hand shakes and reactions slow.
    const stress=clamp((underFire?.5:0)+(1-(glance.total??1))*.8,0,1),react=1+params.stressReact*stress;
    if(tactic.lastTarget&&!hostiles.some(ship=>ship.id===tactic.lastTarget)){attention.orient(t);targeting.drop();tactic.lastTarget=null;}
    const threat=known.filter(ship=>dist(ship,pilot)<2500);
    // Fight or run (3).
    if(tactic.mode==='fight'&&t>=tactic.runReady&&threat.length){
      const losing=exchange.losing();
      const outmatched=escape&&params.escapeRun&&(threat.length>=2||losing||glance.hull<.5);
      // With a ward to guard a pilot stays unless it is about to die; runs per fight are capped (maxRuns).
      const locking=orders?.locking(pilot,known.find(ship=>ship.id===tactic.lastTarget));
      const mayRun=tactic.runs<params.maxRuns&&(!wards.length&&!locking||glance.hull<WARD_DIE);
      if(outmatched||mayRun&&shouldRun(params,{glance,underFire,losing})){
        tactic.mode=outmatched?'flee':'run';tactic.runSince=t;stats[outmatched?'flees':'runs']++;if(!outmatched)tactic.runs++;
      }
    }
    if(tactic.mode==='run'&&runOver(params,{glance,since:tactic.runSince,t})){tactic.mode='fight';tactic.runReady=t+params.runCooldown;exchange.reset();attention.orient(t);}
    if(tactic.mode!=='fight'){
      if(threat.length)tactic.runFrom=threat.reduce((sum,ship)=>({x:sum.x+ship.x/threat.length,y:sum.y+ship.y/threat.length,z:sum.z+ship.z/threat.length}),{x:0,y:0,z:0});
      const from=tactic.runFrom??{x:pilot.x,y:pilot.y,z:pilot.z+1};
      const away=tactic.mode==='flee'&&goal?goal:{x:pilot.x+(pilot.x-from.x)*4,y:pilot.y+(pilot.y-from.y)*4+60,z:pilot.z+(pilot.z-from.z)*4};
      const aim=steerToward(pilot,away),phase=2*Math.PI*t/params.jinkPeriod;
      const cmd={turn:aim.turn*params.tracking,look:aim.look*params.tracking,thrust:1,brake:false,fire:false,kinetic:false,strafe:threat.length?Math.sign(Math.sin(phase))*params.jinkAmp:0,lift:0};
      if(params.overdrive&&aim.angle<.6&&canOverdrive(pilot)){cmd.overdrive=true;stats.overdriveTicks++;}
      setPower(cmd,pilot,threat.some(ship=>dist(ship,pilot)<1500)?'engines':'defenses',t);
      return {cmd,target:null,holding:false,mode:tactic.mode};
    }
    const target=attention.orienting(t)?null:targeting.pick({pilot,known,wards,orders,world,records:attention.record,t,path:escape&&goal?goal:null,objective,
      inReach:ship=>inReach(pilot,ship,soft,t)});
    if(!target){
      // Orienting, nothing known yet, or nothing worth leaving the ward for: fly on to the objective (the ward, the gate).
      let cmd=goal?travel.step(pilot,{goal,hold:goal.hold??450,dt}):{turn:0,look:0,thrust:.4,brake:false,fire:false};
      const toGoal=goal&&steerToward(pilot,goal);
      if(toGoal&&params.overdrive&&toGoal.distance>params.overdrive&&toGoal.angle<.35&&canOverdrive(pilot)){cmd={...cmd,thrust:1,brake:false,overdrive:true};stats.overdriveTicks++;}
      return {cmd,target:null,holding:false,mode:'travel'};
    }
    if(target.id!==tactic.lastTarget){stats.switches++;tactic.heldFor=0;tactic.onSince=null;tactic.passArmed=true;tactic.overdriving=false;tactic.softSince=null;}
    tactic.lastTarget=target.id;
    if(!shroudMasked(target))exchange.sample(t,glance.total??1,healthOf(target)/Math.max(1,fullOf(target)||healthOf(target)));
    // The friendly line (7): the pilot lets go of the trigger only after it has noticed the friend crossing.
    const aim=aimOf(target);
    if(aim.blocked)tactic.blockedSince??=t;else tactic.blockedSince=null;
    const holding=aim.blocked&&t-tactic.blockedSince>=params.friendlyReact*react;
    // Held off this target by a friend for blockSwitch seconds in all (a friend weaving through the line clears it for a moment and blocks it
    // again, so the held time is summed and drains at half rate while clear): pass it over for a while; another target in reach is taken next tick.
    tactic.heldFor=holding?tactic.heldFor+dt:Math.max(0,tactic.heldFor-dt/2);
    if(tactic.heldFor>=params.blockSwitch*react){targeting.avoid(target.id,t+BLOCK_AVOID);tactic.heldFor=0;stats.blockSwitches=(stats.blockSwitches??0)+1;}
    // Imperfect closing (6): each new pass draws a brake point; a late one carries the pilot through the target.
    const range=dist(pilot,target);
    if(range>1200)tactic.passArmed=true;
    else if(tactic.passArmed){tactic.passArmed=false;tactic.brakeScale=clamp(1-Math.abs(gauss())*params.brakeError,.2,1);}
    const baseAim={errorDeg:aimer.errorDeg,delayMs:aimer.delayMs};
    aimer.errorDeg=params.errorDeg*(1+params.stressAim*stress);aimer.delayMs=params.delayMs*react;
    let base;
    try{base=api.step(pilot,holding?aim.target:target,t,dt,{soft:shroudMasked(target)?()=>true:soft,preferredScale:tactic.brakeScale,retreat:false});}
    finally{Object.assign(aimer,baseAim);}
    const cmd={...base};
    // Bursts (7): the trigger goes down once the aim has settled on the target for settleSeconds.
    // A flicker of the reticle off the hull (under UNSETTLE seconds) does not unsettle the aim.
    if(base.fire){tactic.onSince??=t;tactic.offSince=null;if(t-tactic.onSince<params.settleSeconds)cmd.fire=false;}
    else{tactic.offSince??=t;if(t-tactic.offSince>UNSETTLE)tactic.onSince=null;}
    // Trigger discipline (7, calibration 2026-12-12): players hold the trigger while tracking. It is down whenever the target is inside the
    // wider holdDeg cone and for holdSeconds after the aim leaves fireDeg; only with charge to spare and the target within reach.
    const primary=resolvePilotLoadout(pilot).primary,reach=(primary?.range??0)*.9,offTarget=noseOff(pilot,target);
    if(cmd.fire)tactic.firedAt=t;
    // The same latch as the aimer's capacitor discipline: emptied below CAP_EMPTY, the trigger stays off until CAP_RESUME.
    const charge=pilot.capacitor??100;
    if(charge<CAP_EMPTY)tactic.resting=true;else if(charge>=CAP_RESUME)tactic.resting=false;
    if(primary?.heldBeam){
      // A held beam (weapon.heldBeam) is a line the player sees strike or miss (2026-12-12): it is opened on the aim like any shot, then
      // kept down while it strikes a hull and let go a reaction time (reactSeconds) after the strikes stop. It is never swept through the
      // holdDeg cone: held that way, more than half of its ticks lay a degree or two off the hull (heavy beam 23% model, 42% logged).
      const live=(world?.shots??[]).find(shot=>shot.ownerId===pilot.id&&shot.held);
      if(!live)tactic.beamHitAt=null;
      else{
        if(live.impact)tactic.beamHitAt=t;else tactic.beamHitAt??=t;
        cmd.fire=t-tactic.beamHitAt<params.reactSeconds*react;
      }
    }
    else if(!cmd.fire&&!tactic.resting&&charge>=SPRAY_CHARGE&&range<reach&&(offTarget<params.holdDeg*DEG||t-(tactic.firedAt??-99)<params.holdSeconds))cmd.fire=true;
    if(holding){cmd.fire=false;cmd.kinetic=false;stats.friendlyHoldTicks++;}
    // A ship to disable, not destroy (`soft`: disable and board groups): secondaries never go at it (secondary()), and once its shields and armour
    // are gone and its hull is within SOFT_MARGIN above the disable line the pilot lets go of the trigger and only taps it. It notices the
    // crossing after its reaction time, so a slower tier keeps firing a beat longer and may overshoot. A disabled ship is dropped by the caller.
    if(soft(target)){
      // Near the line: within SOFT_MARGIN of it, or (a heavy gun, 2026-12-12) within one hit of it counting what shields and armour are left:
      // a Frazi's 43-point round took a 46-hull courier from full to destroyed in three hits, the last with nothing stripped first.
      const line=target.maxHull*DISABLE_HULL_FRACTION,left=(target.shield??0)+(target.armor??0)+target.hull-line;
      const damage=primary?.damage??0;
      const near=left<=Math.max(target.maxHull*SOFT_MARGIN,damage)&&(damage>target.maxHull*SOFT_MARGIN||target.shield<=0&&target.armor<=0);
      if(!near)tactic.softSince=null;
      else{tactic.softSince??=t;if(t-tactic.softSince>=params.reactSeconds*react){
        // Taps, one at a time: the next only once the last round has landed (a player watches the hull bar before squeezing again).
        // A round that has flown past the target's range is a miss the pilot has seen go wide: it does not hold the next tap.
        const inFlight=(world?.shots??[]).some(shot=>shot.ownerId===pilot.id&&!shot.held&&shot.kind!=='missile'&&(shot.traveled??0)<range+100);
        cmd.fire=cmd.fire&&t%1<SOFT_DUTY&&!inFlight;cmd.kinetic=false;stats.softTaps=(stats.softTaps??0)+1;}}
    }
    // Evasion before the hit (5): a bandit lined up on the pilot for aimedSeconds, or a missile warning, breaks it after its reaction time.
    const aimedBy=known.some(ship=>{const record=attention.record(ship.id);return record?.aimedSince!==null&&record?.aimedSince!==undefined&&t-record.aimedSince>=params.aimedSeconds;});
    // After a break the pilot settles back on its target for EVADE_REST seconds before it breaks again (a missile warning breaks at once).
    if((aimedBy&&t>=tactic.evadeUntil+EVADE_REST||missile&&t>=tactic.evadeUntil)&&tactic.evadeAt===null)tactic.evadeAt=t+params.evadeReact*react;
    if(tactic.evadeAt!==null&&t>=tactic.evadeAt){tactic.evadeUntil=t+params.evadeSeconds;tactic.evadeAt=null;stats.evades++;}
    if(t<tactic.evadeUntil){
      const phase=2*Math.PI*t/params.jinkPeriod;
      cmd.strafe=Math.sign(Math.sin(phase))*params.jinkAmp;cmd.lift=Math.sign(Math.cos(phase*.7))*params.jinkAmp;
      if(missile){cmd.thrust=1;cmd.brake=false;}
    }
    // Overdrive (4): close a long gap at speed, nose on; it lets go well inside the gap.
    const angle=steerToward(pilot,target).angle;
    if(targeting.state.cover){
      tactic.overdriving=false;
      if(!missile)Object.assign(cmd,{thrust:0,brake:true,overdrive:false});
    }else if(params.overdrive){
      // A player keeps charge for the guns: closing, it engages on a well-charged capacitor and lets go at CLOSE_RELEASE (an escape spends it all).
      // Only a gap that stays open: a target already flying at the pilot closes it by itself.
      const closing=-((target.vx??0)*(target.x-pilot.x)+(target.vy??0)*(target.y-pilot.y)+(target.vz??0)*(target.z-pilot.z))/range;
      if(!tactic.overdriving&&range>params.overdrive&&angle<.35&&closing<150&&(pilot.capacitor??0)>=CLOSE_ENGAGE)tactic.overdriving=true;
      // It lets go inside the gun's reach, to shoot.
      if(range<Math.max(params.overdrive*.6,reach)||angle>.7||(pilot.capacitor??0)<CLOSE_RELEASE)tactic.overdriving=false;
      if(tactic.overdriving){Object.assign(cmd,{thrust:1,brake:false,overdrive:true,fire:false});stats.overdriveTicks++;}
    }
    // Drift (4, skilled): a target that slid behind at close range is brought round on a drifting ship instead of a long loop.
    if(targeting.state.cover)tactic.driftUntil=t;
    else if(params.drift&&range<700&&angle>2&&pilot.speed>60&&t>=tactic.driftUntil+3)tactic.driftUntil=t+1.5;
    if(t<tactic.driftUntil&&angle>.3){Object.assign(cmd,{drift:true,thrust:0,brake:false});stats.driftTicks++;}
    // Selecting the contact is the only input. The sim owns facing, range,
    // lock time, shroud resolution and mark expiry.
    if(orders?.mark(target)){
      cmd.pdTarget='traffic:'+target.id;
      // Slow early enough to hold the nose on the contact for the lock.
      if(!(target.designatedSeconds>0)&&range<orders.range*.75&&pilot.speed>100)
        Object.assign(cmd,{thrust:0,brake:true,overdrive:false});
    }
    if(shroudMasked(target)){cmd.fire=false;cmd.kinetic=false;}
    if((cmd.fire||cmd.kinetic)&&stats.firstShotAt===null)stats.firstShotAt=t;
    if(cmd.fire&&stats.firstFireAt===null)stats.firstFireAt=t;
    return {cmd,target,holding,mode:'fight'};
  }
  return api;
}
