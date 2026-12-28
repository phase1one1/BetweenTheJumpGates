import content from '../../content/systems/hyperspace.json' with {type:'json'};
import {chanceQuiet} from './story-quiet.mjs';
import {clearInput,createWorld,stepPilotMotion,tick as tickWorld} from './flight.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {stepMissionVortex} from './jump-fx.mjs';
import {cargoValueOf} from './raider-encounters.mjs';
import {darkBase,effectiveLean,warIntensity,worldGraph} from './consequences.mjs';
import {recoveryReadySeconds} from './pilot-defeat.mjs';
import {travelAuthorized} from './location-access.mjs';
import {hunterCall} from './hyperspace-talk.mjs';
import {attackerOf,darkHull,keepWatch,rouse} from './shadow-passers.mjs';
import {releaseChannel} from './boarding.mjs';
import {settleShip,wingFlight} from './hyperspace-pull.mjs';
import {laneEffects,laneMetres,metresPerLu,newShip,shipOfPilot,travelBoost,unit} from './hyperspace-lane.mjs';

import {MILLI,advanceMember,etaSeconds,hyperSeat,milliPerSecond} from './hyperspace.mjs';

// Hyperspace ambush (Amendment A section 6 and 20.12, docs/reviews/hyperspace-h2-architecture.md section 6).
//
// ODDS. A leg is eligible when the war intensity of either end system is at least `minWar`. Once per leg, from the instance
// seed, one draw decides the outcome for the whole wing: hit when unit('ambush|seed|leg') < chance, where
//   chance = min(cap, darkBase(year) * (1 + shadow/40) * scale * cargoFactor * (1 + skipBonus * hopsSkipped)),
//   cargoFactor = clamp(cargo value / cargoDivisor, cargoMin, cargoMax),
// `shadow` is the Shadow lean of the end system with the higher war intensity, cargo value is the sum over the wing of the
// raiders' own figure (raider-encounters cargoValueOf) and hopsSkipped the largest skipsUsed in the wing. The draw is
// evaluated once, when the lead passes the warn point (a seeded 20-50 percent of the leg).
//
// TIMELINE. warn point -> alert {kind:'ambush',inSeconds} counting down warnSeconds -> contact: every lane member joins a
// temporary combat world, attackers drop onto the beam ahead -> fight -> escape / win / timeout / defeat / lost / arrival at the
// destination, then back on the lane. A beacon passed during the fight does not end it (the attackers follow).
//
// The temporary combat world uses the lane axes and a fixed origin on the beam. Ships and shots share that origin.
// Longitudinal progress comes from ship motion, including any forward current boost.
export const rules=content.ambush;
const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));
const between=(range,key)=>range[0]+(range[1]-range[0])*unit(key);
export const entryQuietSeconds=4.5;
export const escapeMetres=rules.leadLu*metresPerLu;

// --- Odds (pure) ------------------------------------------------------------------------------------------

export function ambushChance({year,shadow=0,cargoValue=0,skips=0}) {
  const cargo=clamp(cargoValue/rules.cargoDivisor,rules.cargoMin,rules.cargoMax);
  return Math.min(rules.cap,darkBase(year)*(1+shadow/40)*rules.scale*cargo*(1+rules.skipBonus*skips));
}

// The end system of a leg that sets its war intensity and Shadow lean (the start system wins ties).
export function legWar(graph,instance,leg) {
  let best=null;
  for(const id of [instance.route[leg],instance.route[leg+1]]) {
    // A system missing from the envelope must not throw inside the region tick: treat it as peaceful.
    let war=0;
    try { war=warIntensity(graph,id) ?? 0; } catch { war=0; }
    if(!best || war>best.war)best={systemId:id,war};
  }
  return best;
}

// TEST ONLY. A temporary host started with B5_TEST_FORCE_AMBUSH=raiders|centauri|shadow (apps/server/main.mjs refuses it anywhere
// else) makes every leg's roll a hit of that kind, with or without a war lane or mission graph. Null in every real world.
// 'sighting' forces the Shadow sighting (no combat) and 'none' a lane with no ambush or sighting at all (clean screenshots).
const forcedKinds=['raiders','centauri','shadow','earth','unmarked','sighting','none'];
let forcedKind=null;
export function forceAmbush(kind) {
  if(kind!==null && !forcedKinds.includes(kind))throw new Error('Unknown forced ambush kind '+kind+'.');
  forcedKind=kind;
}
// The forced kind a host may use, from its environment: null unless B5_TEST_FORCE_AMBUSH is set, and an error unless the host is
// temporary (no named save, no pilot database). startHost calls this, so a real world can never force ambushes.
export function forcedAmbushFromEnv(env) {
  const kind=env.B5_TEST_FORCE_AMBUSH || null;
  if(kind===null)return null;
  if(env.B5_DEV_SAVE!==undefined || env.B5_PILOT_DATABASE_URL!==undefined)throw new Error('B5_TEST_FORCE_AMBUSH is only for a temporary host.');
  if(!forcedKinds.includes(kind))throw new Error('B5_TEST_FORCE_AMBUSH must be raiders, centauri, shadow, earth or unmarked (or sighting, none).');
  return kind;
}
export const ambushDraw=(instance,leg)=>unit('ambush|'+instance.seed+'|'+leg);
// The warn point of a leg: a seeded 20-50 percent of the way along it, but early enough that the contact (warnSeconds later)
// still leaves minFightSeconds before the next beacon at the wing's rating (a fight now carries over beacons, so this only keeps
// the last leg's fight from being cut short by arrival). A leg too short for that warns at its start.
export function warnMilli(instance,leg,rating=1) {
  const length=instance.legs[leg].lengthMilli,perSecond=milliPerSecond(rating);
  const latest=Math.max(0,length-(rules.warnSeconds+rules.minFightSeconds)*perSecond);
  const wanted=between(rules.atFraction,'ambush-at|'+instance.seed+'|'+leg)*length;
  // Never inside the entry swing: the first leg's warning waits until the orange entry vortex behind the ship has gone (client entrySeconds
  // 2.8 plus its fade), so the warning's glare is not the entry vortex filling the screen.
  const quiet=leg===0?Math.min(length,Math.round(entryQuietSeconds*perSecond)):0;
  return instance.nodes[leg]+Math.max(quiet,Math.round(Math.min(wanted,latest)));
}

// Who attacks in a year. Raiders any year; generic Centauri warships in the Centauri years; in the Shadow years the raiders
// are in Shadow service and one scout watches (it hunts whoever fires on it, shadow-passers.mjs); President Clark's patrols in the Earth civil war (2261); ships that
// answer no call in 2262. A year in several lists picks one seeded outcome per leg.
export function ambushKind(instance,leg,year) {
  const options=[];
  if(rules.shadowYears.includes(year))options.push('shadow');else if(rules.earthYears.includes(year))options.push('earth');else if(rules.unmarkedYears.includes(year))options.push('unmarked');
  if(!rules.shadowYears.includes(year))options.push('raiders');
  if(rules.centauriYears.includes(year))options.push('centauri');
  return options[Math.floor(unit('ambush-kind|'+instance.seed+'|'+leg)*options.length)%options.length];
}

export function attackerCount(year,wing) {
  const a=rules.attackers;
  return clamp(a.base+a.perExtraMember*(wing-1)+(a.yearBonus[year] ?? 0),a.base,a.max);
}

const callsigns=['Toll Cutter','Red Pennant','Latchknife','Broken Seal','Blue Ransom','Waybill'];
export function attackerSpecs(kind,count,instance,leg,wing=1) {
  const offset=Math.floor(unit('ambush-names|'+instance.seed+'|'+leg)*callsigns.length);
  // The ships that answer no call are medium warships: one fewer of them.
  return Array.from({length:kind==='unmarked'?Math.max(1,count-1):count},(_,i)=>{
    const call=callsigns[(offset+i)%callsigns.length];
    // A wing of heavyCentauriWing or more draws one heavier generic Centauri warship (Vorchan) among the Sentri fighters.
    if(kind==='centauri' && i===0 && wing>=rules.heavyCentauriWing)return {hullId:rules.heavyCentauriHull,name:'Centauri warship '+call,faction:'centauri',crew:'centauri'};
    if(kind==='centauri')return {hullId:'sentri',name:'Centauri warship '+call,faction:'centauri',crew:'centauri'};
    if(kind==='earth')return {hullId:i===0 && wing>=rules.heavyCentauriWing?'artemis':'starfury',name:'Earthforce patrol '+call,faction:'earth',crew:'earth'};
    if(kind==='unmarked')return {hullId:'dark-ship',name:'Unresolved contact',faction:'outlaw',crew:'outlaw'};
    if(kind==='shadow')return {hullId:i===0?'salt-jackal':'starfury',name:'Shadow-pressed raider '+call,faction:'shadow',crew:'shadow'};
    return {hullId:i===0?'salt-jackal':'starfury',name:'Raider '+call,faction:'outlaw',crew:'outlaw'};
  });
}

// --- Members -------------------------------------------------------------------------------------------------

const eligible=member=>member.state==='lane' && !member.skip && !member.fight;

// Lane members of the instance: [{id,home,pilot,member}] for everyone who is held by a region world or the combat world.
function seats(region,instance) {
  const list=[];
  for(const id of instance.members) {
    const seat=hyperSeat(region,instance,id);
    if(seat)list.push({id,...seat,member:seat.pilot.hyper});
  }
  return list;
}

const gapM=(a,b)=>Math.hypot(a.u-b.u,a.v-b.v,laneMetres(a)-laneMetres(b));

// --- Trigger, warning and contact (lane side) ---------------------------------------------------------------

export function tickAmbush(region,instance,hooks,dt) {
  const ambush=instance.ambush ??= {legs:{}};
  const all=seats(region,instance).filter(seat=>eligible(seat.member));
  // Only the pilots who fly together are met: somebody at a wreck far behind goes on in peace and may fly to the fight (hyperspace-wing.mjs).
  const front=all.length && all.reduce((best,seat)=>seat.member.s>best.member.s?seat:best);
  const list=all.filter(seat=>seat===front || gapM(seat.member,front.member)<=wingFlight.fightM);
  // A thank-you hail fades.
  for(const seat of seats(region,instance))if(seat.member.hail){seat.member.hail.left-=dt;if(seat.member.hail.left<=0)delete seat.member.hail;}
  const open=Object.entries(ambush.legs).find(([,record])=>record.state==='warned' || record.state==='active');
  if(open) {
    const [leg,record]=open;
    if(record.state!=='warned')return;
    record.timer=Math.max(0,record.timer-dt);
    if(record.timer<1e-9)record.timer=0;
    for(const seat of all)seat.member.alert=list.includes(seat)?{kind:'ambush',inSeconds:record.timer}:null;
    if(record.timer>0)return;
    for(const seat of all)seat.member.alert=null;
    if(!list.length){record.state='done';return;}
    openFight(region,instance,Number(leg),record,list,hooks);
    return;
  }
  if(!list.length)return;
  const lead=front;
  const leg=lead.member.node;
  if(leg>=instance.legs.length)return;
  const record=ambush.legs[leg] ??= {state:'new'};
  if(record.state!=='new')return;
  record.atMilli ??= warnMilli(instance,leg,lead.member.rating);
  if(lead.member.s<record.atMilli)return;
  // The roll, once per leg for the whole wing.
  const graph=worldGraph(lead.home) ?? region.missionGraph;
  const war=graph && legWar(graph,instance,leg);
  const year=forcedKind ? (Number.isFinite(graph?.year) ? graph.year : ({shadow:2260,earth:2261,unmarked:2262})[forcedKind] ?? 2259) : graph?.year;
  // Lane mates fly the leg together, so it stays quiet only when every one of them is on a quiet way home.
  if(list.every(seat=>chanceQuiet(seat.home,seat.pilot))){quietLeg(instance,record,lead.member,leg,year);return;}
  if(forcedKind==='none'){Object.assign(record,{state:'done',hit:false});return;}
  if(forcedKind==='sighting'){Object.assign(record,{chance:0,draw:1,hit:false,year,state:'done'});startSighting(instance,lead.member,leg);return;}
  if(forcedKind){
    Object.assign(record,{chance:1,draw:0,hit:true,year,kind:forcedKind,state:'warned',timer:rules.warnSeconds});
    return;
  }
  if(!war || !Number.isFinite(year) || war.war<rules.minWar){quietLeg(instance,record,lead.member,leg,year);return;}
  const shadow=effectiveLean(graph,war.systemId)?.shadow ?? 0;
  const skips=Math.max(0,...seats(region,instance).map(seat=>seat.member.skipsUsed ?? 0));
  const cargoValue=list.reduce((sum,seat)=>sum+cargoValueOf(seat.pilot.account),0);
  const chance=ambushChance({year,shadow,cargoValue,skips});
  const draw=ambushDraw(instance,leg);
  Object.assign(record,{chance:Math.round(chance*1e6)/1e6,draw:Math.round(draw*1e6)/1e6,hit:draw<chance,year,kind:ambushKind(instance,leg,year)});
  if(record.hit){record.state='warned';record.timer=rules.warnSeconds;}else quietLeg(instance,record,lead.member,leg,year);
}

// --- Sightings -----------------------------------------------------------------------------------------------------
// A leg that is not ambushed may very rarely bring a Shadow vessel that flies over the pilots (hyperspace-company.mjs stepFlyover). It comes from the
// instance seed, once a trip.
export const sightingRules=rules.sighting;
function quietLeg(instance,record,member,leg,year) {
  Object.assign(record,{state:'done',hit:false});
  if(Number.isFinite(year) && rules.sighting.years.includes(year) && unit('sight|'+instance.seed+'|'+leg)<rules.sighting.chance)startSighting(instance,member,leg);
}
// Never near the end of the route, so the arrival does not cut it off.
export function startSighting(instance,member,leg) {
  if(instance.sighting || instance.sighted || member.s>instance.totalMilli-milliPerSecond(member.rating)*rules.sighting.clearSeconds)return false;
  instance.sighting={leg,side:unit('sight-side|'+instance.seed+'|'+leg)<.5?-1:1};
  return true;
}

// --- The combat world -----------------------------------------------------------------------------------------

export function createFightWorld(region,instance,homeId,hooks) {
  const world=createWorld(homeId);
  Object.assign(world,{combatSpace:true,combatInstance:instance.id,ambushId:'ambush:'+instance.id,sites:[],targets:[],traffic:[],ambientTraffic:[],
    fleetWaves:[],raiders:[],darkContacts:[],shots:[],impacts:[],
    objective:{stage:'regional',label:'Ambush on the beam',siteId:null,remaining:0,consequence:'',choice:''}});
  let draws=0;
  // Keyed by the world (ambushId gains the leg or site id after this), so two sites of one trip do not share their boarding rolls.
  world.randomPrize=()=>unit('ambush-prize|'+world.ambushId+'|'+instance.seed+'|'+(draws++));
  hooks.registerCombat?.(world);
  return world;
}

// Move the listed lane members into a fight world: the ship that was flown on the lane goes in as it is (same attitude, same velocity),
// at its lane position relative to `originM`. The member keeps its jump record until the fight ends (leaveFight puts it back).
export function moveIntoFight(world,list,originM,message) {
  for(const seat of list) {
    const {pilot,member,home}=seat;
    const z=laneMetres(member)-originM;
    if(member.follow){delete member.follow;delete member.wingLead;settleShip(member.ship);}
    member.fight={jump:pilot.jump,home:{x:pilot.x,y:pilot.y,z:pilot.z,yaw:pilot.yaw,pitch:pilot.pitch,roll:pilot.roll}};
    home.pilots.delete(pilot.id);
    pilot.jump=null;
    Object.assign(pilot,{...(member.ship ?? newShip(member.u,member.v)),x:member.u,y:member.v,z,lockTarget:null,lockProgress:0,docked:false,gateStage:null});
    member.alert=null;
    world.pilots.set(pilot.id,pilot);
    pilot.jumpMessage=message;
  }
}

function openFight(region,instance,leg,record,list,hooks) {
  const hyper=region.hyper;
  const homeId=instance.homes[list[0].id];
  const world=createFightWorld(region,instance,homeId,hooks);
  const originM=Math.max(...list.map(seat=>laneMetres(seat.member)));
  world.ambushId+=':'+leg;
  const entry=(hyper.combat ??= {})[instance.id]={world,leg,originM,kind:record.kind,year:record.year,elapsed:0,over:null,attackerIds:[],scoutId:null};
  world.flyPilot=(pilot,dt)=>flyCombatPilot(instance,entry,pilot,dt);
  moveIntoFight(world,list,originM,'Ambush on the beam. Fight through or outrun them.');
  const front=Math.max(...list.map(seat=>seat.pilot.z)),anchor=list.find(seat=>seat.pilot.z===front).pilot;
  const count=attackerCount(record.year,list.length);
  for(const [i,spec] of attackerSpecs(record.kind,count,instance,leg,list.length).entries()) {
    const fit=fleetFits[spec.hullId],side=i%2?1:-1,ring=Math.floor(i/2);
    const ship={id:'ambush-'+instance.id+'-'+i,kind:'raider',hullId:spec.hullId,name:spec.name,faction:spec.faction,ambush:true,
      motivation:record.kind==='shadow'?'Press the lane for the dark':'Seize cargo on the beam',flightPlan:'Strike the carrier on the beam',
      status:'Dropped onto the beam',
      x:anchor.x+side*rules.spawnSpreadM*(.35+.3*ring),y:anchor.y+(((i%3)-1)*55),z:front+rules.spawnAheadM+i*35,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,
      hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
      aggressor:anchor.id,alertSeconds:3600,responseDelay:rules.fireDelaySeconds+i*.4,dropAge:0};
    crewShip(ship,spec.crew);
    commissionCaptain(ship,'pirate',undefined,'standard',homeId);
    world.raiders.push(ship);entry.attackerIds.push(ship.id);
  }
  if(record.kind==='shadow') {
    const angle=unit('ambush-scout|'+instance.seed+'|'+leg)*Math.PI*2,lift=(unit('ambush-lift|'+instance.seed+'|'+leg)-.5)*600;
    const scout=darkHull({id:'ambush-scout-'+instance.id,kind:'dark-contact',darkContact:true,ambushScout:true,name:'Unidentified contact',
      status:'Unidentified contact',angle,lift,age:0,x:0,y:0,z:0,yaw:0,pitch:0,vx:0,vy:0,vz:0},'scout');
    keepWatch(scout,anchor,rules.scoutRangeM,0);
    world.darkContacts.push(scout);entry.scoutId=scout.id;
  }
  record.state='active';
  hunterCall(region,instance,record,list);
}

export function flyCombatPilot(instance,entry,pilot,dt) {
  const member=pilot.hyper;
  stepPilotMotion(pilot,dt,travelBoost(instance,member,entry.originM+pilot.z,pilot.x,pilot.y));
}

const liveAttackers=entry=>entry.world.raiders.filter(ship=>ship.ambush && !ship.destroyed && !ship.disabled && ship.hull>0);
const flying=pilot=>!pilot.disabled && !pilot.trainingRecoverySeconds && pilot.hull>0;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Once per instance tick, before the members step: steer the attackers, hold the scout, run the world, decide whether the fight is over.
export function tickFight(region,instance,dt) {
  const entry=region.hyper?.combat?.[instance.id];
  if(!entry)return;
  const world=entry.world,pilots=[...world.pilots.values()].sort((a,b)=>a.id<b.id?-1:1);
  entry.elapsed+=dt;
  const targets=pilots.filter(flying);
  for(const ship of entry.world.raiders) {
    if(!ship.ambush || ship.destroyed || ship.disabled)continue;
    ship.dropAge+=dt;
    // A ship that opens its own jump point is held there until it has come through (jump-fx.mjs).
    if(ship.missionVortex && stepMissionVortex(ship,dt))continue;
    const target=targets.reduce((best,p)=>!best || dist(ship,p)<dist(ship,best)?p:best,null);
    if(!target){ship.aggressor=null;continue;}
    // The ordinary NPC mover, exactly as in normal space (owner 2026-12-05: hyperspace follows normal combat rules): the hull's own speed,
    // turn rates and attack runs. missionEngaged keeps an attacker on its target however far the pilot runs, like a mission hostile.
    ship.npcTarget=null;
    ship.aggressor=target.id;ship.alertSeconds=Math.max(ship.alertSeconds,15);ship.status='Attacking convoy traffic';ship.missionEngaged=true;
    moveAlertTraffic(world,ship,dt);
  }
  const scout=world.darkContacts.find(item=>item.id===entry.scoutId);
  if(scout && !scout.destroyed && pilots.length) {
    const attacker=attackerOf(scout,targets);
    // Fired on, it joins the attackers.
    if(attacker){rouse(scout,attacker);scout.dropAge=0;world.darkContacts=world.darkContacts.filter(item=>item!==scout);world.raiders.push(scout);}
    else keepWatch(scout,(targets[0] ?? pilots[0]),rules.scoutRangeM,dt);
  }
  tickWorld(world,dt);
  // A loot site has no end of its own: the pilot leaves it (stepFight).
  if(!entry.over && !entry.site) {
    if(!liveAttackers(entry).length)entry.over='won';
    else if(entry.elapsed>=rules.maxSeconds)entry.over='timeout';
  }
}

// --- One member in a fight ---------------------------------------------------------------------------------------

// Lane view numbers for one pilot in a fight: lead over the nearest attacker.
export function fightRange(entry,pilot) {
  const near=liveAttackers(entry).reduce((best,ship)=>!best || dist(ship,pilot)<dist(best,pilot)?ship:best,null);
  return near?{leadM:pilot.z-near.z,nearestM:dist(near,pilot),nearestId:near.id}:null;
}

// Step a member that is in the combat world. Call after tickFight. Returns {outcome,events,shieldDrain}; outcome is null
// while the fight goes on, else one of 'defeated','arrived','lost','won','timeout','escaped'. events are the node events (customs) of
// the beacons passed during the fight, to run now that the pilot is back on the lane.
// A pilot whose normal defeat sequence has run its course (in a fight world or in the lane world).
export const isDefeated=pilot=>pilot.trainingRecoverySeconds>0 && pilot.trainingRecoverySeconds<=recoveryReadySeconds+1e-9;

export function stepFight(region,instance,seat,dt) {
  const {pilot,member}=seat,entry=region.hyper.combat[instance.id],f=member.fight;
  if(isDefeated(pilot))return {outcome:'defeated',events:[],shieldDrain:0};
  const positionM=entry.originM+pilot.z;
  member.u=pilot.x;member.v=pilot.y;member.du=pilot.vx;member.dv=pilot.vy;
  member.alongVelocity=(positionM-laneMetres(member))/dt;
  const result=laneEffects(instance,member,dt,!f.passing,positionM,pilot.tickInput);
  const events=advanceMember(instance,member,positionM);
  f.jump.remaining=etaSeconds(instance,member);
  const shieldDrain=result.shieldDrain;
  // Passing a beacon does not end the fight (the attackers follow). The node events (customs) are held and run, in order, when
  // the pilot is back on the lane, whatever ends the fight; reaching the exit ends it on arrival.
  (f.pending ??= []).push(...events.filter(event=>event.type==='node'));
  const finish=outcome=>{const held=f.pending;f.pending=[];return {outcome,events:outcome==='defeated'?[]:[...held,...events.filter(event=>event.type==='exit')],shieldDrain};};
  if(entry.over)return finish(entry.over);
  // Flying clear of a loot site puts the pilot back on the lane at the same lane position.
  if(entry.site && Math.hypot(pilot.x-entry.site.x,pilot.y-entry.site.y,pilot.z-entry.site.z)>=entry.site.leaveM)return finish('left');
  if(events.some(event=>event.type==='exit'))return finish('arrived');
  const range=fightRange(entry,pilot);
  if(!entry.site && range && range.leadM>=escapeMetres)return finish('escaped');
  return {outcome:null,events:[],shieldDrain};
}

const messages={
  arrived:'The beam ends here. The attackers fall away at the gate.',
  escaped:'Broke contact. The attackers fall behind on the beam.',
  won:'The attackers are finished. Back on the beam.',
  timeout:'The attackers broke off. Back on the beam.',
  left:'Clear of the site. Back on the beam.',
  lost:'',
  saved:'',
};

// Put a fighter back on the lane, in its home world, at the lane progress made. Not used for the dead (see defeatFight).
export function leaveFight(region,instance,seat,reason) {
  const {pilot,member,home}=seat,entry=region.hyper.combat[instance.id],f=member.fight;
  const world=entry.world;
  clearInput(world,pilot.id);
  world.pilots.delete(pilot.id);
  member.ship={...shipOfPilot(pilot),z:laneMetres(member)};
  Object.assign(member,{u:pilot.x,v:pilot.y,du:pilot.vx,dv:pilot.vy,alert:null});
  Object.assign(pilot,f.home,{vx:0,vy:0,vz:0,speed:0,throttle:0,lockTarget:null,lockProgress:0,yawCommand:0,pitchCommand:0,rollVelocity:0,spin:undefined});
  pilot.jump=f.jump;
  delete member.fight;
  home.pilots.set(pilot.id,pilot);
  if(messages[reason])pilot.jumpMessage=messages[reason];
  return pilot;
}

// Where a destroyed pilot comes back, in order of preference: the last system the pilot actually departed from (the trip
// origin, or the last beacon passed, counting those whose customs are still held in the fight; a system a hop skip ran past
// was never visited), then the route system nearest the progress made. The caller takes the first one that exists and that the
// pilot is authorised for, else the home system.
export function recoveryCandidates(instance,member) {
  const visited=new Set([...(member.passed ?? []),...(member.fight?.pending ?? []).map(event=>instance.route[event.index])]);
  let last=Math.min(member.node,instance.route.length-1);
  while(last>0 && !visited.has(instance.route[last]))last--;
  let nearest=0;
  instance.nodes.forEach((milli,index)=>{if(Math.abs(milli-member.s)<Math.abs(instance.nodes[nearest]-member.s))nearest=index;});
  return [...new Set([last,nearest])];
}

// A pilot who was destroyed in the fight: once the normal defeat sequence has run its course the transit ends and the pilot
// is put at the gate of the last system departed from (see recoveryCandidates), still in the recovery state, so the normal flow (confirm, dock at the
// nearest port there, deductible) takes over.
export function defeatFight(region,instance,seat,hooks) {
  const {pilot,member,home}=seat;
  region.hyper.combat?.[instance.id]?.world.pilots.delete(pilot.id);
  let place=null;
  for(const index of recoveryCandidates(instance,member)) {
    const candidate=region.get(instance.route[index]);
    if(candidate && travelAuthorized(region.missionGraph,pilot.account,candidate.permit)){place=candidate;break;}
  }
  if(!place)place=home;
  if(place!==home)home?.pilots.delete(pilot.id);// a pilot defeated on the lane is still held by its home world
  place.pilots.set(pilot.id,pilot);
  Object.assign(pilot,gatePoint(place.gate,0,0,-650),{yaw:gateYaw(place.gate,Math.PI),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,course:null,gateStage:null,
    lockTarget:null,lockProgress:0,jump:null,trainingRecoverySeconds:recoveryReadySeconds,jumpMessage:'Your ship was destroyed on the beam near '+(hooks.systemNames?.[place.systemId] ?? place.name ?? place.systemId)+'.'});
  delete pilot.hyper;
  return place;
}

// Close the fight when nobody is left in the combat world (or the instance is gone): the scout withdraws, the world is dropped. Ships that were
// disabled and not yet boarded stay behind on the lane (hyperspace-lane-world.mjs takes them in), so the pilots who won can still board them.
export function finishFight(region,instance) {
  const entry=region.hyper?.combat?.[instance.id];
  if(!entry || entry.world.pilots.size)return false;
  const scout=entry.world.darkContacts.find(item=>item.id===entry.scoutId);
  if(scout){scout.destroyed=true;scout.withdrew=true;}
  for(const ship of entry.world.traffic) {
    if(!ship.disabled || !ship.boardable || ship.destroyed || !(ship.hull>0) || !['disabled','repelled','boarding'].includes(ship.boardingState))continue;
    if(ship.boardingState==='boarding')releaseChannel(ship);
    ship.z+=entry.originM;
    (instance.leftPrizes ??= []).push(ship);
  }
  delete region.hyper.combat[instance.id];
  const record=instance.ambush?.legs?.[entry.leg];
  if(record)record.state='done';
  return true;
}

// The loot site this pilot is flying in: the site's kind and name, the pilot's distance from its centre and the distance at which the pilot is back on the lane.
export function siteView(entry,pilot) {
  const site=entry.site;
  return {kind:site.kind,name:site.name,distanceM:Math.round(Math.hypot(pilot.x-site.x,pilot.y-site.y,pilot.z-site.z)),leaveM:site.leaveM,guarded:liveAttackers(entry).length>0};
}

// --- View -------------------------------------------------------------------------------------------------------

export function combatView(region,pilot) {
  const member=pilot?.hyper,instance=region.hyper?.instances?.[member?.instance];
  const idle={active:false,worldId:null,attackers:0,escapeLu:rules.leadLu,leadLu:null,nearestM:null,elapsed:0,timeLeft:0,kind:null,scout:false,originLu:null,site:null};
  const entry=instance && region.hyper.combat?.[instance.id];
  if(!entry || !member.fight)return idle;
  const range=fightRange(entry,pilot),attackers=liveAttackers(entry);
  return {active:true,worldId:entry.world.ambushId,attackers:attackers.length,escapeLu:rules.leadLu,
    leadLu:range?Math.round(range.leadM/metresPerLu*1000)/1000:null,nearestM:range?Math.round(range.nearestM):null,
    elapsed:Math.round(entry.elapsed*10)/10,timeLeft:Math.max(0,Math.ceil(rules.maxSeconds-entry.elapsed)),kind:entry.kind,
    scout:!!entry.scoutId,nearestId:range?.nearestId ?? null,
    site:entry.site?siteView(entry,pilot):null,
    originLu:entry.originM/metresPerLu};
}
