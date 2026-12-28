import {goodNews} from './law-notice.mjs';
import {hullDistance} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';
import {lootStat} from './loot-items.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {prizeChampions} from './prize-champions.mjs';
import {combatRecord,commendLocalService,creditRaiderDefeat} from './pilot-record.mjs';
import {systemNavy} from './npc-engagement.mjs';
import {enqueueShipBlast,shipBlastProfile} from './ship-blast.mjs';
import {reportCivilianAssault} from './npc-captains.mjs';
import {traitPrizeCrew,traitRescueSection,traitSurveyBonus,traitSurveyScan} from './unique-traits.mjs';
import {recoverableAmmo} from './boarding-ammo.mjs';
import {startEliteBoarding,eliteBoardingExcursion,finishEliteBoarding,eliteBoardingRescue,sapperSalvage} from './elite-boarding.mjs';
import {salvageDraw,salvageFaction,salvageRole} from './boarding-role.mjs';
import {worldRegions} from './world-region.mjs';
import {worldClockMs} from './tick-rate.mjs';
import {recoveryContext,recoveryProblem,commitRecovery} from './mission-cargo-recovery.mjs';
import {simRandom} from './sim-random.mjs';
import {boardingOdds} from './boarding-odds.mjs';
import {prizeTier} from './prize-hulls.mjs';
import {inspectHijack,offerPrize,prizeShipStamp,securePrize} from './prize-command.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};

export const DISABLE_HULL_FRACTION = .20; // owner 2026-11-28: was .10; a wider window lets a pilot disable a ship without blowing it apart
export const BOARDING_BASE_PERCENT = 33;
export const BOARDING_RANK_POINTS = 5;
export const BOARDING_CHANNEL_MS = 4000;
const LEGACY_WALL_CLOCK_MS=1e11; // boarding timers are now world-tick milliseconds; anything this large is an old Date.now() value
export const BOARDING_RADIUS = 150; // owner 2026-11-28: +50% (was 100 m)
export const BOARDING_SPEED = 12;
export const BOARDING_NOTICE_RANGE = 5000; // wing members this close (m) and in flight get the boarding failure notice
export const HATCH_MIN_RANGE = 20;
export const HATCH_MAX_RANGE = 230;
export const HATCH_MAX_SPEED = 30;
export const HATCH_MIN_ANGLE = 60;
export const HATCH_BONUS_POINTS = Object.freeze([6,4]);
export const BOARDING_MAX_PERCENT = 95;
// A failed boarding roll repels the team; after this pause another team may go. A story target spawned with `boardingRetry` (optional) loses
// nothing and may be tried without limit. On any other ship the first failure costs a third of the cargo and credits and arms the scuttling
// charges: `scuttleMs` (saved, present only on a breached ship) is the time left, and the next failed roll or the end of the countdown scuttles it.
export const BOARDING_REPEL_MS = 6000;
export const SCUTTLE_MS = 60000;
export const BREACHED_BONUS_POINTS = 15; // the breach is already cut
const scuttleSeen=new WeakMap(); // world time of each armed ship's last countdown step; the countdown holds across a reload
const maxBearingDot=Math.cos(HATCH_MIN_ANGLE*Math.PI/180);
const hijackChannels=new WeakMap();
const unresolvedHijackRolls=new WeakMap();
const maximumHijackOptions=16;

export function boardingModifiers(target,pilot) {
  const readings=target.hatchBearings?.length ?? 0;
  return {
    rank:combatRecord(pilot?.account).rankLevel*BOARDING_RANK_POINTS,
    marines:pilot?.loadoutId ? resolvePilotLoadout(pilot)?.marineBonusPoints ?? 0 : 0,
    auxiliary:Math.round(100*lootStat(pilot,'plunder-chance')),
    scans:HATCH_BONUS_POINTS.slice(0,readings).reduce((total,points)=>total+points,0)+traitSurveyBonus(pilot,readings), // unique-traits hook (Latchkey)
  };
}

export function boardingBaseChance(target,pilot) {
  const {rank,marines,auxiliary,scans}=boardingModifiers(target,pilot);
  return Math.max(0,Math.min(1,(BOARDING_BASE_PERCENT+rank+marines+auxiliary+scans)/100));
}

export function boardingChance(target,pilot) {
  if(target.unopposed)return 1; // nobody aboard to hold the hatch
  if(target.boardingState==='boarding' && Number.isFinite(target.breachChance))return target.breachChance;
  const chance=boardingOdds(boardingBaseChance(target,pilot),pilot?.account?.training?.ranks??pilot?.training?.ranks).loot;
  return target.scuttleMs===undefined?chance:Math.min(BOARDING_MAX_PERCENT/100,chance+BREACHED_BONUS_POINTS/100);
}

// What is left of `value` after a failed breach: a third is lost, rounded up, never the last unit.
const afterBreach=value=>value>1?value-Math.min(Math.ceil(value/3),value-1):value;

function hijackOdds(target,pilot){
  const source=prizeTier(pilot.hullId),destination=prizeTier(target.hullId);
  return {chance:boardingOdds(boardingBaseChance(target,pilot),pilot.account.training?.ranks,source,destination).hijack,
    gap:Math.max(0,destination-source)};
}

export function hijackOptions(world,pilot,state,context){
  if(!pilot?.account||pilot.docked||pilot.jump||pilot.disabled||pilot.trainingRecoverySeconds)return;
  const nearby=[];
  for(const ships of [state.traffic,state.targets])for(const ship of ships??[]){
    if(!ship.boardable||!ship.disabled||!['disabled','repelled','boarding'].includes(ship.boardingState))continue;
    const distance=Math.hypot(ship.x-pilot.x,ship.y-pilot.y,ship.z-pilot.z);
    if(distance<=BOARDING_NOTICE_RANGE)nearby.push({id:ship.id,distance});
  }
  if(!nearby.length)return;
  const ids=new Set(nearby.sort((a,b)=>a.distance-b.distance).slice(0,maximumHijackOptions).map(ship=>ship.id));
  return Object.fromEntries(boardingTargets(world).filter(ship=>ids.has(ship.id)).map(target=>{
    const claim=hijackChannels.get(target);
    const {chance,gap}=claim?.pilot===pilot?claim:hijackOdds(target,pilot);
    const info=claim?.pilot===pilot?claim:inspectHijack(world,pilot,target,context,{preview:true});
    const reason=info.reason??(target.boardingState==='boarding'?'A boarding crew is already aboard.':undefined);
    return [target.id,{chance,gap,portName:info.yard?.name??null,...(reason&&{reason})}];
  }));
}

export function hatchScanStatus(pilot,target) {
  if (pilot?.disabled || target.id===pilot?.id || !target.boardable || !['active','disabled','repelled'].includes(target.boardingState) ||
      !pilot || pilot.docked || pilot.jump || pilot.trainingRecoverySeconds) return 'unavailable';
  const bearings=target.hatchBearings ?? [];
  if (bearings.length>=HATCH_BONUS_POINTS.length) return 'complete';
  if(!pilot.loadoutId || !resolvePilotLoadout(pilot)?.scanHops)return 'scanner';
  const x=pilot.x-target.x,y=pilot.y-target.y,z=pilot.z-target.z;
  const range=Math.hypot(x,y,z);
  if (!(range>=HATCH_MIN_RANGE && range<=HATCH_MAX_RANGE)) return 'range';
  if (!(pilot.speed<=HATCH_MAX_SPEED)) return 'speed';
  const first=bearings[0];
  if (first && (first.x*x+first.y*y+first.z*z)/range>maxBearingDot+1e-9) return 'angle';
  return 'ready';
}

export function scanHatch(world,pilot,order,commit) {
  if (!pilot || world.pilots.get(pilot.id)!==pilot) return;
  const target=boardingTargets(world).find(candidate=>candidate.id===order?.targetId);
  if (!target || hatchScanStatus(pilot,target)!=='ready') return;
  const x=pilot.x-target.x,y=pilot.y-target.y,z=pilot.z-target.z;
  const range=Math.hypot(x,y,z),previous=target.hatchBearings;
  target.hatchBearings=[...(previous ?? []),{x:x/range,y:y/range,z:z/range}];
  traitSurveyScan(pilot,target); // unique-traits hook (Latchkey cue)
  try {commit?.();}
  catch (error) {
    if (previous) target.hatchBearings=previous;
    else delete target.hatchBearings;
    throw error;
  }
}

export function prizeRunner(drone,stock,prizeDestination,prizeKey,prizeTitle) {
  const champion=prizeChampions[prizeKey];
  const fit=champion && {championKey:prizeKey,hp:champion.hull,maxHp:champion.hull,hull:champion.hull,maxHull:champion.hull,
    shield:champion.shield,maxShield:champion.shield,armor:champion.armor,maxArmor:champion.armor};
  return {...drone,...fit,boardable:true,stock,prizeDestination,prizeKey,prizeTitle,
    boardingState:'active',disableAttempts:0,boardingAttempts:0,boardingRetryAt:0,boardingEndsAt:0};
}

function scuttle(target){
  Object.assign(target,{boardingState:'scuttled',stock:0,cargoStock:0,creditStock:0,hull:0,destroyed:true,boardingRetryAt:0});
  if(target.hp!==undefined)target.hp=0;
  delete target.scuttleMs;delete target.scuttleBy;
}

// The one rule for a failed roll, loot boarding or hijack. `rescue` asks the pilot's rescue gear (null, 'elite' or 'trait').
// Returns 'repelled' (story ship), 'saved' (rescued at no cost, try again), 'breached', 'wreck' (rescued, closed) or 'scuttled'.
function failBreach(world,pilot,target,now,rescue){
  const repel=()=>Object.assign(target,{boardingState:'repelled',boardingRetryAt:now+BOARDING_REPEL_MS});
  if(target.boardingRetry===true){repel();return 'repelled';}
  const first=target.scuttleMs===undefined,saved=rescue(first);
  if(saved){
    if(first){target.boardable=true;repel();return 'saved';}
    Object.assign(target,saved==='elite'?{boardable:false,boardingState:'disabled'}:{boardingState:'wreck',boardingRetryAt:0});
    delete target.scuttleMs;delete target.scuttleBy;
    return 'wreck';
  }
  if(!first){scuttle(target);return 'scuttled';}
  const cargo=Math.max(0,Math.floor(Number(target.cargoStock ?? target.stock ?? 0)) || 0);
  target.creditStock??=8*cargo; // fix the purse before the cargo shrinks, so the loss is not taken twice (boardingCredits takes it)
  target.cargoStock=afterBreach(cargo);
  if(target.stock!==undefined)target.stock=target.cargoStock;
  repel();
  target.scuttleMs=SCUTTLE_MS;target.scuttleBy=pilot.id;
  scuttleSeen.set(target,now);
  return 'breached';
}

const rescueTeam=(world,pilot,target)=>first=>
  eliteBoardingRescue(world,pilot,target,first)?'elite':traitRescueSection(pilot,target,first)?'trait':null;

const inNoticeRange=(member,target)=>!member.docked&&!member.jump&&member.account&&
  Math.hypot(member.x-target.x,member.y-target.y,member.z-target.z)<=BOARDING_NOTICE_RANGE;

const breachedText=target=>'A third of the cargo and credits on '+target.name+' is lost. Scuttling charges armed: '+SCUTTLE_MS/1000+' s.';

// The countdown of one breached ship. It runs while the ship waits, with or without its boarder; a team aboard holds the charges until its roll.
function stepScuttle(world,target,now){
  if(target.scuttleMs===undefined)return;
  if(!Number.isFinite(target.scuttleMs)||target.destroyed||target.hull<=0){delete target.scuttleMs;delete target.scuttleBy;return;}
  const last=scuttleSeen.get(target);
  scuttleSeen.set(target,now);
  target.scuttleMs=Math.max(0,target.scuttleMs-Math.max(0,now-(last??now)));
  if(target.boardingRetryAt-now>BOARDING_REPEL_MS)target.boardingRetryAt=0; // a pause saved on an older world clock
  if(target.scuttleMs>0||target.boardingState==='boarding')return;
  const boarder=target.scuttleBy;
  scuttle(target);
  enqueueShipBlast(world,target,boarder);
  for(const member of world.pilots.values())if(inNoticeRange(member,target))
    member.account.lawNotice='Scuttling charges fired. '+target.name+' is self-destructing. Clear the blast radius!';
}

export function restoreBoardingState(target){
  if(target.boardingState==='boarding')releaseChannel(target);
}

export function restorePrizeRunners(authored,stored) {
  const prizes=new Map(authored.filter(target=>target.boardable).map(target=>[target.id,target]));
  const restored=stored.map(target=>{
    const prize=prizes.get(target.id);
    if (!prize) {
      restoreBoardingState(target);
      if(target.escortRaider && target.disabled && target.hull>0 && !target.boardable){
        Object.assign(target,prizeRunner({},1,'station','capture-epsilon-'+target.id,target.name+' salvage'),{boardingState:'disabled'});
      }
      return target;
    }
    prizes.delete(target.id);
    const runner={...prize,...target};
    if (!target.boardingState) {
      runner.boardingState=runner.plundered ? 'plundered' : runner.hull<=0 ? 'destroyed' : runner.disabled ? 'disabled' : 'active';
    }
    restoreBoardingState(runner);
    if (['destroyed','plundered','scuttled'].includes(runner.boardingState)) runner.stock=0;
    return runner;
  });
  return [...restored,...prizes.values()];
}

// The pilot's own side cannot hurt a guarded friend (named-killer.mjs), and cannot plunder it either, unless an objective wants it taken.
// A mission ship with `noBoarding` is a plain wreck once it is stopped: it never offers its hatch.
const closedToBoarders=ship=>!!ship.noBoarding || !!ship.friendGuard && !ship.takeAlive;
export function boardingTargets(world) {
  return [...world.targets,...world.traffic,...(world.ambientTraffic ?? [])].filter(ship=>ship.boardable && !ship.account && !closedToBoarders(ship));
}

// True when only NPCs damaged this ship: it has a damage record (hit-credit.mjs) and no pilot in it. Story ships (missionEntity), prize runners,
// player ships and drones are never rolled, so mission-authored wrecks and any ship a player hurt keep the normal disable rules.
function npcOnlyKill(world,target){
  if(target.account || target.boardable || target.missionEntity || 'hp' in target)return false;
  const ids=Object.keys(target.damageBy ?? {});
  const pilotIds=new Set([...(world.pilots?.keys() ?? [])].map(String));
  return ids.length>0 && !ids.some(id=>pilotIds.has(id));
}

export function resolvePrizeDamage(world,target,previousHull) {
  if(target.hull>=previousHull)return false;
  if(target.hull<=0){
    if(target.boardable){releaseChannel(target);target.boardingState='destroyed';target.stock=0;delete target.scuttleMs;delete target.scuttleBy;}
    return false;
  }
  // A ship with a named killer (spawn flag `killableBy`, named-killer.mjs) is never disabled or made a prize: its killer drains it to destruction
  // (owner playtest 2026-12-04: the 2.3 warship became a disabled prize at 20 % hull, so the grid order ended with it still hanging at the gate).
  if((target.killableBy||target.canDisable===false) && !target.account)return false;
  if(target.disabled || target.hull>target.maxHull*DISABLE_HULL_FRACTION+1e-8)return false;
  // Ships that NPC fire alone brings down are mostly destroyed, so a wreck is rarely free loot (owner 2026-12-04). The caller destroys a ship left at 0 hull.
  if(npcOnlyKill(world,target) && simRandom(world)()>=(trafficRules.npcDisableChance ?? 1)){target.hull=0;if('hp' in target)target.hp=0;return false;}
  if(target.account){
    Object.assign(target,{disabled:true,disableSeconds:45});
    target.account.lawNotice='Ship disabled. Emergency repairs will restore flight in 45 seconds.';
    return true;
  }
  if(!target.boardable){
    const port=world.sites.find(site=>site.kind==='port') ?? (world.prizePortId?{id:world.prizePortId}:undefined);// the lane world has no sites: its prizes go to the departure port
    Object.assign(target,prizeRunner({},target.cargoStock ?? Math.max(1,Math.ceil(target.maxHull/60)),port?.id,
      'capture-'+world.systemId+'-'+target.id,target.name+' salvage'));
  }
  Object.assign(target,{disabled:true,boardingState:'disabled',aggressor:null,npcTarget:null,alertSeconds:0,disableAttempts:1});
  // Keep the actual hull in the local system when its formation or mission moves on.
  const wave=world.fleetWaves?.find(w=>w.members.includes(target));
  if(wave){
    wave.members[wave.members.indexOf(target)]={...target,destroyed:true};
    world.traffic.push(target);
  }else if(world.raiders?.includes(target)){
    world.raiders=world.raiders.filter(ship=>ship!==target);
    world.traffic.push(target);
  }else if(world.darkContacts?.includes(target)){
    world.darkContacts=world.darkContacts.filter(ship=>ship!==target);
    delete target.darkContact;target.kind='raider';
    world.traffic.push(target);
  }
  return true;
}

export {SALVAGE_CACHE_TICKS,SALVAGE_CACHES_PER_PILOT,expireSalvage,limitSalvageCaches} from './salvage-caches.mjs';

export function boardingDistance(pilot,target){return hullDistance(target,pilot,shipBoxes(target));}

function validApproach(world,pilot,target,now,active=false) {
  return pilot && pilot!==target && !target.account && !pilot.disabled && world.pilots.get(pilot.id)===pilot && !pilot.docked && !pilot.jump && !pilot.trainingRecoverySeconds &&
    target.hull>0 && boardingDistance(pilot,target)<=BOARDING_RADIUS &&
    (pilot.speed<=BOARDING_SPEED || (active && eliteBoardingExcursion(world,pilot,target,now,BOARDING_SPEED)));
}

export function boardPirate(world,pilot,order,now=worldClockMs(world),context) {
  if (order==='plunder') order={action:order};
  const hijack=order?.action==='hijack';
  if(order?.action!=='plunder'&&!hijack)return;
  if(hijack&&(!pilot?.account||typeof order.targetId!=='string'||order.targetId.length>256))return;
  const prizes=world ? boardingTargets(world) : [];
  const target=order.targetId===undefined && prizes.length===1 ? prizes[0] : prizes.find(prize=>prize.id===order.targetId);
  // One channel per ship: a second pilot's order while a team is already aboard is refused with a clear message (it used to return silently).
  if(target?.boardingState==='boarding' && pilot?.account){
    const boarder=world.pilots.get(target.boardingPilotId);
    pilot.account.lawNotice=boarder===pilot ? 'Your boarding team is already aboard '+target.name+'.'
      : 'Already being boarded by '+(boarder?.name ?? 'another pilot')+'.'+(hijackChannels.has(target)?'':' The shared plunder will reach you both.');
    return;
  }
  // A pause further ahead than the pause itself was saved on an older world clock: it is over.
  if(target?.boardingRetryAt-now>BOARDING_REPEL_MS)target.boardingRetryAt=0;
  if (!target || !['disabled','repelled'].includes(target.boardingState) || now<target.boardingRetryAt ||
    (order.attempt ?? 1)!==(target.boardingAttempts ?? 0)+1) return;
  const inspection=hijack&&inspectHijack(world,pilot,target,context);
  if(inspection?.reason){pilot.account.lawNotice=inspection.reason;return;}
  const region=worldRegions.get(world),recovery=recoveryContext(region,world,target);
  if(target.missionCooperativePayload&&!recovery){if(pilot?.account)pilot.account.lawNotice='This handoff is no longer available.';return;}
  if(recovery){
    const problem=recovery.pending?'Wait for the recovery order.':recoveryProblem(region,world,target,pilot,recovery);
    if(problem){if(pilot?.account)pilot.account.lawNotice=problem;return;}
  }
  if (!validApproach(world,pilot,target)) {
    // Say why, instead of ignoring the order.
    if(pilot?.account && !pilot.docked && !pilot.jump && !pilot.disabled && !pilot.trainingRecoverySeconds && target.hull>0)pilot.account.lawNotice=pilot.speed>BOARDING_SPEED
      ? 'Boarding team not sent. Slow to '+BOARDING_SPEED+' m/s or less.'
      : 'Boarding team not sent. Close to '+BOARDING_RADIUS+' m of the hull.';
    return;
  }
  if(hijack){
    hijackChannels.set(target,{pilot,shipStamp:prizeShipStamp(pilot),hullId:target.hullId,yard:inspection.yard,...hijackOdds(target,pilot)});
    Object.assign(target,{boardingState:'boarding',boardingMode:'hijack',boardingPilotId:pilot.id,boardingEndsAt:now+BOARDING_CHANNEL_MS});
    return;
  }
  target.breachChance=boardingChance(target,pilot);
  target.boardingState='boarding';
  target.boardingPilotId=pilot.id;
  target.boardingEndsAt=now+(recovery?BOARDING_CHANNEL_MS:startEliteBoarding(world,pilot,target,boardingDistance(pilot,target),BOARDING_CHANNEL_MS,now));
  if(recovery)target.missionRecoveryFence={runId:recovery.run.id,node:recovery.run.node,targetId:target.id,carrier:pilot.legalId||pilot.id,generation:pilot.account.shipGeneration??0};
}

export function releaseChannel(target) {
  finishEliteBoarding(target);
  hijackChannels.delete(target);
  delete target.breachChance;
  delete target.boardingMode;
  target.boardingState='disabled';
  target.boardingEndsAt=0;
  delete target.boardingPilotId;
  delete target.missionRecoveryFence;
}

export function advanceBoarding(world,commit,now=worldClockMs(world),context) {
  for (const target of boardingTargets(world)) {
    stepScuttle(world,target,now);
    if (target.boardingState!=='boarding') continue;
    const pilot=world.pilots.get(target.boardingPilotId);
    const claim=hijackChannels.get(target);
    const online=claim&&worldRegions.get(world)?.missionOnline;
    if (target.boardingMode==='hijack'&&!claim || !validApproach(world,pilot,target,now,!claim) ||
      claim&&(pilot!==claim.pilot||claim.shipStamp!==prizeShipStamp(pilot)||claim.hullId!==target.hullId||
      online&&!online.has(pilot.legalId||pilot.id))) {
      releaseChannel(target);
      continue;
    }
    if(claim){
      if(now>=target.boardingEndsAt)advanceHijack(world,pilot,target,claim,context,commit,now);
      continue;
    }
    if(pilot.speed<=BOARDING_SPEED)eliteBoardingExcursion(world,pilot,target,now,BOARDING_SPEED);
    if(target.boardingEndsAt>LEGACY_WALL_CLOCK_MS)target.boardingEndsAt=now+BOARDING_CHANNEL_MS; // channel saved by an older build (wall-clock time): restart it on the tick clock
    if (now<target.boardingEndsAt) continue;
    const region=worldRegions.get(world),recovery=recoveryContext(region,world,target),fence=target.missionRecoveryFence;
    if(recovery||fence){
      const valid=recovery&&!recovery.pending&&fence&&fence.runId===recovery.run.id&&fence.node===recovery.run.node&&fence.targetId===target.id&&fence.carrier===(pilot.legalId||pilot.id)&&fence.generation===(pilot.account.shipGeneration??0);
      const problem=valid?recoveryProblem(region,world,target,pilot,recovery):'The recovery order changed. Try again.';
      if(problem){pilot.account.lawNotice=problem;releaseChannel(target);continue;}
      const graph=structuredClone(region.missionGraph),before={...target},account=structuredClone(pilot.account);
      try{commitRecovery(recovery,target,pilot);delete target.missionRecoveryFence;commit?.();}
      catch(error){region.missionGraph=graph;Object.assign(target,before);releaseChannel(target);pilot.account=account;throw error;}
      continue;
    }
    const before={...target};
    const wing=[...world.pilots.values()].filter(member=>!member.jump)
      .sort((a,b)=>(a.legalId || a.id).localeCompare(b.legalId || b.id));
    const accounts=wing.map(member=>structuredClone(member.account));
    let blast;
    try {
      const random=world.randomPrize ?? simRandom(world);
      const welcome=rescueAboard(world,target),success=welcome||random()<boardingChance(target,pilot);
      target.boardingAttempts=(target.boardingAttempts ?? 0)+1; // mission-spawned ships start without the counter
      releaseChannel(target);
      if(!welcome)reportCivilianAssault(world,target,pilot);
      if(welcome)bringAcross(target,pilot);
      else if (success) {
        plunder(world,target,wing,sapperSalvage(pilot,target));
        delete target.scuttleMs;delete target.scuttleBy; // the team holds the ship: the charges are safed (after plunder, which counts the loss)
        traitPrizeCrew(world,target,pilot); // unique-traits hook (G'Kar's Last Watch)
        const standingGain=target.missionEntity&&target.faction===systemNavy(world)?'':creditRaiderDefeat(world,pilot.account,target); // a raider disabled and taken: the navy that owns this space notices
        if(standingGain)pilot.account.receipt=(pilot.account.receipt ?? '')+standingGain;
        if(target.frontierRole==='smuggler' || target.legalRole==='smuggler'){
          const citation=commendLocalService(pilot.account,world.systemId,'Smuggler seized');
          pilot.account.receipt+=' '+citation;
          pilot.account.lawNotice=goodNews(citation);
        }
      }
      else {
        const outcome=failBreach(world,pilot,target,now,rescueTeam(world,pilot,target)); // rescue gear and unique-traits hooks live there
        let wingNotice;
        if(outcome==='repelled')pilot.account.lawNotice=pilot.account.receipt='Boarding repelled. '+target.name+'’s crew held the hatch. Stay close and try again.';
        else if(outcome==='breached'){
          pilot.account.lawNotice=pilot.account.receipt='Boarding repelled. '+breachedText(target)+' One more team can go in.';
          wingNotice=pilot.name+'’s boarding team was repelled. '+breachedText(target);
        }
        else if(outcome==='scuttled'){
          blast=enqueueShipBlast(world,target,pilot.id);
          pilot.account.lawNotice=pilot.account.receipt='Boarding failed. '+target.name+' is self-destructing. Clear the blast radius!';
          wingNotice=pilot.name+'’s boarding team failed. '+target.name+' is self-destructing. Clear the blast radius!';
        }
        // The wing sees it too: every pilot in flight within comms range of the hull is told, not just the boarder.
        if(wingNotice)for(const member of wing)if(member!==pilot&&inNoticeRange(member,target))member.account.lawNotice=wingNotice;
      }
      commit?.();
    } catch (error) {
      if(blast && world.impacts.includes(blast))world.impacts.splice(world.impacts.indexOf(blast),1);
      for (const key of Object.keys(target)) if (!Object.hasOwn(before,key)) delete target[key];
      Object.assign(target,before);
      releaseChannel(target);
      wing.forEach((member,index)=>{member.account=accounts[index];});
      throw error;
    }
  }
}

function advanceHijack(world,pilot,target,claim,context,commit,now){
  const inspection=inspectHijack(world,pilot,target,context);
  if(inspection.reason||inspection.yard.portId!==claim.yard.portId){
    releaseChannel(target);
    pilot.account.lawNotice=inspection.reason??'The receiving shipyard changed. Review the new destination and send another team.';
    return;
  }
  const before={...target},account=structuredClone(pilot.account);
  const roll=unresolvedHijackRolls.get(target)??{success:(world.randomPrize??simRandom(world))()<claim.chance};
  unresolvedHijackRolls.set(target,roll);
  const {success}=roll;
  let blast,offer,outcome;
  function settle(){
    target.boardingAttempts=(target.boardingAttempts??0)+1;
    target.hijackAttempted=true;
    releaseChannel(target);
    const previousNotice=pilot.account.lawNotice;
    reportCivilianAssault(world,target,pilot);
    const liability=previousNotice!==pilot.account.lawNotice?' '+pilot.account.lawNotice:'';
    if(success){
      offer=securePrize(world,pilot,target,inspection);
      pilot.account.lawNotice=pilot.account.receipt='You captured '+target.name+'. The prize is parked at '+inspection.yard.name+'.'+liability;
      if(!liability)goodNews(pilot.account.lawNotice);
      return;
    }
    const rescue=rescueTeam(world,pilot,target);
    outcome=failBreach(world,pilot,target,now,first=>roll.rescued===undefined?roll.rescued=rescue(first):roll.rescued);
    if(outcome==='scuttled')blast=enqueueShipBlast(world,target,pilot.id);
    pilot.account.lawNotice=pilot.account.receipt='Hijack failed. '+(
      outcome==='saved'?'The rescue team secured '+target.name+' for ordinary boarding and loot.':
      outcome==='wreck'?'The team is recovered. '+target.name+' cannot be boarded again.':
      outcome==='breached'?breachedText(target)+' A boarding team can still go in.':
      outcome==='repelled'?target.name+'’s crew held the hatch. Stay close and send a boarding team.':
      target.name+' is self-destructing. Clear the blast radius!')+liability;
  }
  try {
    if(success&&inspection.convoy)context.settleConvoy(inspection.convoy,target,pilot,settle,commit);
    else {settle();commit?.();}
  } catch(error){
    if(blast&&world.impacts.includes(blast))world.impacts.splice(world.impacts.indexOf(blast),1);
    for(const key of Object.keys(target))if(!Object.hasOwn(before,key))delete target[key];
    Object.assign(target,before);
    releaseChannel(target);
    const restored=inspection.convoy&&boardingTargets(world).find(ship=>ship.id===target.id&&ship!==target);
    if(restored){releaseChannel(restored);unresolvedHijackRolls.set(restored,roll);}
    pilot.account=account;
    pilot.account.lawNotice='The hijack outcome could not be saved. Send the team again when saving is available.';
    context?.onError?.(error);
    return;
  }
  unresolvedHijackRolls.delete(target);
  if(offer)offerPrize(pilot,offer);
  if(!offer&&!blast&&outcome!=='breached')return;
  for(const member of world.pilots.values()){
    if(member===pilot||member.jump||!member.account)continue;
    if(offer)member.account.lawNotice=goodNews(pilot.name+' captured '+target.name+'.');
    else if(inNoticeRange(member,target))
      member.account.lawNotice=pilot.name+'’s prize crew failed. '+(blast?target.name+' is self-destructing. Clear the blast radius!':breachedText(target));
  }
}

// Owner decision 2026-11-27: boarding credits scale with hull size class and champions.
// Payout = (class bonus + the ship's own purse, or 8 cr per hold unit) x champion multiplier.
// The purse already grows with hull size (freighters, captain tiers), so only the flat bonus is
// scaled by class. The bonus alone guarantees a positive payout even when a merchant has spent
// its purse, so a successful board never pays 0.
export const BOARDING_CREDIT_BONUS=150; // owner 2026-11-27: raised from 100
export const BOARDING_CREDIT_CLASS=Object.freeze({light:1,medium:2,heavy:3.5,capital:6});
export const BOARDING_CREDIT_CHAMPION=2.5;
export function isChampionPrize(ship){return Boolean(ship.championKey || ship.captainTier==='champion');}
export function boardingCreditClass(ship){return shipBlastProfile(ship).blastClass;}
export function boardingCreditMinimum(ship){
  return Math.round(BOARDING_CREDIT_BONUS*BOARDING_CREDIT_CLASS[boardingCreditClass(ship)]*(isChampionPrize(ship)?BOARDING_CREDIT_CHAMPION:1));
}
export function boardingCredits(ship){
  const purse=Math.max(0,Math.floor(ship.creditStock ?? 8*(ship.cargoStock ?? ship.stock ?? 0)));
  const bonus=BOARDING_CREDIT_BONUS*BOARDING_CREDIT_CLASS[boardingCreditClass(ship)];
  const credits=Math.max(1,Math.round((bonus+purse)*(isChampionPrize(ship)?BOARDING_CREDIT_CHAMPION:1)));
  return ship.scuttleMs===undefined?credits:afterBreach(credits);
}

function plunder(world,target,wing,sappers) {
  target.plundered=true;
  target.boardingState='plundered';
  target.boardingRetryAt=0;
  target.prizeManifest=[];
  const total=Math.max(0,Math.floor(Number(target.cargoStock ?? target.stock ?? 0)) || 0); // mission boardables may carry no stock: treat as 0, never NaN
  target.lootManifest={revision:0,cargo:[{commodityId:target.manifest?.id || 'pressure-seals',quantity:total}],items:[],ammo:recoverableAmmo(target,sappers)};
  target.lootOwners={};
  target.prizeDestination ??= world.sites.find(site=>site.kind==='port')?.id ?? 'station';
  const credits=boardingCredits(target);
  target.creditStock=0;
  target.cargoStock=0;
  target.stock=0;
  for (const [index,member] of wing.entries()) {
    const share=Math.floor(total/wing.length)+Number(index<total%wing.length);
    const payment=Math.floor(credits/wing.length)+Number(index<credits%wing.length);
    const cargo={id:target.manifest?.id || 'pressure-seals',name:target.manifest?.name || 'Pressure seals',loaded:0,held:share};
    const entry={name:member.name,crates:share,credits:payment};
    if(cargo.id!=='pressure-seals')Object.assign(entry,{commodityId:cargo.id,commodityName:cargo.name});
    target.prizeManifest.push(entry);
    member.account.credits+=payment;
    const gear=world.sealLoot?.(member,{defer:true,key:target.prizeKey,title:target.prizeTitle,destination:target.prizeDestination,...salvageDraw(target)});
    if(gear){
      const ledger=member.account.rewardLedger;
      const claims=ledger.pending.filter(claim=>claim.key===target.prizeKey);
      ledger.pending=ledger.pending.filter(claim=>claim.key!==target.prizeKey);
      for(const claim of claims){
        target.lootManifest.items.push({...claim.item,eligibleName:member.name});
        target.lootOwners[claim.item.id]=member.legalId || member.id;
      }
    }
    member.account.receipt='Boarding complete: '+payment+' cr received. Choose cargo, ammunition and outfits aboard '+target.name+'.';
    member.account.lawNotice=member.account.receipt;
  }
}

// A ship whose people asked to be fetched (the running step's board objective says `rescue`): they open the hatch themselves, so the team always
// gets in, nothing is taken and nobody reports an attack.
export function rescueAboard(world,ship){
  if(!ship.missionEntity||ship.missionHostile)return false;
  const run=worldRegions.get(world)?.missionGraph?.runs.find(entry=>entry.id===ship.missionRun&&entry.stage==='active');
  const item=run?.definitionSnapshot?.nodes?.[run.node]?.objective;
  return item?.type==='board'&&item.rescue===true&&item.group===ship.missionGroup;
}
function bringAcross(target,pilot){
  Object.assign(target,{plundered:true,rescued:true,boardingState:'plundered',boardingRetryAt:0,creditStock:0,cargoStock:0,stock:0});
  pilot.account.lawNotice=pilot.account.receipt=goodNews('Your team is back from '+target.name+'.');
}

export function boardingFields(ship,now,world){
  if(!ship.boardable||closedToBoarders(ship))return {};
  now??=worldClockMs(world);
  const {boardable,boardingState,boardingPilotId,hatchBearings,prizeManifest,prizeDestination,breachChance}=ship;
  const recovery=world&&recoveryContext(worldRegions.get(world),world,ship);
  return {boardable,...(recovery&&!recovery.pending&&{cooperativeRecovery:true}),...(world&&rescueAboard(world,ship)&&{rescueAboard:true}),...(ship.rescued&&{rescued:true}),salvageRole:salvageRole(ship),salvageFaction:salvageFaction(ship),...(ship.salvageOdds&&{salvageOdds:ship.salvageOdds}),...(ship.salvageOwnUniques&&{salvageOwnUniques:true}),disabled:ship.disabled,boardingState,boardingPilotId,boardingAttempts:ship.boardingAttempts ?? 0,hatchBearings,prizeManifest,prizeDestination,breachChance,lootManifest:ship.lootManifest,
    ...(ship.boardingMode==='hijack' && {boardingMode:'hijack'}),
    ...breachFields(ship,now),boardingRemainingMs:Math.min(5500,Math.max(0,(ship.boardingEndsAt || 0)-now))};
}

// What the card needs about failure: the pause, the story exemptions and the countdown (whole seconds, so it changes once a second).
function breachFields(ship,now){
  return {boardingRetryMs:Math.min(BOARDING_REPEL_MS,Math.max(0,(ship.boardingRetryAt || 0)-now)),
    ...(ship.boardingRetry===true&&{boardingRetry:true}),...(ship.unopposed&&{unopposed:true}),
    ...(Number.isFinite(ship.scuttleMs)&&{scuttleMs:Math.ceil(ship.scuttleMs/1000)*1000})};
}

export function repairCapturedPilot(pilot){
  for(const key of ['boardable','disabled','disableSeconds','boardingState','boardingAttempts','boardingEndsAt','boardingRetryAt',
    'boardingPilotId','scuttleMs','scuttleBy','stock','prizeKey','prizeTitle','prizeDestination','plundered','prizeManifest','hatchBearings','breachChance'])delete pilot[key];
  if(pilot.damageLog)pilot.damageLog.length=0;
}

export function prizeSnapshot(target,now) {
  const {prizeKey,prizeTitle,lootOwners,scuttleBy,...visible}=target;
  return {...visible,salvageRole:salvageRole(target),salvageFaction:salvageFaction(target),...breachFields(target,now),
    boardingRemainingMs:Math.min(5500,Math.max(0,target.boardingEndsAt-now))};
}
