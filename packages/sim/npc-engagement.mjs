// NPC engagement: who attacks whom, how far a ship sees and chases, and when it breaks off (owner decision 2026-11-28, spec "NPC
// engagement: who attacks whom"). General engine rules for traffic, fleet waves, patrols and rank-scaled contract spawns alike.
//   - Hostile ships (pirates, raiders, and a navy whose side the pilot is on the other side of) attack a visible pilot inside sensor range.
//   - A warring navy fights its enemy faction's ships first (fleet-rivals.mjs); it targets the pilot only when the pilot is
//     "on the other side": the pilot attacked it recently, flies a contract for its enemy, or stands hostile to it / allied with its enemy.
//   - Neutral and friendly warships never start a fight with the pilot; they answer attacks as before.
//   - A ship outranged by the pilot closes the gap at its closing throttle (a fraction of its own top speed, npc-performance.mjs), and chases while the pilot is within CHASE_SENSOR_FACTOR x sensor.
//   - Below BREAK_OFF_HULL_FRACTION of its hull a ship breaks off to an escape point (the jumpgate).
import {neutralSystems,opposingFactions} from './faction-war.mjs';
import {pilotHeld} from './scene-hold.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {factionAlertApplies} from './faction-alert.mjs';
import {withinSiteRange} from './site-range.mjs';
import {contactSpeedLimit} from './jump-timing.mjs';
import {standingOf,thresholds} from './faction-standing.mjs';
// (chaseRange is imported by flight-traffic.mjs; this module imports no sim movement code, so there is no cycle.)

export const SENSOR_RANGE_MIN=3600;         // m: the least a hostile ship sees
export const SENSOR_RANGE_MAX=4000;          // m: the most
export const SENSOR_WEAPON_FACTOR=1.5;       // sensor range = this x the ship's longest weapon range, clamped to the two above
export const CHASE_SENSOR_FACTOR=2;          // pursue while the pilot is within this x sensor range
export const BREAK_OFF_HULL_FRACTION=.25;    // hull fraction below which a ship flees (a ship at or below the 20% disable window cannot)
export const RECENT_ATTACK_SECONDS=180;      // the pilot "recently attacked" a navy for this long after the last hit on one of its ships
export const HOSTILE_STANDING=thresholds.hostile;
export const ALLIED_STANDING=thresholds.trusted;// wartime rivals treat trusted pilots as allies of the opposing side
// Tolerance for "you attacked us" (owner 2026-11-28): ONE rule, deliberateAttack(), gates every consequence of a pilot's attack: a navy turning
// hostile (attackedFactions) and the civilian/police reactions (local heat, reports). A per-pilot, per-victim-faction meter (account.grudge, never
// saved, cleared on join) adds damage / the victim's full health (hull+armour+shield) per hit, so it is a share of ONE ship whatever the hull, and
// drains fully in GRUDGE_DECAY_SECONDS. The attack counts only once the meter reaches GRUDGE_THRESHOLD (a quarter of a ship) or the pilot disables
// or destroys a ship. Self-defence never counts, and a mission side forgives everything.
export const GRUDGE_THRESHOLD=0.25;          // share of one ship's full health dealt inside the decay window that makes an attack deliberate
export const GRUDGE_DECAY_SECONDS=30;        // a full meter drains in this long
// A stray hit (not deliberate, owner 2026-12-05) draws only a warning hail from the ship hit; a second hit on it inside STRAY_RETALIATE_SECONDS
// makes that ship alone fight back. Its group, patrols and freight stay out until the attack is deliberate.
export const STRAY_RETALIATE_SECONDS=10;     // a second hit on the same ship within this long of the first stray hit: that ship retaliates
export const STRAY_BURST_SECONDS=1;         // hits closer together than this are one burst: one stray hit
export const STRAY_WARNING_INTERVAL_SECONDS=15; // one warning hail per ship per pilot per this long
export const MISSION_SIDE_SENSOR=SENSOR_RANGE_MIN; // a mission side's navy ships help against hostile mission ships inside this range
export const MISSION_SIDE_HELPERS=2;         // at most this many navy ships help at once (a home fleet must not play the mission for the pilot)
export const CONTRACT_SIDE_HOLD_SECONDS=6;   // an active contract stamps the pilot's issuing faction for this long (refreshed every tick)
export const ACQUIRE_ALERT_SECONDS=12;       // alert time given to a ship that spots the pilot
export const ACQUIRE_REACTION_SECONDS=.9;    // first-shot delay after spotting
export const PORT_SAFE_MARGIN=70;            // no sight-attack inside a port or gate's protection radius plus this
export const MISSION_ESCAPE_RADIUS=180;      // m from the jumpgate at which a fleeing contract ship is gone
export const STAND_DOWN_SECONDS=5;           // a navy ship that attacked on sight breaks off once the mark lapsed and the pilot has not hit it this long

export const sensorRange=weaponRange=>Math.max(SENSOR_RANGE_MIN,Math.min(SENSOR_RANGE_MAX,(weaponRange||0)*SENSOR_WEAPON_FACTOR));
export const chaseRange=weaponRange=>sensorRange(weaponRange)*CHASE_SENSOR_FACTOR;

const hullFraction=craft=>craft.maxHull>0?(craft.hull ?? 0)/craft.maxHull:1;
export const dueToBreakOff=(craft,fraction=BREAK_OFF_HULL_FRACTION)=>!craft.disabled && !craft.destroyed && craft.hull>0 && hullFraction(craft)<fraction;

// ---- the pilot's side ----
function accountOf(pilot){return pilot?.account;}
const fullHealth=craft=>(craft.maxHull ?? 0)+(craft.maxArmor ?? 0)+(craft.maxShield ?? 0);
// Is the victim defending itself or a ward? It is already attacking this pilot, or attacking a mission ship the pilot protects.
function selfDefence(world,pilot,victim){
  // Self-defence only against a ship that started it: one the pilot provoked (provokedBy) is not attacking first. It holds for the whole fight:
  // a ship that opened on the pilot (startedFightWith) stays one after its alert timer runs out mid-chase (owner 2026-12-04).
  if(victim.aggressor===pilot.id && victim.provokedBy!==pilot.id && (victim.alertSeconds>0 || victim.startedFightWith===pilot.id))return true;
  if(!victim.npcTarget)return false;
  const target=[...(world.traffic ?? []),...(world.ambientTraffic ?? [])].find(other=>other.id===victim.npcTarget);
  return Boolean(target?.missionEntity && !target.missionHostile);
}
// A bump is not an attack (collisions, flight-traffic.mjs reactToAttack): the first ram on a ship that is not already fighting the pilot only draws
// her warning, unless it disables or destroys her. Another one inside STRAY_RETALIATE_SECONDS counts by the same rules as a shot, except when he has
// not been clear of her in between (`again`): that is still the same bump.
export function accidentalBump(world,pilot,victim,finished=false,again=false){
  if(finished||victim.aggressor===pilot.id&&victim.alertSeconds)return false;
  if(again)return true;
  const seen=victim.strayWarning,age=((world.tick ?? 0)-(seen?.tick ?? 0))/TICK_HZ;
  return !(seen?.pilot===pilot.id&&age>=STRAY_BURST_SECONDS&&age<=STRAY_RETALIATE_SECONDS);
}
// Sustained fire by pilots on one ship (the `friendlyFire` mission trigger, event-triggers.mjs): the share of her full strength taken since the
// firing began. A pause longer than ALLY_FIRE_GAP_SECONDS starts again, and it counts only after ALLY_FIRE_SECONDS, so stray bursts never do.
export const ALLY_FIRE_GAP_SECONDS=6;
export const ALLY_FIRE_SECONDS=3;
export function noteAllyFire(world,victim,damage){
  if(!(damage>0)||!Number.isFinite(damage))return;
  const now=world.tick ?? 0,seen=victim.allyFire,going=seen&&now>=seen.last&&(now-seen.last)/TICK_HZ<=ALLY_FIRE_GAP_SECONDS;
  victim.allyFire={from:going?seen.from:now,last:now,share:(going?seen.share:0)+damage/Math.max(1,fullHealth(victim))};
}
export function sustainedAllyFire(world,victim,share){
  const seen=victim.allyFire,now=world?.tick ?? 0;
  return !!seen&&(now-seen.last)/TICK_HZ<=ALLY_FIRE_GAP_SECONDS&&(seen.last-seen.from)/TICK_HZ>=ALLY_FIRE_SECONDS&&seen.share>=share;
}
// The one tolerance function. `damage` is what this hit took off `victim`; `finished` means it disabled or destroyed it. Returns true when the
// attack counts as deliberate; a navy victim then marks the pilot (attackedFactions, decayed by tickPilotSides).
export function deliberateAttack(world,pilot,victim,damage=0,finished=false){
  const account=accountOf(pilot);
  if(!account || !victim || victim.missionOpenFire)return false;// the mission leaves it to the pilot whether to fire on it (mission-effects.mjs openFire)
  const navy=navyOf(victim),faction=navy ?? victim.faction ?? 'civilian';
  if(account.missionSide?.faction===faction || selfDefence(world,pilot,victim))return false;
  const grudge=(account.grudge??={});
  grudge[faction]=(grudge[faction] ?? 0)+Math.max(0,damage)/Math.max(1,fullHealth(victim));
  const counts=finished || grudge[faction]>=GRUDGE_THRESHOLD;
  if(counts && navy)(account.attackedFactions??={})[navy]=RECENT_ATTACK_SECONDS;
  return counts;
}
// The pilot is flying a story mission for this faction: its navy forgives stray hits and helps (stamped each tick from the run).
export function noteMissionSide(pilot,faction){
  const account=accountOf(pilot);
  if(!account || !faction)return;
  account.missionSide={faction,seconds:CONTRACT_SIDE_HOLD_SECONDS};
}
// The side of a story or campaign mission, derived from its definition: an explicit `side` ('none' for no navy), else the navy faction its reputation effects
// favour most (net). Contracts have their own side (the issuer). Returns a navy faction id or null.
export function missionSide(definition){
  if(!definition || definition.kind==='contract')return null;
  if(definition.side)return navyNames[definition.side]?definition.side:null;
  const totals={};
  const visit=value=>{
    if(Array.isArray(value))value.forEach(visit);
    else if(value && typeof value==='object'){
      if(value.type==='reputation' && navyNames[value.faction])totals[value.faction]=(totals[value.faction] ?? 0)+(Number(value.amount) || 0);
      for(const key of Object.keys(value))visit(value[key]);
    }
  };
  visit(definition.nodes);
  const [best]=Object.entries(totals).sort((a,b)=>b[1]-a[1]);
  return best && best[1]>0?best[0]:null;
}
// An active contract stamps the faction it works for.
export function noteContractSide(pilot,faction){
  const account=accountOf(pilot);
  if(!account || !faction || faction==='civilian')return;
  account.contractSide={faction,seconds:CONTRACT_SIDE_HOLD_SECONDS};
}
export function tickPilotSides(pilot,dt){
  const account=accountOf(pilot);
  if(!account)return;
  if(account.attackedFactions)for(const [faction,left] of Object.entries(account.attackedFactions)){
    if(left-dt<=0)delete account.attackedFactions[faction];else account.attackedFactions[faction]=left-dt;
  }
  if(account.contractSide){account.contractSide.seconds-=dt;if(account.contractSide.seconds<=0)delete account.contractSide;}
  if(account.missionSide){account.missionSide.seconds-=dt;if(account.missionSide.seconds<=0)delete account.missionSide;}
  if(account.grudge)for(const [faction,value] of Object.entries(account.grudge)){
    const left=value-dt*GRUDGE_THRESHOLD/GRUDGE_DECAY_SECONDS;// full meter (the threshold) drains in GRUDGE_DECAY_SECONDS
    if(left<=0)delete account.grudge[faction];else account.grudge[faction]=left;
  }
}

const navyOf=craft=>craft.fleetFaction ?? (craft.kind==='patrol'||craft.kind==='escort'?craft.faction:undefined);
// Is the pilot on the other side of this navy's war (or its direct enemy)?
export function pilotOnOtherSide(world,craft,pilot){
  return Boolean(hostilityReason(world,navyOf(craft),accountOf(pilot)));
}

// Display names for the navies, and the short form used inside a reason ("you're working for the Centauri").
export const navyNames={earth:'Earth Alliance',narn:'Narn Regime',centauri:'Centauri Republic',minbari:'Minbari Federation',drazi:'Drazi Freehold'};
const shortNames={earth:'Earth',narn:'the Narn',centauri:'the Centauri',minbari:'the Minbari',drazi:'the Drazi'};
const shortName=faction=>shortNames[faction] ?? faction;
export const navyName=faction=>navyNames[faction] ?? faction;
// The one place that decides whether this navy is hostile to the pilot, and why. Returns null (not hostile) or {stance:'hostile',reason}.
export function hostilityReason(world,navy,account,ignoreStanding=false){
  if(!navy || !account || ['outlaw','shadow','civilian'].includes(navy))return null;
  const hostile=reason=>({stance:'hostile',reason});
  if(account.missionSide?.faction===navy)return null;// flying this navy's mission: stray hits are forgiven, even over another contract's side
  if((account.attackedFactions?.[navy] ?? 0)>0)return hostile('you attacked their ships');
  const standing=account.missionStanding ?? {};
  if(!ignoreStanding&&standingOf(account,navy)<=HOSTILE_STANDING)return hostile('your standing with them is too low');
  const contract=account.contractSide?.faction;
  if(contract && opposingFactions(world,navy,contract))return hostile("you're working for "+shortName(contract));
  for(const [faction,value] of Object.entries(standing))if(value>=ALLIED_STANDING && opposingFactions(world,navy,faction))
    return hostile("you're allied with "+shortName(faction)+' (standing '+Math.round(value)+')');
  return null;
}
// How a system's navy treats this pilot, for the star chart: {stance:'hostile'|'friendly'|'neutral',reason?}. `navy` is the system's owning faction.
export function systemStance(world,navy,account){
  if(!navy || !navyNames[navy] || !account)return {stance:'neutral'};
  const hostile=hostilityReason(world,navy,account);
  // Low standing is the one reason that does not fade on its own: say how to earn it back (raider kills in their space, their contracts).
  const value=standingOf(account,navy);
  if(hostile)return {stance:'hostile',reason:navyName(navy)+' hostile: '+hostile.reason+
    (hostile.reason.startsWith('your standing')?' · fight raiders in their space or take their contracts · a Babylon 5 survey repairs your lowest standing':'')+
    (value<=thresholds.enemy?' · extended patrol pursuit':'')};
  if(account.missionSide?.faction===navy)return {stance:'friendly',reason:navyName(navy)+" friendly: you're flying their mission"};
  if(value>=thresholds.friendly)return {stance:'friendly',reason:navyName(navy)+' friendly: standing '+Math.round(value)};
  if(account.contractSide?.faction===navy)return {stance:'friendly',reason:navyName(navy)+' friendly: you are flying their contract'};
  if(value<=thresholds.suspicious)return {stance:'neutral',reason:navyName(navy)+' suspicious · patrols may shadow you'};
  return {stance:'neutral'};
}

const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const inProtection=(world,point)=>world.sites.some(site=>(site.kind==='port'||site.kind==='gate') && separation(site,point)<(site.radius ?? 0)+PORT_SAFE_MARGIN);

// A slow, silent pilot may negotiate at the berth. Only standing-based
// pursuit pauses. Incidents, enemy alliances and existing shots still count.
const recentFire=new WeakMap();
export function notePilotFire(world,pilot){
  recentFire.set(pilot,(world.tick??0)+STAND_DOWN_SECONDS*TICK_HZ);
}
export function standingApproach(world,craft,pilot){
  if(!(pilot.speed<=contactSpeedLimit)||pilot.input?.fire||pilot.input?.kinetic||
    (recentFire.get(pilot)??0)>(world.tick??0)||craft.missionEntity||craft.missionHostile||
    craft.bountyContract||craft.frontierRole||craft.defendingWing||craft.provokedBy===pilot.id||
    craft.kind==='raider'||craft.legalRole==='pirate'||world.dockingClosed)return false;
  const navy=navyOf(craft);
  return navy && standingOf(pilot.account,navy)<=HOSTILE_STANDING &&
    world.sites.some(site=>site.kind==='port'&&!site.destroyed&&withinSiteRange(pilot,site)) &&
    navy===systemNavy(world)&&!factionAlertApplies(world,navy,pilot)&&!hostilityReason(world,navy,pilot.account,true);
}

// Does this ship attack a visible pilot on sight? Pirates and raiders always; a navy only when the pilot is on the other side.
export function attacksOnSight(world,craft,pilot,{pirate=false,smuggler=false}={}){
  // A smuggling convoy can be registered outlaw without being a pirate. Existing
  // aggressors still fight through the normal retaliation and interception paths.
  if(!pirate && (smuggler || craft.legalRole==='smuggler'))return false;
  if(pirate || craft.kind==='raider' || craft.legalRole==='pirate' || ['outlaw'].includes(craft.fleetFaction ?? craft.faction))return true;
  if(neutralSystems.has(world.systemId) && !world.storyClash)return false;
  return pilotOnOtherSide(world,craft,pilot)&&!standingApproach(world,craft,pilot);
}

const idle=craft=>!(craft.aggressor || craft.npcTarget || craft.withdrawal || craft.retreating || craft.disabled || craft.destroyed);
const alertedTo=(world,craft,pilot)=>!craft.missionEntity&&!craft.bountyContract&&!craft.frontierRole&&!['pirate','smuggler'].includes(craft.legalRole)&&['patrol','escort'].includes(craft.kind)&&factionAlertApplies(world,navyOf(craft),pilot);
const wantsPilot=(world,craft,pilot,options)=>alertedTo(world,craft,pilot)||(world.systemId!=='epsilon'&&attacksOnSight(world,craft,pilot,options));
// Give an idle armed ship the nearest eligible pilot inside its sensor range as its target. Returns the pilot or null.
// `options.wing`: the armed ships flying with it. They take the same pilot at once, whatever their own distance (npc-wing.mjs, owner
// 2026-12-19), but only if that pilot is their enemy too; a busy ship keeps its orders.
export function acquirePilotTarget(world,craft,weaponRange,options={}){
  if(!idle(craft))return null;
  const range=sensorRange(weaponRange);
  let best=null,bestRange=Infinity;
  for(const pilot of world.pilots.values()){
    if(pilot.docked || pilot.jump || pilot.disabled || pilot.trainingRecoverySeconds>0 || pilot.cloaked || (!craft.missionEntity && pilotHeld(world,pilot)))continue;
    const distance=separation(craft,pilot);
    // Only station patrols actively seek out sworn enemies beyond ordinary sight range.
    if(distance>=range && !(options.stationPatrol && distance<range*1.5 && standingOf(pilot.account,navyOf(craft))<=thresholds.enemy))continue;
    if(distance>=bestRange || inProtection(world,pilot) || !wantsPilot(world,craft,pilot,options))continue;
    best=pilot;bestRange=distance;
  }
  if(!best)return null;
  takeTarget(world,craft,best,options);
  for(const mate of options.wing ?? [])if(mate!==craft && idle(mate) && wantsPilot(world,mate,best,options))takeTarget(world,mate,best,options);
  return best;
}
function takeTarget(world,craft,best,options){
  craft.aggressor=best.id;craft.alertSeconds=ACQUIRE_ALERT_SECONDS;craft.responseDelay=ACQUIRE_REACTION_SECONDS;
  if(factionAlertApplies(world,navyOf(craft),best))craft.provokedBy=best.id;
  else {delete craft.provokedBy;craft.startedFightWith=best.id;}// an alerted ship answers a provocation; other ships chose the fight
  // Why this navy turned on the pilot, shown in the combat alert. A pirate or raider has no reason to give.
  const navy=navyOf(craft),why=navy && navyNames[navy] && !options.pirate && craft.kind!=='raider'?hostilityReason(world,navy,accountOf(best)):null;
  if(why)craft.onSightNavy=true;else delete craft.onSightNavy;// an on-sight navy attacker stands down when the mark lapses (shouldStandDown)
  // Short for the combat alert, which already names the ship ("Narn Frazi"); the chart dossier carries the navy name.
  if(why)craft.hostileReason='hostile: '+why.reason;else delete craft.hostileReason;
}

// The navy that owns this system (the one whose ports post contracts here), or null for a frontier or neutral system.
export function systemNavy(world,systemId=world?.systemId){
  const faction=resolveSystemAuthority(systemId,{year:world?.campaignYear,belligerents:world?.belligerents}).authorityFaction;
  return navyNames[faction]?faction:null;
}
// Paying the local fine wipes the recent-attack mark (and the grudge meter) of the navy that owns the system.
export function clearNavyMark(world,account,systemId){
  const navy=systemNavy(world,systemId);
  if(!navy || !account)return;
  if(account.attackedFactions)delete account.attackedFactions[navy];
  if(account.grudge)delete account.grudge[navy];
}
// Does this navy ship stop chasing the pilot? Only one that attacked on sight (acquirePilotTarget) because of the mark or the pilot's side, once
// hostilityReason is null for its navy and the pilot has not hit it for STAND_DOWN_SECONDS. Pirates, raiders, bounty hunters and mission ships never.
export function shouldStandDown(world,craft,pilot){
  if(!craft.onSightNavy || craft.startedFightWith!==pilot?.id || craft.missionEntity || craft.missionHostile || craft.bountyContract ||
    craft.kind==='raider' || craft.legalRole==='pirate')return false;
  const navy=navyOf(craft);
  if(!navy || !navyNames[navy] || (hostilityReason(world,navy,accountOf(pilot))&&!standingApproach(world,craft,pilot)))return false;
  return (world.tick ?? 0)-(craft.lastHitTick ?? -Infinity)>=STAND_DOWN_SECONDS*TICK_HZ;
}
// Drop the pilot as a target (the same reset a lost chase uses); the ship's own route code takes it back to its patrol.
export function standDown(craft){
  Object.assign(craft,{aggressor:null,npcTarget:null,alertSeconds:0,defendingWing:null,combatDisengageSeconds:0});
  delete craft.startedFightWith;delete craft.onSightNavy;delete craft.hostileReason;
}

// Break off: a fleet ship uses the standing-patrol retreat to the gate (craft.retreating), any other ship the gate withdrawal.
export function beginBreakOff(world,craft){
  if(craft.withdrawal || craft.retreating)return;
  Object.assign(craft,{aggressor:null,npcTarget:null,alertSeconds:0,defendingWing:null,combatDisengageSeconds:0,brokeOff:true,status:'Breaking off · escaping to the jumpgate'});
  if(world.fleetWaves?.some(wave=>wave.members.includes(craft)))craft.retreating=true;
  else Object.assign(craft,{withdrawal:'approach',gateOffset:0});
}

// Mission side help: the side's navy ships inside MISSION_SIDE_SENSOR of a hostile mission ship take it as their target (npcTarget, the same
// field a faction war uses; faction-fleet keeps it through craft.assistTarget). `navyShips` are this world's armed navy ships, `hostiles`
// the run's living hostile mission ships here. With nothing in range the assignment is dropped.
export function assistMissionSide(side,navyShips,hostiles){
  const reach=[];// {craft,foe,range} for every eligible ship with a hostile in sensor range
  for(const craft of navyShips){
    if(navyOf(craft)!==side || craft.disabled || craft.destroyed || craft.withdrawal || craft.retreating || craft.aggressor)continue;
    let best=null,bestRange=MISSION_SIDE_SENSOR;
    for(const foe of hostiles){const range=separation(craft,foe);if(range<bestRange){best=foe;bestRange=range;}}
    if(best)reach.push({craft,foe:best,range:bestRange});
    else if(craft.assistTarget){if(craft.npcTarget===craft.assistTarget)craft.npcTarget=null;craft.assistTarget=null;}
  }
  // Ships already helping keep their place; the nearest others fill the remaining slots.
  reach.sort((a,b)=>(b.craft.assistTarget?1:0)-(a.craft.assistTarget?1:0) || a.range-b.range);
  reach.forEach(({craft,foe},index)=>{
    if(index<MISSION_SIDE_HELPERS){
      if(craft.npcTarget!==foe.id)craft.responseDelay=ACQUIRE_REACTION_SECONDS;
      craft.assistTarget=foe.id;craft.npcTarget=foe.id;craft.alertSeconds=Math.max(craft.alertSeconds??0,ACQUIRE_ALERT_SECONDS);
    }else if(craft.assistTarget){if(craft.npcTarget===craft.assistTarget)craft.npcTarget=null;craft.assistTarget=null;}
  });
}
