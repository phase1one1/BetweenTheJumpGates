import {boardingFields,expireSalvage} from './boarding.mjs';
import {noteClashHit} from './clash-aid.mjs';
import {hiredContacts} from './hired-contacts.mjs';
import {standingDown} from './mission-stance.mjs';
import {TICK_HZ} from './tick-rate.mjs';
import {rateAccelerator} from './accelerator-rating.mjs';
import {prizeChampions} from './prize-champions.mjs';
import {advanceRaiders} from './raider-encounters.mjs';
import {advanceBountyHunters} from './bounty-hunters.mjs';
import {advancePsiPursuit,notePsiAssault} from './psi-pursuit.mjs';
import {advanceDarkContact} from './dark-contact.mjs';
import {advanceFrontierEncounters} from './frontier-encounters.mjs';
import {crewShip} from './npc-pilots.mjs';
import {strafeStep} from './npc-strafe.mjs';
import {fleeFraction,flightStyle,missileThreat,slipStep} from './npc-maneuver.mjs';
import {asternOf,baitExtend,pairRole} from './npc-wing.mjs';
import {endHabit,feintReach,habitOf,habitStep} from './npc-habits.mjs';
import {behaviourSpeed,brakingSpeed,flyToward,npcLimits,slewFacing,steerVelocity} from './npc-performance.mjs';
import {planetDetour,worldBodies} from './planet-flight.mjs';
import {fleetVelocity} from './fleet-clearance.mjs';
import {beginBreakOff,chaseRange,dueToBreakOff,deliberateAttack,accidentalBump,shouldStandDown,standDown,STRAY_BURST_SECONDS,STRAY_RETALIATE_SECONDS,STRAY_WARNING_INTERVAL_SECONDS} from './npc-engagement.mjs';
import {groupPart,trafficGroups} from './npc-weapon-groups.mjs';
import {clearParts,partOut,partsView} from './capital-parts.mjs';
import {captainTiers,hostileNavy,reportCivilianAssault} from './npc-captains.mjs';
import {destroyShip} from './ship-destruction.mjs';
import {activeFleetContacts,advanceFleets,convoyUnderFire,fleetFits,fleetMemberView,fleetWeapons,navyWarship} from './faction-fleet.mjs';
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};
import {weapons} from './flight-content.mjs';
import {vortexView} from './jump-fx.mjs';
import {shroudMasked,shroudRow} from './mission-shroud.mjs';
import {notePilotAttack} from './faction-alert.mjs';
import {freighterDefenseMounts,fleetContactsWithWrecks} from './fleet-roster.mjs';
export {alertFaction,recentPilotAttack} from './faction-alert.mjs';
const hullSpeedLimit=craft=>npcLimits(craft).speedLimit;
const PATROL_ORBIT_TICKS=420,CAMPAIGN_ORBIT_TICKS=650; // ticks per radian of the scripted ambient orbits

function initializeTraffic(craft, hull = 80, shield = 24, armor = 26) {
  // Keep condition already recorded in older or current sortie saves.
  craft.maxHull ??= hull;
  craft.hull ??= craft.maxHull;
  craft.maxShield ??= shield;
  craft.shield ??= craft.maxShield;
  craft.maxArmor ??= armor;
  craft.armor ??= craft.maxArmor;
  return craft;
}

const weaponsByHull=Object.fromEntries(Object.entries(fleetFits).filter(([,fit])=>fit.weapon).map(([id,fit])=>
  [id,{...fleetWeapons[fit.weapon],id:fit.weapon,battery:fit.battery,salvoSize:fit.salvoSize ?? 1,offset:fit.battery[0].offset}]));
export function trafficWeapon(craft) {
  if(craft.disabled||craft.crippled)return null;
  if(craft.hireGun)return craft.hireGun;
  const defense=craft.captainTier==='champion' && freighterDefenseMounts[craft.hullId];
  if(!(craft.kind==='patrol' || craft.kind==='escort' || craft.kind==='raider' || craft.boardable || defense))return null;
  const champion=prizeChampions[craft.championKey];
  if(champion)return {...weaponsByHull[craft.hullId],...fleetWeapons[champion.weapon],id:champion.weapon};
  const weapon=defense ? {...fleetWeapons.championFreighterGun,id:'championFreighterGun',battery:defense,salvoSize:1,offset:defense[0].offset} : Object.hasOwn(weaponsByHull,craft.hullId) ? weaponsByHull[craft.hullId] : null;
  if(craft.resistanceMissiles && weapon)return {...weapons.heavyGuided,id:'heavyGuided',battery:weapon.battery,salvoSize:1,offset:weapon.offset};
  const tier=captainTiers[craft.captainTier];
  // The crew tier scales damage, both ways: green crews hit softer, elite and champion crews harder (owner 2026-11-28).
  const multiplier=tier?.weaponDamage ?? 1;
  if(!weapon || multiplier===1)return weapon;
  const upgraded={...weapon,damage:weapon.damage*multiplier};
  return upgraded.chargeSeconds ? rateAccelerator(upgraded) : upgraded;
}

const armed=craft=>Boolean(trafficWeapon(craft));

/** The weapons a ship can still fire: its main gun (unless a finite magazine is empty), loadout groups with rounds left (fallback
 *  groups only once the main magazine is empty; point defence never) and the capital rack while it has missiles. */
export function usableWeapons(craft,main=trafficWeapon(craft)) {
  const magazine=fleetFits[craft.hullId]?.mainMagazine;
  const mainEmpty=magazine!==undefined && (craft.mainAmmo ?? magazine)<1;
  const list=[];
  if(main && !mainEmpty)list.push(main);
  trafficGroups(craft).forEach((group,i)=>{
    if(group.arc==='pd' || (group.fallback && !mainEmpty) || partOut(craft,groupPart(group)))return;
    const ammo=craft.npcGroups?.[i]?.ammo ?? group.ammo;
    if(ammo===null || ammo===undefined || ammo>0)list.push(group.weapon);
  });
  const rack=fleetFits[craft.hullId]?.secondaryRack;
  if(rack && !partOut(craft,'launchers') && (craft.npcSecondaryAmmo ?? rack.magazine)>0 && fleetWeapons[rack.weapon])list.push(fleetWeapons[rack.weapon]);
  return list;
}

/** The longest range among the weapons the ship can still fire (0 when it has none). */
export const usableWeaponRange=(craft,main)=>Math.max(0,...usableWeapons(craft,main).map(weapon=>weapon.range));

// The weapon whose range an NPC closes to: its main gun while that can fire, else the longest-ranged weapon it has left.
function engagementWeapon(craft,main) {
  if(!main)return main;
  const list=usableWeapons(craft,main);
  if(!list.length || list.includes(main))return main;
  return list.reduce((best,weapon)=>weapon.range>best.range?weapon:best);
}

// Tactical movement is intentionally kept separate from weapon/damage tuning.
// The hull map is reviewable tuning: weapon envelopes supply the actual ranges.
export const npcTacticalPolicies=Object.freeze(Object.fromEntries(Object.entries(npcTactics.profiles)
  .map(([id,policy])=>[id,Object.freeze(policy)])));
const hullTactics=Object.freeze(npcTactics.hulls);
// Fast escorts that make attack runs although their tactical profile is not the fighter one (content/systems/npc-tactics.json).
const strafingHulls=new Set(npcTactics.strafingHulls ?? []);
const STRAFE_MAX_REACH=3000;

// Movement limits (speed, acceleration, turn rates) belong to the ship (npc-performance.mjs); a profile only shapes the stand-off band.
export function npcTacticalPolicy(craft,weapon=trafficWeapon(craft)) {
  const profile=npcTacticalPolicies[hullTactics[craft.hullId] ?? (weapon?'escort':'civilian')];
  if(!weapon)return profile;
  const rack=fleetFits[craft.hullId]?.secondaryRack;
  const secondary=rack && fleetWeapons[rack.weapon];
  const maxRange=Math.max(weapon.range,secondary?.range ?? 0);
  const full=weapon.fullRange ?? weapon.range*.5;
  const preferred=Math.max(profile.minimum,Math.min(profile.maximum,full+(weapon.range-full)*profile.preferred));
  return {...profile,preferred,inner:Math.max(profile.minimum,preferred-profile.band*Math.max(150,preferred)),
    outer:Math.min(weapon.range*.92,preferred+profile.band*Math.max(150,preferred)),
    pursuitRange:Math.max(2400,Math.min(12000,maxRange*profile.pursuit))};
}

export function combatPursuitRange(craft,weapon=trafficWeapon(craft)) {
  // Pursue while the pilot is within CHASE_SENSOR_FACTOR x the ship's sensor range (npc-engagement.mjs), so kiting does not end the fight.
  // Never less than the ship's longest weapon range (primary or secondary rack): a ship does not drop a pilot it can still shoot.
  const rack=fleetFits[craft.hullId]?.secondaryRack,longest=Math.max(weapon?.range ?? 0,rack?fleetWeapons[rack.weapon]?.range ?? 0:0);
  const weaponRange=Math.max(npcTacticalPolicy(craft,weapon).pursuitRange ?? 2400,weapon?chaseRange(longest):0,longest*1.1);
  const wingRange=craft.launchedComplement || craft.defendingWing?.length ? npcTactics.defendingWingPursuitRange : 0;
  return Math.max(weaponRange,wingRange);
}

export function protectedPilot(world,target) {
  if(!target?.account)return false;
  return target.docked || target.jump || target.trainingRecoverySeconds>0 || world.sites.some(site=>
    (site.kind==='port' || site.kind==='gate') && Math.hypot(site.x-target.x,site.y-target.y,site.z-target.z)<=site.radius+70);
}

export const strayHitFraction=.25;
// A deliberate attack can summon nearby ships of the victim's own navy. A
// neutral visitor, mission ship, or ship already fighting keeps its orders.
function alertNearbyFaction(world,victim,pilot){
  const faction=world.fleetWaves?.find(wave=>wave.members.includes(victim))?.faction??victim.fleetFaction??victim.faction;
  if(!['earth','narn','centauri','minbari','drazi'].includes(faction)||protectedPilot(world,pilot))return;
  const candidates=new Set([...(world.traffic??[]),...(world.ambientTraffic??[]),...activeFleetContacts(world)]);
  for(const craft of candidates){
    if(craft===victim||(craft.fleetFaction??craft.faction)!==faction||!['patrol','escort'].includes(craft.kind)||['pirate','smuggler'].includes(craft.legalRole)||craft.missionEntity||craft.bountyContract||craft.frontierRole||craft.aggressor||craft.npcTarget||craft.inTransit||craft.withdrawal||craft.retreating||craft.destroyed||craft.disabled||craft.missionHold||!trafficWeapon(craft))continue;
    if(Math.hypot(craft.x-victim.x,craft.y-victim.y,craft.z-victim.z)>3600)continue;
    Object.assign(craft,{aggressor:pilot.id,alertSeconds:28,responseDelay:.9,provokedBy:pilot.id});
  }
}
function strayHit(world,craft,pilot) {
  if(craft.aggressor===pilot.id && craft.alertSeconds)return false;
  if(!world.fleetWaves?.some(wave=>wave.members.includes(craft)))return false;
  // Only while a mission hostile is itself fighting this pilot: a pilot with no such fight who shoots a fleet ship meant to.
  const dueling=[...(world.traffic ?? []),...(world.raiders ?? []),...(world.targets ?? [])]
    .some(ship=>ship.missionEntity && ship.missionHostile && !ship.destroyed && ship.hull>0 && ship.aggressor===pilot.id);
  if(!dueling)return false;
  const full=(craft.maxHull ?? 0)+(craft.maxArmor ?? 0)+(craft.maxShield ?? 0);
  if(!(full>0))return false;
  return 1-((craft.hull ?? 0)+(craft.armor ?? 0)+(craft.shield ?? 0))/full<strayHitFraction;
}

// cause 'collision': the pilot rammed the ship (flight.mjs applyCollisionDamage); the same rules, worded for flying instead of firing.
export function reactToAttack(world,craft,pilot,dealt=0,finished=false,{cause='fire',again=false}={}) {
  if(!pilot||craft.darkContact||craft.hireOwnerId!=null)return; // Sensor returns and hired ships never retaliate.
  if(cause==='collision' && craft.fleetFaction)noteClashHit(world,pilot,craft,dealt,{collateral:true});
  notePilotAttack(world,craft,pilot,dealt);
  const bump=cause==='collision'&&accidentalBump(world,pilot,craft,finished,again);// ordinary flying into a ship: her warning, no heat, no report
  craft.lastHitTick=world.tick ?? 0;// a navy ship that attacked on sight stands down only once the pilot has stopped hitting it (npc-engagement.mjs shouldStandDown)
  if(craft.startedFightWith===pilot.id && craft.aggressor!==pilot.id){delete craft.startedFightWith;delete craft.onSightNavy;}// it dropped the fight earlier
  const missionSelfDefense=craft.missionEntity && craft.missionHostile && !craft.missionAttackGroup && dealt>0;
  // One tolerance rule for every "you attacked us" consequence (npc-engagement.mjs deliberateAttack): navy hostility and civilian heat alike.
  // A bystander caught when another ship blows up (cause 'explosion') was not attacked.
  // Bump after bump alongside a ship still adds up: a quarter of her strength is an attack, however it was dealt.
  const deliberate=cause!=='explosion'&&(!bump||again)&&deliberateAttack(world,pilot,craft,dealt,finished);
  if(deliberate&&!craft.missionEntity&&!craft.bountyContract&&!craft.frontierRole&&!['pirate','smuggler'].includes(craft.legalRole)&&['patrol','escort'].includes(craft.kind)&&fleetFits[craft.hullId]?.weapon)alertNearbyFaction(world,craft,pilot);
  if(finished){reportCivilianAssault(world,craft,pilot,deliberate);return;}// a disabled or destroyed ship reacts to nothing more
  if(!bump||deliberate)notePsiAssault(world,craft,pilot);
  reportCivilianAssault(world,craft,pilot,deliberate);
  if(craft.bountyContract)return;
  if(craft.kind==='raider' && !craft.fleetFaction && !missionSelfDefense)return;
  if(pilot.account?.missionSide && pilot.account.missionSide.faction===(craft.fleetFaction ?? craft.faction)){// flying their mission: a stray hit is forgiven, no retaliation; of a collision she still tells him
    if(bump&&!again&&!craft.silent)pilot.account.lawNotice=craft.name+': Watch where you’re flying!';
    return;
  }
  // The freighter has already broadcast its distress call and committed to the gate.
  if(world.fleetWaves?.some(wave=>wave.escapeApproach && wave.members.includes(craft)))return;
  // A stray round from a pilot who is fighting someone else (a mission hostile near a traffic lane) does not turn an ambient fleet on
  // the pilot: its wave and the patrols answer only once the pilot has taken a real share of the ship's strength.
  // The stray-hit tolerance is for neutral and friendly ships. A pirate is nobody's neutral: one hit and its group fights (owner 2026-12-19).
  const pirate=craft.legalRole==='pirate';
  const missionStray=!pirate && strayHit(world,craft,pilot);
  // A ship that opened on this pilot is still answering them after its alert timer lapsed: not a first hit, never a provocation.
  const keptFighting=craft.startedFightWith===pilot.id && craft.aggressor===pilot.id && craft.provokedBy!==pilot.id;
  const first=!keptFighting && (craft.aggressor!==pilot.id || !craft.alertSeconds);
  if(first){
    delete craft.hostileReason;// a ship that answers an attack no longer carries the reason it first spotted the pilot
    // The pilot started this exchange: the ship turning on the pilot is not "attacking first", so it never counts as self-defence.
    if(craft.aggressor!==pilot.id || !craft.alertSeconds)craft.provokedBy=pilot.id;
  }
  // One stray hit on a ship that was not fighting this pilot: a warning hail, nothing else. A second distinct hit soon after: that ship alone answers.
  let soloRetaliation=false;
  if(first && !deliberate && !missionSelfDefense && !pirate && pilot.account && !hostileNavy(world,craft)) {
    const now=world.tick ?? 0,seen=craft.strayWarning,mine=seen?.pilot===pilot.id;
    // Rounds of one burst (under STRAY_BURST_SECONDS apart) are the same stray hit: no new warning, no retaliation yet.
    // So are the bumps of a pilot who has not been clear of the ship since the first (flight-collisions.mjs).
    if(mine && ((now-seen.tick)/TICK_HZ<STRAY_BURST_SECONDS || again && (now-seen.tick)/TICK_HZ<=STRAY_RETALIATE_SECONDS))return;
    if(mine && (now-seen.tick)/TICK_HZ<=STRAY_RETALIATE_SECONDS){soloRetaliation=true;delete craft.strayWarning;}
    else {
      const hailed=mine && Number.isFinite(seen.hailTick) && (now-seen.hailTick)/TICK_HZ<STRAY_WARNING_INTERVAL_SECONDS;
      craft.strayWarning={pilot:pilot.id,tick:now,hailTick:hailed?seen.hailTick:now};
      if(!hailed&&!craft.silent)pilot.account.lawNotice=craft.name+(cause==='collision'?': Watch where you’re flying!':': Watch your fire!');
      return;
    }
  }
  craft.aggressor=pilot.id;
  craft.alertSeconds=15;
  if(first){
    craft.responseDelay=0.75;
    if(!soloRetaliation&&(!missionStray||deliberate))convoyUnderFire(world,craft,pilot,{localFactionOnly:deliberate&&['patrol','escort'].includes(craft.kind)});
  }
  if(craft.legalRole || craft.frontierRole==='smuggler' || hostileNavy(world,craft))return;
  // Local heat once per ship, when the attack first becomes deliberate (a stray first hit leaves none).
  if(!deliberate || craft.heatChargedFor===pilot.id)return;
  craft.heatChargedFor=pilot.id;
  const detected=world.sites.some(site=>site.kind==='port' && Math.hypot(site.x-craft.x,site.y-craft.y,site.z-craft.z)<1800);
  if(detected) {
    const heat=pilot.account.localHeat ??= {};
    heat[world.systemId]=(heat[world.systemId] || 0)+1;
    pilot.account.lawNotice='Port sensors recorded your attack on '+craft.name+'. Local heat '+heat[world.systemId]+'.';
  } else pilot.account.lawNotice=craft.name+' transmitted a distress call outside port sensor coverage.';
}

// The craft an NPC is fighting, searched in the same order as the concatenated lists (traffic, ambient, raiders, fleet), without building them.
function findNpcTarget(world,id){
  const same=other=>other.id===id;
  const found=world.traffic.find(same) ?? (world.ambientTraffic ?? []).find(same) ?? (world.raiders ?? []).find(same) ?? activeFleetContacts(world).find(same);
  return shroudMasked(found)?undefined:found;// no NPC keeps a masked shrouded ship as its target (mission-shroud.mjs)
}

// The other living ships fighting the same target: the wing a style can lead a pursuer to, or fly as a pack with.
function wingmates(world,craft,target){
  return everyShip(world).filter(other=>other!==craft&&!other.destroyed&&!other.disabled&&other.hull>0&&(other.npcTarget??other.aggressor)===target.id);
}

// options.strafe=false: a distress escort keeps its straight-line steering (frontier-encounters.mjs).
export function moveAlertTraffic(world,craft,dt,options={}) {
  // Warrant hunters and withdrawing encounter ships own their own movement.
  if(craft.withdrawal || craft.inTransit || craft.retreating)return false;
  if(!craft.alertSeconds && !craft.npcTarget && !craft.aggressor)return false;
  let target=craft.npcTarget ? findNpcTarget(world,craft.npcTarget) : world.pilots.get(craft.aggressor);
  if(craft.defendingWing && (!target || target.docked || target.jump || target.trainingRecoverySeconds || target.disabled)){
    target=craft.defendingWing.map(id=>world.pilots.get(id)).find(p=>p && !p.docked && !p.jump && !p.trainingRecoverySeconds && !p.disabled);
    craft.aggressor=target?.id;
  }
  craft.alertSeconds=Math.max(0,(craft.alertSeconds ?? 0)-dt);
  if(!target || target.destroyed || (target.disabled && target.frontierRole!=='freighter') || target.docked || target.jump || target.trainingRecoverySeconds || protectedPilot(world,target)) {
    craft.defendingWing=null;craft.npcTarget=null;endHabit(craft);
    craft.alertSeconds=0;craft.aggressor=null;craft.combatDisengageSeconds=0;return false;
  }
  // The mark lapsed (or was paid off) and the pilot has stopped firing: an on-sight navy attacker lets go and goes back to its route.
  if(target.account && shouldStandDown(world,craft,target)){endHabit(craft);standDown(craft);return false;}
  const dx=target.x-craft.x,dy=target.y-craft.y,dz=target.z-craft.z;
  const range=Math.max(1,Math.hypot(dx,dy,dz)),side=Math.sin(world.tick/(2*TICK_HZ)+(craft.flightCrew?.phase ?? 0));
  // Planets are solid: a pursuit line through the globe is flown round it (the steering vector only; range and aim stay on the target).
  const bodies=worldBodies(world),swing=bodies?planetDetour(craft,target,160,bodies):null;
  const sx=swing?(swing.x-craft.x)*range/Math.max(1,Math.hypot(swing.x-craft.x,swing.y-craft.y,swing.z-craft.z)):dx,
    sy=swing?(swing.y-craft.y)*range/Math.max(1,Math.hypot(swing.x-craft.x,swing.y-craft.y,swing.z-craft.z)):dy,
    sz=swing?(swing.z-craft.z)*range/Math.max(1,Math.hypot(swing.x-craft.x,swing.y-craft.y,swing.z-craft.z)):dz;
  if(craft.bountyContract&&!craft.huntWarship){
    // A bounty hunter closes at its chase throttle and circles the mark at its stand-off throttle, bounded by its own hull.
    const approach=Math.max(-.65,Math.min(1,(range-140)/100)),speed=behaviourSpeed(craft,'chase'),slow=behaviourSpeed(craft,'standoff');
    steerVelocity(craft,{x:(speed*sx*approach+slow*sz*.62)/range,y:.86*speed*sy*approach/range+6*side,z:(speed*sz*approach-slow*sx*.62)/range},dt);
    slewFacing(craft,dx,dy,dz,dt);craft.returningToRoute=true;
    return true;
  }
  const weapon=trafficWeapon(craft),engaged=Boolean(weapon);
  // Engagement range follows what the ship can still fire (owner 2026-11-28): empty missile racks mean it closes to its guns' range.
  const reach=engagementWeapon(craft,weapon),policy=npcTacticalPolicy(craft,reach);
  // Break off: below BREAK_OFF_HULL_FRACTION of its hull, or the share its style or order names (npc-maneuver.mjs), an armed ship flees to the jumpgate (npc-engagement.mjs). A disabled ship cannot;
  // mission story ships keep their authored behaviour (rank-scaled contract spawns flee in mission-scenarios.mjs).
  if(engaged && craft.hireOwnerId==null && !craft.missionEntity && !craft.bountyContract && !craft.ambush && dueToBreakOff(craft,fleeFraction(craft))){endHabit(craft);beginBreakOff(world,craft);return false;}
  // Closing: while the pilot (or opted-in mission NPC) is outside weapon range, close at the ship's own closing throttle,
  // straight in until it is inside the preferred band (a latch, so it does not stop at the edge of range).
  // Wing roles (npc-wing.mjs): the flagship holds a longer stand-off (wingStandoff) and flankers circle the other way (wingSide).
  const preferred=(options.preferred ?? policy.preferred)*(craft.wingStandoff ?? 1);
  if(engaged && (target.account || options.closeOnNpc)){
    if(range>reach.range)craft.closingGap=true;
    else if(range<=preferred)craft.closingGap=false;
  }else craft.closingGap=false;
  const closing=Boolean(craft.closingGap);
  // The original 15s alert is a grace period, not a global pursuit lease.
  // Keep an active same-system attacker engaged inside a hull/weapon-bounded
  // radius; disengage only after it remains outside that radius for 8 seconds.
  const pursuitRange=combatPursuitRange(craft,weapon);
  // A mission hostile that has traded fire with the pilot never gives up inside its system (missionEngaged, mission-scenarios.mjs): whether it
  // catches a fleeing pilot depends on its real speed.
  if(engaged && craft.aggressor && !craft.npcTarget && (range<=pursuitRange || craft.missionEngaged))craft.combatDisengageSeconds=0;
  else if(engaged && craft.aggressor && !craft.npcTarget && range>pursuitRange)
    craft.combatDisengageSeconds=(craft.combatDisengageSeconds ?? 0)+dt;
  else craft.combatDisengageSeconds=0;
  if(craft.combatDisengageSeconds>=npcTactics.disengageSeconds || (!craft.alertSeconds && !craft.npcTarget && !engaged)) {
    endHabit(craft);
    craft.defendingWing=null;craft.npcTarget=null;craft.alertSeconds=0;craft.aggressor=null;craft.combatDisengageSeconds=0;return false;
  }
  // A fast escort makes attack runs only with guns; while it can still fire long-range missiles it holds its standoff band instead.
  if(engaged && (policy.strafe || (strafingHulls.has(craft.hullId) && reach.range<=STRAFE_MAX_REACH)) && options.strafe!==false){
    // A ship ordered at a ward neither dodges nor flies its faction's style while a pilot draws it off: an escort has to beat it before the
    // ward falls (sanctuary-battle-flown, mission-engagement). An order that names a style keeps both.
    // Ships in a lane ambush (hyperspace-ambush.mjs) fly plainly too: with a style they press so closely that a pilot can't outrun them.
    const limits=npcLimits(craft),styled=craft.flightStyle||policy.strafe&&!craft.missionAttackGroup&&!craft.ambush?flightStyle(craft):undefined;
    // A style shapes the passes against a pilot. Ships fighting each other, runs at a ward and a flight round a planet keep the common loop:
    // the battles a pilot can join are balanced on it (route-clash-pacing.test.mjs).
    const style=!swing&&target.account?styled:undefined;
    // Only a ship fighting a pilot dodges: a wingman clipped by a stray shot flies on, and an old hit is forgotten.
    const slip=style?slipStep(craft,target,style,[dx/range,dy/range,dz/range],range,dt,{threat:missileThreat(world,craft),closing}):null;
    if(!style){delete craft.stung;delete craft.pair;}
    const mates=style&&(()=>wingmates(world,craft,target));
    // Two against one: the ship the pilot isn't chasing makes its runs from astern, the other runs longer (npc-wing.mjs).
    const role=style&&!closing?pairRole(craft,target,mates,dt):null,habit=style?habitOf(craft,true):null;
    const reachOut=style&&(pass=>feintReach(habit,pass)*(role==='bait'?baitExtend:1));
    strafeStep(craft,swing??(role==='tail'?asternOf(target):target),dt,{speed:closing?behaviourSpeed(craft,'closing'):Math.min(limits.speedLimit,behaviourSpeed(craft,'attackRun')*(style?.throttle??1)),turnRate:limits.yaw,accel:limits.accel,maxSpeed:limits.speedLimit,weave:captainTiers[craft.captainTier]?.weave??1,world,face:false,
      style,slip,mates,reach:reachOut});craft.returningToRoute=true;
    // While the pilot is inside weapon range the hull keeps facing it (the break-away leg only changes where the ship flies), so it never
    // turns its back on a pilot it is still shooting at. The nose turns at the ship's own limits, from where it was.
    if(range<=reach.range)slewFacing(craft,dx,dy,dz,dt,limits);
    else slewFacing(craft,craft.vx,craft.vy,craft.vz,dt,limits);
    return true;
  }// fighters and fast escorts (Vorchan, Dagkar): attack runs (npc-strafe.mjs)
  // A good frigate crew has one trick of its own against a pilot (npc-habits.mjs). A ship ordered at a ward or in a lane ambush flies plainly.
  const tricky=engaged&&target.account&&!craft.missionAttackGroup&&!craft.ambush,moving=craft.habit?.on>0||craft.habit&&craft.shieldRestartRemaining>0;
  if(!tricky)endHabit(craft);
  const trick=tricky&&(moving||!closing&&!swing)?habitStep(craft,habitOf(craft),[dx/range,dy/range,dz/range],range,dt):null;
  if(trick){
    const way=trick.way??[-dx/range,-dy/range,-dz/range],speed=behaviourSpeed(craft,'breakOff');
    steerVelocity(craft,fleetVelocity(world,craft,{x:way[0]*speed,y:way[1]*speed,z:way[2]*speed}),dt);
    slewFacing(craft,...(trick.way??[dx,dy,dz]),dt);// it backs away with its bow on the pilot, and runs past nose first
    craft.returningToRoute=true;
    return true;
  }
  const approach=engaged ? (closing ? 1 : Math.max(-.85,Math.min(1,(range-preferred)/Math.max(150,preferred*policy.band)))) : -1;
  const lateral=(engaged ? (closing ? policy.lateral*.25 : policy.lateral) : .28)*(craft.wingSide ?? 1)*(engaged ? captainTiers[craft.captainTier]?.weave??1 : 1);
  // The AI layer asks for a fraction of the ship's own maximum (npc-tactics.json throttle): the closing throttle while outside weapon range,
  // the chase throttle while still moving into the band, the stand-off throttle while holding or backing off, full break-off throttle when
  // an unarmed ship is only running. The hull's speed limit, acceleration and turn rates do the rest (npc-performance.mjs).
  let radial=!engaged ? behaviourSpeed(craft,'breakOff') : closing ? behaviourSpeed(craft,'closing') : approach>0 ? behaviourSpeed(craft,'chase') : behaviourSpeed(craft,'standoff');
  // An armed ship brakes in time to arrive inside its stand-off band instead of flying through it (a speed from which its own acceleration stops it there).
  if(engaged && approach>0)radial=Math.min(radial,brakingSpeed(npcLimits(craft).accel,range-preferred)+behaviourSpeed(craft,'standoff'));
  // Flankers dart across the target's bearing while holding range. Stagger reversals
  // by the ship's existing phase and let the drive brake and accelerate through each turn.
  const dart=engaged && policy.dart && !closing && !swing;
  const sideways=dart ? behaviourSpeed(craft,'chase')*Math.sign(Math.sin(world.tick/(2*TICK_HZ)+(craft.missionPhase??craft.flightCrew?.phase??0)))
    : !engaged ? radial : closing ? behaviourSpeed(craft,'closing') : behaviourSpeed(craft,'standoff');
  const desired={x:(radial*sx*approach+sideways*sz*lateral)/range,z:(radial*sz*approach-sideways*sx*lateral)/range,y:.86*radial*sy*approach/range+6*side};
  // A moving authored target carries its stand-off band with it; the hull still caps speed and acceleration.
  if(options.matchVelocity&&!closing){desired.x+=target.vx??0;desired.y+=target.vy??0;desired.z+=target.vz??0;}
  steerVelocity(craft,fleetVelocity(world,craft,desired),dt);
  const aim=engaged ? [dx,dy,dz] : [craft.vx,craft.vy,craft.vz];
  slewFacing(craft,aim[0],aim[1],aim[2],dt);
  craft.returningToRoute=true;
  return true;
}

// The way back to the route is flown at the route throttle of the ship's own maximum (an authored returnSpeed from a fleet script is still
// capped by the hull), turning at its own rates (npc-performance.mjs).
export function followRoute(craft,pose,dt,returnSpeed) {
  if(craft.returningToRoute || craft.rejoiningAfterContact) {
    const dx=pose.x-craft.x,dy=pose.y-craft.y,dz=pose.z-craft.z;
    const distance=Math.hypot(dx,dy,dz);
    const speed=Math.min(returnSpeed ?? behaviourSpeed(craft,'route'),npcLimits(craft).speedLimit);
    if(distance>Math.max(speed*dt,4)) {
      flyToward(craft,[pose.x,pose.y,pose.z],speed,dt,{avoidPlanet:true});
      return;
    }
    craft.returningToRoute=false;
    craft.rejoiningAfterContact=false;
  }
  Object.assign(craft,pose);
}

export {destroyShip};

export function advanceAmbientTraffic(world,dt=0) {
  // A hyperspace ambush's combat world holds only its own attackers, which hyperspace-ambush.mjs moves: no patrol, no fleets,
  // no random frontier raiders and no dark-contact spawner.
  if(world.combatSpace)return;
  expireSalvage(world);
  const ambient = world.ambientTraffic ??= [];
  const update = (id,kind,hullId,name,status,angle,radius,y,center,station) => {
    let craft = ambient.find(item => item.id===id);
    if (!craft) {
      const fit=fleetFits[hullId];
      craft = initializeTraffic({id,kind,hullId,name,status},fit?.hull,fit?.shield,fit?.armor);
      ambient.push(craft);
    }
    if(craft.disabled && craft.hull<=0) {
      craft.destroyed=true;
      craft.respawnSeconds=(craft.respawnSeconds ?? 60)-dt;
      if(craft.respawnSeconds>0)return;
      if(craft.boardingState==='captured')delete craft.reportedAttackers;
      for(const field of ['boardable','plundered','lootManifest','lootOwners','hatchBearings','prizeManifest','breachChance','boardingState','boardingMode','hijackAttempted','scuttleMs','scuttleBy'])delete craft[field];
      Object.assign(craft,{disabled:false,destroyed:false,shield:craft.maxShield,armor:craft.maxArmor,
        hull:craft.maxHull,hullScars:undefined,battleDamage:undefined,battleScars:undefined,aggressor:null,alertSeconds:0,returningToRoute:false});
      clearParts(craft);
    }
    Object.assign(craft,{name,hullId,status});
    craft.faction ??= ({starfury:'earth','psi-starfury':'earth',nial:'minbari',sentri:'centauri',frazi:'narn'})[hullId] ?? 'civilian';
    crewShip(craft,craft.faction);
    if (!craft.disabled) {
      const {x:oldX,y:oldY,z:oldZ}=craft;
      if (!moveAlertTraffic(world,craft,dt))
        followRoute(craft,station ?? {x:radius*Math.cos(angle),y,z:center+radius*Math.sin(angle),yaw:-angle,pitch:0},dt);
      if(dt>0 && Number.isFinite(oldX)) {
        craft.vx=(craft.x-oldX)/dt;craft.vy=(craft.y-oldY)/dt;craft.vz=(craft.z-oldZ)/dt;
      }
    }
  };
  if (world.systemId==='epsilon') {
    update('epsilon-patrol','patrol','starfury','EarthForce patrol','Station perimeter patrol',world.tick/PATROL_ORBIT_TICKS,350,85,220);
    const patrol=ambient.find(craft=>craft.id==='epsilon-patrol');
    patrol.motivation='Secure the approaches to Babylon 5';
    patrol.flightPlan='Patrol the station perimeter';
  }
  const valid = new Set();
  if (world.systemId==='epsilon') valid.add('epsilon-patrol');
  if(world.campaignFlight) {
    const {id,hullId,name,status}=world.campaignFlight;
    valid.add(id);
    update(id,world.campaignFlight.kind,hullId,name,status,world.tick/CAMPAIGN_ORBIT_TICKS+1.5,340,105,300,world.campaignFlight.holdStation?world.campaignFlight:undefined);
  }
  // Visiting flights come from the fleet planner; only the patrol and the campaign flight live here.
  world.ambientTraffic = ambient.filter(craft => valid.has(craft.id));
  advanceRaiders(world,dt,moveAlertTraffic);
  advanceBountyHunters(world,dt,moveAlertTraffic);
  advancePsiPursuit(world,dt,moveAlertTraffic);
  advanceDarkContact(world,dt,moveAlertTraffic);
  advanceFrontierEncounters(world,dt,moveAlertTraffic);
  advanceFleets(world,dt,moveAlertTraffic,followRoute,hullSpeedLimit);
}

// Every ship list a player can meet, in one place (traffic, ambient flights, raiders and frontier encounters, fleet battle ships, dark contacts,
// hired flights). A new kind of ship goes here so contacts, snapshots and the combat log all see it. Pure: nothing is changed or filtered.
export function everyShip(world,{wrecks=false}={}) {
  return (world.traffic || []).concat(world.ambientTraffic || [],world.raiders || [],wrecks ? fleetContactsWithWrecks(world) : activeFleetContacts(world),world.darkContacts || [],hiredContacts(world));
}
export function trafficContacts(world) {
  world.traffic.forEach(craft => initializeTraffic(craft));
  // A mission ship that has left the system (an independent ward through the gate) is no contact, though its run still reads it.
  return everyShip(world).filter(craft=>!craft.destroyed && !craft.missionDeparted);
}

export function trafficSnapshot(world,contacts=trafficContacts(world)) {
  // Ships queued beyond the local gate have no visible hull yet.
  return contacts.filter(craft=>craft.missionGateIncoming?.phase!=='waiting').map(craft=>{
    const {id,name,x,y,z,yaw,pitch,kind,status,hullId,hull,maxHull,armor,maxArmor,shield,maxShield,disabled,aggressor,alertSeconds}=craft;
    const weapon=trafficWeapon(craft);
    const {routeStatus,...fleet}=fleetMemberView(world,craft);
    // Defenders already in flight in older saves can predate their green marker.
    const missionRole=craft.missionRole??(craft.missionDefendGroup&&!craft.missionHostile&&!disabled&&
      !craft.missionRetiring&&craft.missionShipRole!=='set-piece'?'protect':undefined);
    const row={id,name,x,y,z,yaw,pitch,kind,status:disabled ? 'Disabled' : craft.bountyContract ? status : alertSeconds ?
      (kind==='raider' ? 'Attacking convoy traffic' : weapon ? 'Engaging attacker' : 'Evading fire') : routeStatus ?? status,
      ...(craft.hullScars?.length && {hullScars:craft.hullScars}),...(craft.battleDamage>0 && {battleDamage:craft.battleDamage}),aggressor,hullId,hull,maxHull,armor,maxArmor,shield,maxShield,disabled:!!disabled,
      ...(craft.bountyContract && {bountyContract:craft.bountyContract,bountyTargetId:craft.bountyTargetId,bountyHail:craft.bountyHail}),
      ...(craft.psiCorps && {psiCorps:true,psiTier:craft.psiTier,psiCop:!!craft.psiCop,psiPrincipal:!!craft.psiPrincipal}),
      ...(craft.hostileReason && aggressor && {hostileReason:craft.hostileReason}),armed:!!weapon,weaponName:weapon?.name,motivation:craft.motivation,flightPlan:craft.flightPlan,...fleet,...boardingFields(craft,undefined,world),
      ...(craft.captainTier && {captainTier:craft.captainTier,legalRole:craft.legalRole,
        hostileNavy:!!hostileNavy(world,craft),...(navyWarship(craft) && {navyShip:true}),boardingRarePercent:craft.salvageOdds?.Rare ?? captainTiers[craft.captainTier].rarePercent,boardingUniquePercent:craft.salvageOdds?.Unique ?? captainTiers[craft.captainTier].uniquePercent ?? 0}),
      ...(craft.siteAdrift && {siteAdrift:true,...(craft.siteLarge && {siteLarge:true})}),...(craft.missionEntity && craft.roll && {roll:Math.round(craft.roll*1e4)/1e4}), // a mission ship that flies banked (spawn `roll`)
      ...(craft.combatReadout && !disabled && {combatReadout:craft.combatReadout}), // what a good crew is doing right now (npc-habits.mjs)
      ...(craft.traitMarks && {traitMarks:craft.traitMarks}), // unique-traits hook: radar marks (Ivanova Watch Receiver, Choir of Nine)
      ...(craft.crippled && {crippled:true,shownHull:craft.crippledHull}),...(craft.unlit && {unlit:true}),
      ...(craft.missionCuts>0&&craft.missionAnchored&&!disabled&&{cutting:Math.min(1,Math.round((craft.missionPosted??0)/craft.missionCuts*100)/100)}), // how far it has cut into the hull it holds on to (maneuver `cuts`)
      ...(missionRole && {missionRole}),
      ...(craft.missionEntity&&kind==='raider'&&!craft.grounded&&standingDown(craft)&&{stoodDown:true}),
      ...(craft.missionEntity&&craft.invulnerable&&{storyProtected:true}),
      ...(craft.missionOpenFire&&{openFire:true}), // the pilot may fire on it: no crime (mission-effects.mjs openFire)
      ...partsView(craft), // engines, turrets and launchers of a capital ship (capital-parts.mjs)
      ...(craft.missionAction && {missionAction:craft.missionAction}), // objective verb on the target tag (Disable, Destroy, Board, Scan)
      ...(craft.missionWardState && {wardState:disabled?'disabled':craft.missionWardState}), // escort ward state for the HUD target card; a disabled ward sails nowhere
      ...(!disabled && craft.missionTow?.by && {towedBy:craft.missionTow.by}), // the pilot whose tow line it is on (ward-tow.mjs)
      ...(craft.launchSeconds>0&&{launchSeconds:craft.launchSeconds}),
      ...(craft.missionVortex && {vortex:vortexView(craft)}), // the ship's own jump point (jump-fx.mjs)
      ...((craft.missionGateArrive||craft.missionGateIncoming?.phase==='charge') && {phase:'arriving'}),
      ...(craft.missionGateRun && {phase:'departing'}),
      ...(craft.hireOwnerId!=null&&{hireOwnerId:craft.hireOwnerId,hireId:craft.hireId,
        ...(craft.inTransit&&{phase:world.pilots.get(craft.hireOwnerId)?.jump?.phase==='arriving'?'arriving':'departing'})}),
      ...(craft.frontierEventId && {frontierRole:craft.frontierRole,frontierEventId:craft.frontierEventId}),
      ...(craft.withdrawal ? {withdrawal:craft.withdrawal,phase:craft.withdrawal==='transit'?'departing':undefined} : craft.retreating && {withdrawal:'approach'})};
    return shroudRow(craft,row);// a masked shrouded ship shows as an unresolved contact (mission-shroud.mjs)
  });
}

