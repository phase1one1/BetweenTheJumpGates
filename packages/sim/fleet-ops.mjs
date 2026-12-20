// Standing station patrols and staged faction clashes. They are waves in `world.fleetWaves` like any other fleet (so they persist with
// the save and share the traffic snapshot), flagged `standing`: they do not run the gate script, they loop around the station
// (patrols) or fight where a clash was staged. Both use the same formations and the same cruise / engaged / reforming stance
// machine as travelling fleets. This module is imported by faction-fleet.mjs and shares its tables through fleet-roster.mjs, so there is no import
// cycle: nothing here touches an import at load time, only inside functions.
import {stationOrigin} from './station-bodies.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {systemBodies} from './system-bodies.mjs';
import {gateExitDistance} from './jump-timing.mjs';
import {gateDir,gatePoint,gateYaw} from './gate-frame.mjs';
import {crewShip,trafficSeed as hash} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {formationWidth,cruiseMotion,hullRadius} from './formations.mjs';
import {fleetWaypoint} from './fleet-clearance.mjs';
import {stepStance} from './fleet-stance.mjs';
import {clashPairs,neutralSystems,opposingFactions} from './faction-war.mjs';
import {resolveSystemAuthority,occupationAuthorities} from './system-authority.mjs';
import {shipBudgetFor,trafficProfile} from './traffic-profile.mjs';
import {charterRandom,factionNames,fleetFits,fleetWeapons,member,navyHull,npcShipCount,slotFor,weighted} from './fleet-roster.mjs';
import {acquirePilotTarget} from './npc-engagement.mjs';
import {patrolOrder,patrolPose} from './patrol-response.mjs';
import {behaviourSpeed} from './npc-performance.mjs';
import {stepMissionVortex} from './jump-fx.mjs';
import {encounterPositionClear,encounterRouteClear,liveMissionTraffic,pendingAuthoredFleetEncounter} from './encounter-locations.mjs';
import {cancelRouteRadio,clashKey,closeRouteRadio,hailClash,takeClashCredits} from './clash-aid.mjs';
import {settleFleetEncounter} from './encounter-outcomes.mjs';
import {worldRegions} from './world-region.mjs';
import {recordBattleReport} from './battle-aftermath.mjs';
import {noteBattleEnd} from './battle-bulletins.mjs';
import {simNow} from './sim-random.mjs';
import {battleSceneEligible,battleTheatre} from './battle-theatres.mjs';
import {routeScene,selectRouteClashPairs} from './route-clashes.mjs';
import {distantBattlePlacement,routeBattleApproach,routeBattlePlacements,routeBattleSpaceClear,routeContactRange} from './route-battle-space.mjs';
import {advanceRouteChatter,closeRouteChatter} from './route-chatter.mjs';
import {travelAuthorized} from './location-access.mjs';
import {advanceRouteReserves,clearRouteFleet,commitRouteFleet,isCommittedRouteFleet,prepareRouteFleet,routeClashScale,routeFleetDisengaged,routeFleetDuration,routeFleetHeadroom,routeFleetOpening,routeFleetOutcome,routeFleetReserve,routeReserveApproach} from './route-battle-fleet.mjs';
import {beginRouteMuster,releaseRouteMusterOnContact,releaseWorldBattleIntercepts,routeBattleReserved,routeMusterActive,routeMusterSeconds} from './route-battle-state.mjs';

const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const armed=craft=>!!fleetFits[craft.hullId]?.weapon;
const alive=craft=>!craft.destroyed && !craft.disabled && !(craft.hull<=0);
const flyingPilots=world=>[...world.pilots.values()].filter(p=>!p.docked && !p.jump && !p.disabled && !p.trainingRecoverySeconds);
const capitalHulls=faction=>{
  const role=trafficRules.navies[faction]?.capital;
  return typeof role==='string'?[role]:Object.keys(role ?? {});
};
export const isCapitalHull=(faction,hullId)=>capitalHulls(faction).includes(hullId);

export function anchorOf(world){
  const port=world.sites.find(site=>site.kind==='port' && !site.surface) ?? world.gate;
  return stationOrigin(port,port.id==='station');
}

// A hostile is in range when any living armed member has a target (a faction enemy or a pilot who fired on it).
export function waveContact(world,wave){
  return wave.members.some(craft=>alive(craft) && armed(craft) && !craft.inTransit && (craft.npcTarget || craft.aggressor));
}

export function loiter(craft,dt){
  const before={x:craft.x,y:craft.y,z:craft.z},speed=10*shipSpeedScale;
  craft.yaw+=.1*dt;craft.pitch=0;
  craft.x+=Math.sin(craft.yaw)*speed*dt;craft.z+=Math.cos(craft.yaw)*speed*dt;
  if(dt>0)Object.assign(craft,{vx:(craft.x-before.x)/dt,vy:0,vz:(craft.z-before.z)/dt});
  craft.returningToRoute=true;
}

// ---------- standing patrols ----------
function patrolSpecs(world){
  const id=world.systemId,authority=resolveSystemAuthority(id,{year:world.campaignYear, belligerents:world.belligerents});
  const culture=authority.nativeCulture,cfg=trafficRules.patrols,specs=[];
  const occupation=authority.occupation;
  const security=cfg.security[id];
  if(security && (!occupation || security.navy!==culture))specs.push({id:'patrol-'+id+'-security',faction:security.navy,capital:!!security.capital,escorts:security.escorts,security:true,visitor:security.visitor});
  else if(!occupation && cfg.factionCultures.includes(culture)){
    const {waves,escorts}=trafficProfile(id).patrol;
    for(let k=0;k<waves;k++)specs.push({id:'patrol-'+id+'-'+k,faction:culture,capital:true,escorts});
  }
  if(occupation)specs.push({id:'patrol-occupation-'+id,faction:authority.authorityFaction,capital:true,escorts:[2,2],occupation:true});
  return specs;
}

function retireUnauthorizedPatrolRoutes(world){
  const authority=resolveSystemAuthority(world.systemId,{year:world.campaignYear,belligerents:world.belligerents});
  for(const wave of world.fleetWaves ?? []){
    if(wave.standing || wave.clashId!==undefined || !wave.id.startsWith('fleet-') || wave.contractId!=='patrol' || wave.itinerary ||
      wave.faction==='civilian' || wave.faction==='outlaw' || !trafficRules.navies[wave.faction] || wave.faction===authority.authorityFaction ||
      (!authority.occupation && !occupationAuthorities(world.systemId).includes(wave.faction)))continue;
    // A generated navy patrol already in this occupied system may finish its current leg, but it does not receive another route.
    wave.retireAfter=Math.min(wave.retireAfter ?? (wave.crossings ?? 0),wave.crossings ?? 0);
  }
}

const guardRoles={fighter:60,frigate:40};
function createStandingWave(world,spec,index){
  const random=charterRandom(spec.id),hulls=[];
  if(spec.capital)hulls.push(navyHull(spec.faction,'capital',random,world.campaignYear));
  const [low,high]=spec.escorts,count=low+Math.floor(random()*(high-low+1));
  for(let i=0;i<Math.max(spec.capital?1:0,count);i++)hulls.push(navyHull(spec.faction,i===0 && !spec.capital?'fighter':weighted(guardRoles,random),random,world.campaignYear));
  const seed=hash(spec.id);
  const wave={id:spec.id,faction:spec.faction,contractId:'patrol',standing:true,security:!!spec.security,occupation:!!spec.occupation,
    lane:-1,crossings:0,originSystemId:null,destinationSystemId:null,gateRevision:3,seconds:0,clock:0,
    orbit:{phase:(seed%628)/100,dir:seed%2?-1:1,radius:trafficRules.patrols.orbit.radius+index*260+seed%120,
      height:trafficRules.patrols.orbit.height+index*190,speed:trafficRules.patrols.orbit.speed*shipSpeedScale},
    respawn:[],visitor:spec.visitor && {...spec.visitor,next:spec.visitor.everySeconds*(.3+random()*.4),count:0},
    members:hulls.map((hullId,i)=>member(spec.id+'-'+i,hullId,(factionNames[spec.faction] ?? 'Independent')+' '+fleetFits[hullId].name))};
  const width=formationWidth(Array.from({length:wave.members.length},(_,i)=>{const s=slotFor(wave,i);return {x:s.cruiseX,t:s.cruiseT};}));
  wave.orbit.radius=Math.max(wave.orbit.radius,width+700);
  wave.members.forEach((craft,i)=>{craft.fleetFaction=spec.faction;placeStanding(world,wave,craft,i,0);});
  return wave;
}

export function ensureStandingPatrols(world){
  if(!world.fleetWaves || !world.gate)return;
  retireUnauthorizedPatrolRoutes(world);
  const specs=patrolSpecs(world),wanted=new Set(specs.map(spec=>spec.id));
  for(const wave of world.fleetWaves){
    if(!wave.standing || wave.clashId!==undefined || !wave.id.startsWith('patrol-') || wanted.has(wave.patrolSpecId??wave.id))continue;
    wave.retired=true;
    for(const craft of wave.members)if(alive(craft) && !craft.withdrawal){craft.withdrawal='approach';craft.gateOffset=0;}
  }
  world.fleetWaves=world.fleetWaves.filter(wave=>!wave.retired || wave.members.some(craft=>!craft.destroyed));
  let index=0;
  for(const spec of specs){
    if(!world.fleetWaves.some(wave=>!wave.retired && (wave.patrolSpecId??wave.id)===spec.id)){
      let id=spec.id,n=0;
      while(world.fleetWaves.some(wave=>wave.id===id))id=spec.id+'-replacement-'+(++n);
      const wave=createStandingWave(world,{...spec,id},index);
      if(!battleTheatre(world)||wave.members.length<=clashSlots(world,true)){
        wave.patrolSpecId=spec.id;world.fleetWaves.push(wave);
      }
    }
    index++;
  }
}

function orbitBase(world,wave,time){
  const anchor=anchorOf(world),{radius,height,dir,phase,speed}=wave.orbit,angle=phase+dir*speed/radius*time;
  return {x:anchor.x+radius*Math.cos(angle),y:anchor.y+height,z:anchor.z+radius*Math.sin(angle),yaw:Math.atan2(-dir*Math.sin(angle),dir*Math.cos(angle))};
}
function standingPose(world,wave,craft,i,time){
  const base=orbitBase(world,wave,time),slot=slotFor(wave,i),leader=i===0,esc=leader?0:1;
  const phase=(craft.flightCrew?.phase ?? hash(craft.id)%997*.013)+time*.11,motion=cruiseMotion(slot.motion,time,slot.cruiseX,slot.gateX);
  const lateral=slot.cruiseX+esc*motion.x,trail=(slot.cruiseT ?? 0)+esc*motion.t;
  const c=Math.cos(base.yaw),s=Math.sin(base.yaw);
  return {x:base.x+lateral*c+trail*s,y:base.y+(slot.cruiseY ?? 0)+esc*motion.y,z:base.z-lateral*s+trail*c,
    yaw:base.yaw+esc*.09*Math.cos(phase),pitch:esc*.035*Math.sin(phase)};
}
function placeStanding(world,wave,craft,i,time){
  Object.assign(craft,standingPose(world,wave,craft,i,time),{vx:0,vy:0,vz:0});
}

function gateExit(world){return {...gatePoint(world.gate,0,0,-gateExitDistance),yaw:gateYaw(world.gate,Math.PI),pitch:0};}

// A retreat keeps clear of port and station protection: when the straight leg to the gate crosses a site's
// protection sphere, the ship aims at a waypoint just outside it, on the side it is already on. Stateless, so it
// is re-planned every tick and stays deterministic.
export const retreatClearance=170,retreatDetour=230;
export function retreatAim(world,from,goal){
  let aim=goal,best=Infinity;
  const dx=goal.x-from.x,dy=goal.y-from.y,dz=goal.z-from.z,len2=dx*dx+dy*dy+dz*dz;
  if(!(len2>1))return goal;
  for(const site of world.sites ?? []){
    if(site.kind!=='port' && site.kind!=='station')continue;
    const guard=(site.radius??0)+retreatClearance;
    const t=Math.max(0,Math.min(1,((site.x-from.x)*dx+(site.y-from.y)*dy+(site.z-from.z)*dz)/len2));
    let ox=from.x+dx*t-site.x,oy=from.y+dy*t-site.y,oz=from.z+dz*t-site.z;
    const gap=Math.hypot(ox,oy,oz);
    if(gap>=guard)continue;
    const near=Math.hypot(from.x-site.x,from.y-site.y,from.z-site.z);
    if(near>=best)continue;
    if(gap<1){ox=-dz;oy=0;oz=dx;}
    const m=Math.hypot(ox,oy,oz)||1,r=(site.radius??0)+retreatDetour;
    best=near;aim={x:site.x+ox/m*r,y:site.y+oy/m*r,z:site.z+oz/m*r,yaw:goal.yaw,pitch:goal.pitch};
  }
  return aim;
}

// Fly a ship to the gate mouth and report whether it has arrived (it is then removed from the world).
export function retreat(world,craft,dt,followRoute){
  const before={x:craft.x,y:craft.y,z:craft.z},gate={...gatePoint(world.gate,0,0,-340),yaw:gateYaw(world.gate,0),pitch:0};
  const waypoint=fleetWaypoint(world,craft,retreatAim(world,before,gate));
  const target=waypoint.avoiding?{x:waypoint.x,y:waypoint.y,z:waypoint.z,yaw:craft.yaw,pitch:craft.pitch}:waypoint;
  craft.returningToRoute=true;craft.npcTarget=null;craft.aggressor=null;craft.alertSeconds=0;
  followRoute(craft,target,dt,105*shipSpeedScale);
  if(dt>0)Object.assign(craft,{vx:(craft.x-before.x)/dt,vy:(craft.y-before.y)/dt,vz:(craft.z-before.z)/dt});
  // Reaching a detour waypoint is not leaving: the next tick re-plans from there.
  if(target!==gate && !craft.returningToRoute){craft.returningToRoute=true;return false;}
  return !craft.returningToRoute;
}

function queueRespawns(wave){
  const cfg=trafficRules.patrols.respawnSeconds;
  wave.members.forEach((craft,i)=>{
    if(craft.destroyed && !craft.queued && !craft.visitorOf && !craft.launchedComplement && !craft.departed && wave.clashId===undefined){
      craft.queued=true;
      wave.respawn.push({index:i,hullId:craft.hullId,name:craft.name,at:wave.clock+(isCapitalHull(wave.faction,craft.hullId)?cfg.capital:cfg.escort),n:0});
    }
  });
}
function runRespawns(world,wave){
  for(const entry of [...wave.respawn]){
    if(wave.clock<entry.at)continue;
    const exit=gateExit(world);
    if(clashSlots(world,!!battleTheatre(world))<=0 || flyingPilots(world).some(pilot=>sep(pilot,exit)<1500)){entry.at=wave.clock+10;continue;}
    entry.n++;
    const craft=member(wave.id+'-'+entry.index+'-r'+(wave.respawned=(wave.respawned ?? 0)+1),entry.hullId,entry.name);
    const inward=gateDir(world.gate,0,0,-gateExitDistance/10);
    Object.assign(craft,exit,{vx:inward.x,vy:inward.y,vz:inward.z,returningToRoute:true,fleetFaction:wave.faction});
    wave.members[entry.index]=craft;
    wave.respawn.splice(wave.respawn.indexOf(entry),1);
  }
}
function runVisitor(world,wave,dt,followRoute){
  const visitor=wave.visitor;
  if(!visitor)return;
  const here=wave.members.find(craft=>craft.visitorOf===wave.id && !craft.destroyed);
  if(!here){
    if(wave.clock<visitor.next)return;
    visitor.next=wave.clock+visitor.everySeconds;visitor.count++;
    const roll=(hash(wave.id+'|visit|'+visitor.count)%1000)/1000;
    if(roll>=visitor.chance || clashSlots(world,!!battleTheatre(world))<=0)return;
    const craft=member(wave.id+'-visitor-'+visitor.count,visitor.hullId,(factionNames[wave.faction] ?? 'Independent')+' '+fleetFits[visitor.hullId].name);
    Object.assign(craft,gateExit(world),{visitorOf:wave.id,visitorUntil:wave.clock+visitor.staySeconds,returningToRoute:true,fleetFaction:wave.faction});
    wave.members.push(craft);
  }else if(wave.clock>=here.visitorUntil && !here.npcTarget && !here.aggressor)here.retreating=true;
}

export function advanceStandingWave(world,wave,dt,{moveAlertTraffic,followRoute,handled}){
  wave.clock=(wave.clock ?? 0)+dt;
  const clash=wave.clashId!==undefined;
  if(!clash && !wave.retired){
    queueRespawns(wave);
    runRespawns(world,wave);
    runVisitor(world,wave,dt,followRoute);
  }
  // A disabled hull that nobody boards is eventually towed away so the slot refills.
  for(const craft of wave.members){
    if(craft.disabled && !craft.destroyed){
      craft.disabledAt??=wave.clock;
      if(wave.clock-craft.disabledAt>trafficRules.patrols.disabledLingerSeconds && !flyingPilots(world).some(pilot=>sep(pilot,craft)<2000)){craft.destroyed=true;craft.hull=0;}
    }
  }
  const living=wave.members.filter(alive);
  const stance=stepStance(wave,dt,{contact:waveContact(world,wave),formed:living.every(craft=>!craft.returningToRoute)});
  if(stance==='reforming' && !wave.reformEq){
    wave.reformEq=true;
    const delay=Math.max(0,...living.filter(armed).map(craft=>craft.routeDelay ?? 0));
    for(const craft of living)if(armed(craft))craft.routeDelay=delay;
  }else if(stance==='engaged')wave.reformEq=false;
  for(const [i,craft] of wave.members.entries()){
    if(craft.destroyed || craft.disabled || craft.withdrawal || handled&&handled.has(craft))continue;
    craft.fleetFaction=wave.faction;
    crewShip(craft,wave.faction);
    if(!craft.captainTier)commissionCaptain(craft,wave.faction==='outlaw'?'pirate':'civilian',charterRandom(craft.id),undefined,world.systemId);
    if(craft.missionVortex&&stepMissionVortex(craft,dt))continue;
    // A convoy runs for the gate under cover. Unlike a retiring warship
    // it remains a valid target until it reaches protected space.
    if(craft.retreating || clash&&craft.kind==='freighter'){
      if(retreat(world,craft,dt,followRoute)){craft.destroyed=true;craft.hull=0;craft.departed=true;}
      continue;
    }
    const before={x:craft.x,y:craft.y,z:craft.z};
    // A patrol that sees a pilot on the other side of its war inside sensor range attacks (npc-engagement.mjs).
    if(armed(craft) && !clash)acquirePilotTarget(world,craft,fleetWeapons[fleetFits[craft.hullId].weapon].range,{stationPatrol:true,
      wing:living.filter(mate=>armed(mate) && !mate.inTransit && !mate.missionVortex && !(handled&&handled.has(mate)))});
    const order=patrolOrder(world,craft);
    const reserveApproach=routeReserveApproach(craft);
    let engaged=moveAlertTraffic(world,craft,dt,order?.foe||clash&&isCommittedRouteFleet(world)?{closeOnNpc:true}:undefined);
    if(!engaged&&reserveApproach){
      craft.returningToRoute=true;
      followRoute(craft,reserveApproach,dt,behaviourSpeed(craft,'closing'));
      if(dt>0)Object.assign(craft,{vx:(craft.x-before.x)/dt,vy:(craft.y-before.y)/dt,vz:(craft.z-before.z)/dt});
      engaged=true;
    }
    if(!engaged && order && !order.foe){
      craft.returningToRoute=true;
      followRoute(craft,patrolPose(order),dt,order.job?behaviourSpeed(craft,'closing'):undefined);
      // Always fly back to the orbit, even when the last follow step arrived exactly on station.
      craft.returningToRoute=true;
      if(dt>0)Object.assign(craft,{vx:(craft.x-before.x)/dt,vy:(craft.y-before.y)/dt,vz:(craft.z-before.z)/dt});
      engaged=true;
    }
    if(!engaged && stance==='engaged' && armed(craft)){loiter(craft,dt);engaged=true;}
    if(!engaged && !clash){
      const time=wave.clock-(craft.routeDelay ?? 0);
      followRoute(craft,standingPose(world,wave,craft,i,time),dt,105*shipSpeedScale);
      if(dt>0)Object.assign(craft,{vx:(craft.x-before.x)/dt,vy:(craft.y-before.y)/dt,vz:(craft.z-before.z)/dt});
    }
    if(engaged || craft.returningToRoute)craft.routeDelay=(craft.routeDelay ?? 0)+dt;
    // Patrol hulls mend slowly while the group is not fighting.
    if(stance==='cruise' && !clash && dt>0){
      craft.hull=Math.min(craft.maxHull,craft.hull+craft.maxHull*.002*dt);craft.armor=Math.min(craft.maxArmor,craft.armor+craft.maxArmor*.002*dt);
    }
  }
  if(wave.members.some(craft=>craft.visitorOf && craft.destroyed))wave.members=wave.members.filter(craft=>!(craft.visitorOf && craft.destroyed));
}

// A lawful ship under attack in the system calls every friendly standing patrol (not the other side of a war) onto its attackers.
export function alertPatrols(world,victimWave,wing,{localFactionOnly=false}={}){
  if(victimWave.clashId!==undefined || ['outlaw','shadow'].includes(victimWave.faction) || !wing.length)return;
  for(const wave of world.fleetWaves ?? []){
    if(!wave.standing || wave.clashId!==undefined || wave===victimWave || opposingFactions(world,wave.faction,victimWave.faction) || localFactionOnly&&wave.faction!==victimWave.faction)continue;
    const guards=wave.members.filter(craft=>alive(craft) && armed(craft) && !craft.retreating && (!localFactionOnly||victimWave.members.some(victim=>sep(craft,victim)<3600)));
    guards.forEach((craft,i)=>{
      const target=wing[i%wing.length];
      if(!craft.alertSeconds || craft.aggressor!==target.id)craft.responseDelay=craft.flightCrew?.reaction ?? .8;
      craft.aggressor=target.id;craft.alertSeconds=28;craft.defendingWing=wing.map(p=>p.id);craft.npcTarget=null;
      craft.startedFightWith=target.id;// a patrol answering a call for help: self-defence for the whole fight (npc-engagement.mjs)
      if(localFactionOnly&&target===wing[0])craft.provokedBy=target.id;
    });
  }
}

// ---------- faction clashes ----------
function randomIn(random,[low,high]){return low+random()*(high-low);}
const clashLevel=world=>Math.min(3,Math.max(1,world.warLevel??1));
const arrivalWindowSeconds=[120,180];
const theatreClock=new WeakMap();
const approachRetry=new WeakMap();

function newClash(world){
  const theatre=battleTheatre(world);
  const random=charterRandom('clash-first|'+world.systemId);
  const timer=theatre?randomIn(random,theatre.interval):
    randomIn(random,trafficRules.clashes.intervalSeconds[clashLevel(world)])*.6;
  return {phase:'idle',count:0,timer,elapsed:0,log:[]};
}

// maxSide caps a raider-sized skirmish: no cruiser or capital leader, and at most that many ships.
function composeSide(faction,level,random,maxSide=0,year){
  const cfg=trafficRules.clashes,hulls=[];
  const leaders=cfg.leaders[level] ?? cfg.leaders[1];
  hulls.push(navyHull(faction,weighted(maxSide?{fighter:leaders.fighter ?? 30,frigate:leaders.frigate ?? 55}:leaders,random),random,year));
  const guards=cfg.guards[level] ?? cfg.guards[1],[low,high]=guards.count,n=low+Math.floor(random()*(high-low+1));
  for(let i=0;i<n;i++)hulls.push(navyHull(faction,weighted(guards.roles,random),random,year));
  return maxSide?hulls.slice(0,maxSide):hulls;
}

function pickCenter(world,random,flying){
  const anchor=anchorOf(world),cfg=trafficRules.clashes;
  for(let k=0;k<30;k++){
    const radius=2400+(k%5)*700,angle=random()*Math.PI*2;
    const point={x:anchor.x+radius*Math.cos(angle),y:anchor.y+(random()-.5)*700,z:anchor.z+radius*Math.sin(angle)};
    if(Math.hypot(point.x,point.y,point.z)>SYSTEM_RADIUS*.7)continue;
    if(systemBodies(world.systemId).some(body=>Math.hypot(point.x-body.x,point.y-body.y,point.z-body.z)<body.radius+1200))continue;
    if(world.sites.some(site=>sep(site,point)<cfg.minSiteDistance+(site.radius ?? 0)))continue;
    if(flying.some(pilot=>sep(pilot,point)<cfg.minPilotDistance))continue;
    return point;
  }
  return null;
}

function displaceForClash(world){
  const flying=flyingPilots(world),unseen=ship=>!ship.missionEntity && !flying.some(pilot=>sep(pilot,ship)<3000);
  world.traffic=(world.traffic ?? []).filter(ship=>!unseen(ship));
  world.ambientTraffic=(world.ambientTraffic ?? []).filter(ship=>!unseen(ship));
  world.fleetWaves=world.fleetWaves.filter(wave=>wave.standing || wave.clashId!==undefined || wave.members.some(craft=>!unseen(craft)));
}

function clashSides(world,pair,level,random,reinforced){
  const year=world.campaignYear;
  if(pair.hulls)return pair.hulls.map(side=>side.slice());
  if(pair.kind==='occupation')return [
    [navyHull(pair.a,'frigate',random,year),navyHull(pair.a,'fighter',random,year),navyHull(pair.a,'fighter',random,year)],
    reinforced?['dagkar','gquan','frazi','frazi']:['dagkar'],
  ];
  return [pair.a,pair.b].map(faction=>composeSide(faction,level,random,pair.maxSide,year));
}

const clashRandom=(world,count)=>charterRandom('clash|'+world.systemId+'|'+world.campaignYear+'|'+count);
const clashSlots=(world,includeIncoming=false)=>shipBudgetFor(world.systemId,world.warLevel??0)-npcShipCount(world,{includeIncoming});

function trimClashSides(sides,pair,capacity,arrival){
  // Keep a convoy's transport and armed escort. Extra wingmen can yield
  // their slots. An arriving watcher may catch just two surviving leads.
  if(pair.hulls){
    for(const side of sides)if(sides[0].length+sides[1].length>capacity&&!side.includes('cargo'))side.length=1;
  }else if(arrival&&pair.kind!=='occupation'&&capacity<4)for(const side of sides)side.length=1;
  while(sides[0].length+sides[1].length>capacity&&Math.max(sides[0].length,sides[1].length)>2)
    (sides[0].length>=sides[1].length?sides[0]:sides[1]).pop();
  return sides[0].length+sides[1].length<=capacity;
}

// A chart check can reject an impossible contact without moving ships or
// consuming the sim RNG. The capacity counts NPCs, including disabled prizes.
export function routeBattleFits(world,pair,level=clashLevel(world)){
  if(!pair)return false;
  const capacity=clashSlots(world,!!battleTheatre(world));
  if(capacity<2||pair.kind==='occupation'&&capacity<4)return false;
  const random=clashRandom(world,world.clash?.count??0);
  return trimClashSides(clashSides(world,pair,level,random,false),pair,capacity,true);
}

function startLive(world,pair,level,count,allowReinforcement=true,minResistanceCapacity=4,placement,preview=false){
  const cfg=trafficRules.clashes,random=clashRandom(world,count);
  const resistance=pair.kind==='occupation';
  const route=!!battleTheatre(world)&&!resistance;
  const limited=resistance||route||placement?.arrival;
  const capacityAvailable=clashSlots(world,route);
  const reinforced=resistance && allowReinforcement && count%4===1 && capacityAvailable>=7;
  let sides=clashSides(world,pair,level,random,reinforced);
  const plan=route?prepareRouteFleet(world,pair,count,sides):undefined;
  const wanted=sides[0].length+sides[1].length;
  // Legacy strategic fights outside route theatres can displace out-of-sight traffic.
  if(!limited && capacityAvailable<wanted)displaceForClash(world);
  const capacity=limited?capacityAvailable+routeFleetHeadroom(world,plan||undefined):Math.max(4,clashSlots(world));
  if(resistance && capacity<minResistanceCapacity)return null;
  if(plan){
    sides=routeFleetOpening(plan,Math.min(capacity,placement?.openingLimit??Infinity));
    if(!sides)return null;
  }else if(!trimClashSides(sides,pair,capacity,placement?.arrival))return null;
  const center=placement?.position?{x:placement.position[0],y:placement.position[1],z:placement.position[2]}:pickCenter(world,random,flyingPilots(world));
  if(!center)return null;
  if(route&&(!routeBattleSpaceClear(world,center)||!encounterPositionClear(world,center,120)))return null;
  const axis=placement?.axis??random()*Math.PI*2;
  const waves=[pair.a,pair.b].map((faction,s)=>{
    const sign=s?1:-1,id='clash-'+world.systemId+'-'+count+'-'+(s?'b':'a');
    const wave={id,faction,contractId:'patrol',standing:true,clashId:count,clashRow:pair.id,lane:-1,crossings:0,originSystemId:null,destinationSystemId:null,
      gateRevision:3,seconds:0,clock:0,stance:'engaged',stanceSeconds:0,calmSeconds:0,respawn:[],
      members:sides[s].map((hullId,i)=>{
        const name=hullId==='cargo'?pair.cargo:pair.unidentified&&s===0?'Unidentified attacker':i===0&&plan?.tier.size!=='major'?pair.lead?.[s]:null;
        return member(id+'-'+i,hullId,name??(factionNames[faction] ?? (faction==='outlaw'?'Raider':'Independent'))+' '+fleetFits[hullId].name);
      })};
    const heading=Math.atan2(-sign*Math.cos(axis),-sign*Math.sin(axis)); // facing the other side
    const major=plan?.tier.size==='major';
    const separation=resistance?(placement?.position?2200:3500):cfg.separation;
    const origin={x:center.x+sign*Math.cos(axis)*separation/2,y:center.y,z:center.z+sign*Math.sin(axis)*separation/2};
    wave.members.forEach((craft,i)=>{
      const slot=slotFor(wave,i),c=Math.cos(heading),sn=Math.sin(heading);
      // Keep the capital and its fighters clear of the Dag'Kar's missile line.
      const lateral=reinforced && s===1 ? [0,850,-700,700][i] : slot.cruiseX;
      // Start a pursued freighter behind its escort so the opening pass
      // meets the screen before the attackers can close on the convoy.
      const convoyGap=pair.cargo&&craft.kind==='freighter'?-450:0;
      const screen=plan?.objective==='flagship'&&(plan.protectedSide===s||major);
      const trail=reinforced && s===1 ? [0,500,700,1200][i] :
        screen&&craft.kind!=='freighter'?Math.abs(slot.cruiseT ?? 0)+(i===0?(major?-750:-450):0):(slot.cruiseT ?? 0)+convoyGap;
      Object.assign(craft,{x:origin.x+lateral*c+trail*sn,y:origin.y+(slot.cruiseY ?? 0),z:origin.z-lateral*sn+trail*c,
        yaw:heading,pitch:0,vx:0,vy:0,vz:0,fleetFaction:faction,kind:fleetFits[craft.hullId].weapon?'escort':'freighter'});
    });
    return wave;
  });
  if(resistance || placement?.arrival){
    const pilots=flyingPilots(world);
    const existing=[...(world.traffic??[]),...(world.ambientTraffic??[]),...(world.fleetWaves??[]).flatMap(w=>w.members),...pilots,...(world.raiders??[]),...(world.targets??[])];
    if(waves.some(wave=>wave.members.some(craft=>{
      const clearance=placement?.spatial?Math.max(120,hullRadius(craft.hullId)):120;
      return !encounterPositionClear(world,craft,clearance)||
        route&&!routeBattleSpaceClear(world,craft,clearance)||
        placement?.spatial&&!encounterRouteClear(world,center,craft,120)||
        placement?.arrival&&pilots.some(pilot=>sep(pilot,craft)<cfg.minPilotDistance)||
        placement?.onLane?.(craft)||
        (placement?.position||placement?.arrival)&&existing.some(other=>!other.destroyed&&sep(craft,other)<350);
    })))
      return reinforced?startLive(world,pair,level,count,false,minResistanceCapacity,placement):null;
  }
  if(resistance){
    const raider=waves[1].members[0];
    raider.resistanceMissiles=true;raider.mainAmmo=reinforced?1:3;raider.assistTarget=waves[0].members[0].id;
    if(reinforced){
      waves[1].members[1].fighterComplementLaunched=true;
      waves[1].members.slice(1).forEach((craft,i)=>{craft.assistTarget=waves[0].members[i%waves[0].members.length].id;});
    }
  }
  if(!preview){
    if(plan)commitRouteFleet(world,plan,waves,axis);
    world.fleetWaves.push(...waves);
  }
  return {ids:waves.map(wave=>wave.id),level,center,row:pair.id,a:pair.a,b:pair.b};
}

function health(wave){
  return wave.members.reduce((sum,craft)=>sum+(alive(craft)?(craft.hull+craft.armor+craft.shield)/Math.max(1,craft.maxHull+craft.maxArmor+craft.maxShield):0),0);
}
const remaining=wave=>wave.members.filter(alive).length;

function logClash(world,entry){
  const clash=world.clash;
  noteBattleEnd(world,entry,simNow(worldRegions.get(world)??world));
  clash.log=[...clash.log,{year:world.campaignYear,...entry}].slice(-6);
}

// Off-screen battles never run the flight sim. A seeded outcome costs the loser (and a little the winner) ships from their standing
// patrols; the patrols refill on their respawn timers.
export function resolveAbstractClash(world,clash,reason='abstract'){
  const random=charterRandom('clash-outcome|'+world.systemId+'|'+world.campaignYear+'|'+clash.count);
  const level=clash.level,[a,b]=clash.sides;
  const winner=random()<.5?a:b,loser=winner===a?b:a;
  const losses={[winner]:Math.max(0,level-1),[loser]:level+1};
  // A local scene has its own escorts and attackers. An off-screen result
  // cannot destroy ships from a system patrol that never joined the fight.
  if(!routeScene(clash.row))for(const [faction,count] of Object.entries(losses)){
    const candidates=(world.fleetWaves ?? []).filter(wave=>wave.standing && wave.clashId===undefined && wave.faction===faction).flatMap(wave=>wave.members.map(craft=>({wave,craft}))).filter(({craft})=>alive(craft));
    let n=count;
    const order=[...candidates.filter(({wave,craft})=>!isCapitalHull(faction,craft.hullId)),...candidates.filter(({wave,craft})=>isCapitalHull(faction,craft.hullId) && random()<.15*level)];
    for(const {craft} of order){
      if(n<=0)break;
      craft.destroyed=true;craft.hull=0;craft.armor=0;craft.shield=0;n--;
    }
    if(faction===winner)for(const {craft} of candidates)if(alive(craft)){craft.hull=Math.max(1,Math.round(craft.hull*.85));craft.armor=Math.round(craft.armor*.8);}
  }
  logClash(world,{abstract:true,reason,row:clash.row,a,b,winner,loser,level});
  return {winner,loser,losses};
}

function endLive(world,clash){
  world.fleetWaves=world.fleetWaves.filter(wave=>!clash.waveIds.includes(wave.id));
}

function withdrawLive(world,clash){
  if(!isCommittedRouteFleet(world)){
    endLive(world,clash);
    return;
  }
  for(const wave of world.fleetWaves)if(clash.waveIds.includes(wave.id)){
    delete wave.clashId;
    delete wave.clashRow;
    wave.retired=true;
    for(const craft of wave.members)if(alive(craft))craft.retreating=true;
  }
}

// One-shot authored request: only an active occupation row, never evicting
// traffic or interrupting an existing clash or a mission's combat encounter.
export function occupationClashAdmission(world,rowId){
  const pair=clashPairs(world).find(row=>row.id===rowId && row.kind==='occupation');
  if(!pair || !flyingPilots(world).length || neutralSystems.has(world.systemId) ||
    world.traffic?.some(ship=>ship.missionEntity && !ship.destroyed && !ship.missionRetiring && ship.missionShipRole!=='customs-checkpoint'))return false;
  if(world.clash && world.clash.phase!=='idle')return false;
  if(shipBudgetFor(world.systemId,world.warLevel??0)-npcShipCount(world)<3)return 'capacity';
  return true;
}
export function requestOccupationClash(world,rowId,placement){
  const admission=occupationClashAdmission(world,rowId);
  if(admission!==true)return admission;
  const pair=clashPairs(world).find(row=>row.id===rowId && row.kind==='occupation');
  const clash=world.clash??=newClash(world);
  const level=Math.min(3,Math.max(1,world.warLevel??1));
  const live=startLive(world,pair,level,clash.count,true,3,placement);
  if(!live)return false;
  const random=charterRandom('clash-pick|'+world.systemId+'|'+world.campaignYear+'|'+clash.count);
  Object.assign(clash,{phase:'live',authored:true,elapsed:0,level,sides:[pair.a,pair.b],row:pair.id,waveIds:live.ids,center:live.center,
    duration:randomIn(random,trafficRules.clashes.durationSeconds[level]),endedAt:null,winner:undefined});
  return true;
}

function missionBusy(world){
  return world.storyClash || worldRegions.get(world)?.trainingReplay ||
    liveMissionTraffic(world) || pendingAuthoredFleetEncounter(world);
}

function routeClashBlock(world){
  if(missionBusy(world))return 'mission';
  if(world.frontierEncounter || world.raiders?.some(ship=>ship.transitEventId&&alive(ship)&&!ship.withdrawal))return 'incident';
}

const theatreReserves=new WeakMap();
export function routeTrafficReserve(world,theatre=battleTheatre(world)){
  if(!theatre||missionBusy(world))return 0;
  let required=theatreReserves.get(theatre);
  if(required===undefined){
    required=Math.max(0,...theatre.scenes.map(row=>
      routeScene(row).hulls.reduce((count,side)=>count+(side.includes('cargo')?2:1),0)));
    theatreReserves.set(theatre,required);
  }
  if(world.clash?.phase==='live'){
    const committed=world.fleetWaves.reduce((count,wave)=>count+
      (world.clash.waveIds.includes(wave.id)?wave.members.filter(craft=>!craft.destroyed).length:0),0);
    return Math.max(0,required-committed,routeFleetReserve(world));
  }
  return Math.max(required,routeFleetReserve(world));
}

function routePilots(world,flying){
  const graph=worldRegions.get(world)?.missionGraph;
  return flying.filter(pilot=>travelAuthorized(graph,pilot.account,world.permit));
}

function placeRouteClash(world,pair,level,count,placements,flying){
  for(const placement of placements){
    const [x,y,z]=placement.position,center={x,y,z};
    const approach=routeBattleApproach(world,flying,center,placement.spatial);
    if(!approach)continue;
    const live=startLive(world,pair,level,count,false,4,placement,approach.pending);
    if(live)return {live,approach};
  }
}

function routeFightDuration(world,level,count){
  const random=charterRandom('route-clash|'+world.systemId+'|'+world.campaignYear+'|'+count);
  return routeFleetDuration(world,random)??randomIn(random,trafficRules.clashes.durationSeconds[level]);
}

function arrivalWindow(world,count){
  const random=charterRandom('clash-arrival|'+world.systemId+'|'+world.campaignYear+'|'+count);
  return randomIn(random,arrivalWindowSeconds);
}

function launchRouteClash(world,clash,flying,live,muster){
  Object.assign(clash,{phase:'live',elapsed:0,waveIds:live.ids,center:live.center,
    duration:routeFightDuration(world,clash.level,clash.count)+(muster?routeMusterSeconds:0),endedAt:null,winner:undefined});
  if(muster)beginRouteMuster(clash);
  releaseWorldBattleIntercepts(world,{retainLocal:muster});
  hailClash(world,clash,flying,factionNames);
}

function startRouteClash(world,clash,pairs,flying,pilot=flying[0],lane){
  flying=routePilots(world,flying);
  if(!flying.length)return false;
  const placements=routeBattlePlacements(world,pilot,trafficRules.clashes.minPilotDistance,lane);
  const reported=clash.phase==='abstract',level=reported?clash.level:clashLevel(world);
  for(const pair of pairs){
    if(!routeBattleFits(world,pair,level))continue;
    const placed=placeRouteClash(world,pair,level,clash.count,placements,flying);
    if(!placed)continue;
    const {live,approach}=placed,elapsed=reported?clash.elapsed:0;
    Object.assign(clash,{level,sides:[pair.a,pair.b],row:pair.id});
    if(approach.pending){
      // Only the first local report establishes this deadline. The chart's
      // allowance remains available, plus enough time for a starter to cross
      // the actual distance and turn onto the published bearing.
      Object.assign(clash,{phase:'abstract',elapsed,center:live.center,waveIds:undefined,endedAt:null,
        duration:Math.max(reported?clash.duration:arrivalWindow(world,clash.count),elapsed+approach.seconds)});
      hailClash(world,clash,flying,factionNames);
    }else launchRouteClash(world,clash,flying,live,reported);
    return true;
  }
  return false;
}

// The old frontier lottery makes a single offer per passage. An in-progress
// clash, including an authored one, already holds the fleet slot.
export function requestRouteClash(world,lane,pilot){
  const theatre=battleTheatre(world);
  if(!theatre||routeClashBlock(world))return false;
  const clash=world.clash??=newClash(world),flying=flyingPilots(world);
  return clash.phase==='idle'&&!!flying.length&&startRouteClash(world,clash,selectRouteClashPairs(world,theatre),flying,pilot,lane);
}

function validPair(world,clash){
  // A set piece can begin while the pilot is already passing the battle.
  // Disband both waves before a mission can recruit them as friendly help.
  const scene=routeScene(clash.row);
  if(scene)return battleSceneEligible(world,clash.row)&&scene;
  return !neutralSystems.has(world.systemId) && clashPairs(world).find(pair=>
    pair.id===clash.row && pair.a===clash.sides[0] && pair.b===clash.sides[1]);
}

function hasRouteArrivalWindow(world,pair){
  return !!routeScene(pair.id) || pair.kind==='war' && !!battleTheatre(world);
}

export function routeClashCanReserve(world){
  const clash=world.clash;
  if(clash?.phase!=='abstract' || clash.authored || !clash.sides)return false;
  const pair=validPair(world,clash);
  return !!pair && hasRouteArrivalWindow(world,pair) && reportedClashSeconds(world,clash)>0;
}

export function reportedClashSeconds(world,clash){
  const pair=validPair(world,clash);
  if(!pair || pair.kind==='occupation' || routeClashBlock(world))return;
  const remaining=clash.duration-clash.elapsed;
  // Keep the approach allowance for strategic fights outside a route theatre.
  const seconds=hasRouteArrivalWindow(world,pair)?remaining:remaining-30;
  if(seconds>0 && (clash.center || routeBattleFits(world,pair,clash.level)))return seconds;
}

function advanceReportedRoute(world,clash,pair,flying,dt){
  hailClash(world,clash,flying,factionNames);
  const minimum=trafficRules.clashes.minPilotDistance;
  if(!flying.some(pilot=>{
    const distance=sep(pilot,clash.center);
    return distance>=minimum && distance<=routeContactRange;
  }))return;
  const retry=(approachRetry.get(clash)??0)-dt;
  approachRetry.set(clash,retry>0?retry:1);
  if(retry>0)return;
  const place=openingLimit=>{
    for(const rotation of [0,Math.PI/4,-Math.PI/4,Math.PI/2]){
      const placement={...distantBattlePlacement(clash.center,rotation),openingLimit};
      const live=startLive(world,pair,clash.level,clash.count,false,4,placement);
      if(live)return live;
    }
  };
  // Keep the published bearing and full roster. If the formation will
  // not fit this approach, commit more of it to the jump reserve.
  const live=place()??(routeClashScale(world,clash)?.size==='major'?place(12)??place(10):undefined);
  if(live){
    launchRouteClash(world,clash,flying,live,true);
  }
}

function advanceAbstract(world,clash,flying,dt){
  const pair=validPair(world,clash);
  if(!pair){
    if(clash.center)cancelRouteRadio(world,clash);
    logClash(world,{abstract:true,reason:'stand down',row:clash.row,a:clash.sides[0],b:clash.sides[1],level:clash.level});
    hailClash(world,clash,flying,factionNames,'The engagement has ended.');
  }else{
    const remaining=clash.duration-clash.elapsed;
    const arrivalWindow=hasRouteArrivalWindow(world,pair);
    if(arrivalWindow){
      flying=routePilots(world,flying);
      if(!flying.length && remaining>0)return;
    }
    // A resistance raid keeps its short firing window. The approach allowance
    // on other strategic fights also keeps their original meaning.
    const late=arrivalWindow?remaining<=0:remaining<30 || pair.kind==='occupation'&&clash.elapsed>=12;
    const reason=late?'late':arrivalWindow?routeClashBlock(world):
      missionBusy(world)?'mission':world.frontierEncounter?'incident':null;
    if(!reason && flying.length){
      if(arrivalWindow){
        if(clash.center){
          advanceReportedRoute(world,clash,pair,flying,dt);
          return;
        }
        if(startRouteClash(world,clash,[pair],flying))return;
      }else{
        const live=startLive(world,pair,clash.level,clash.count,true,4,{arrival:true});
        if(live){
          Object.assign(clash,{phase:'live',waveIds:live.ids,center:live.center,endedAt:null,winner:undefined});
          hailClash(world,clash,flying,factionNames);
          return;
        }
      }
    }
    if(clash.center)cancelRouteRadio(world,clash);
    if(clash.center&&(reason==='mission'||reason==='incident')){
      logClash(world,{abstract:true,reason,row:clash.row,a:pair.a,b:pair.b,level:clash.level});
    }else{
      const outcome=resolveAbstractClash(world,clash,flying.length?reason??'no room':'abstract');
      if(!routeScene(clash.row))hailClash(world,clash,flying,factionNames,factionNames[outcome.winner]+' ships hold the field.');
    }
  }
  finish(world,clash);
}

function settleAid(world,clash,reason){
  const credits=takeClashCredits(clash);
  if(!credits.length || clash.authored)return;
  settleFleetEncounter(world,{id:clashKey(clash),row:clash.row,level:clash.level,a:clash.sides[0],b:clash.sides[1],
    winner:clash.winner,reason,abstract:false,credits,
    waves:world.fleetWaves.filter(wave=>clash.waveIds.includes(wave.id))});
}

export function advanceClashes(world,dt,{moveAlertTraffic,followRoute}){
  const cfg=trafficRules.clashes,flying=flyingPilots(world);
  world.watchSeconds=flying.length?(world.watchSeconds ?? 0)+dt:0;
  world.watchGrace=flying.length?cfg.watchGraceSeconds:Math.max(0,(world.watchGrace ?? 0)-dt);
  const clash=world.clash??=newClash(world);
  const level=world.warLevel ?? 0;
  // Older saves can have stray waves without their matching clash record.
  const tagged=world.fleetWaves.filter(wave=>wave.clashId!==undefined);
  if(clash.phase!=='live' && tagged.length)world.fleetWaves=world.fleetWaves.filter(wave=>wave.clashId===undefined);
  const watched=flying.length>0 || world.watchGrace>0;
  if(clash.phase==='idle'){
    const theatre=battleTheatre(world);
    if(theatre?.visitOnly)return;
    if(theatre){
      if(theatreClock.get(world)!==theatre){
        theatreClock.set(world,theatre);
        clash.timer=Math.min(clash.timer,theatre.interval[1]);
      }
      clash.timer-=dt;
      if(clash.timer>0)return;
      if(routeClashBlock(world)){
        clash.timer=30;
        return;
      }
      if(watched&&(!flying.length||world.watchSeconds<cfg.watchSeconds)){clash.timer=10;return;}
      const standingWar=clashPairs(world).find(pair=>pair.kind==='war');
      const pairs=selectRouteClashPairs(world,theatre,standingWar);
      if(!watched){
        const [pair]=pairs,level=clashLevel(world);
        Object.assign(clash,{phase:'abstract',elapsed:0,level,sides:[pair.a,pair.b],row:pair.id,
          duration:arrivalWindow(world,clash.count),endedAt:null,winner:undefined});
      }else if(!startRouteClash(world,clash,pairs,flying))clash.timer=30;
      return;
    }
    theatreClock.delete(world);
    const pairs=clashPairs(world);
    if(!pairs.length || neutralSystems.has(world.systemId))return;
    // Resistance raids are occasional, not the normal war-front tempo.
    const occupationOnly=pairs.every(pair=>pair.kind==='occupation');
    clash.timer-=dt*(world.clashTempo || 1)*(occupationOnly?.3:1);
    if(clash.timer>0)return;
    const random=charterRandom('clash-pick|'+world.systemId+'|'+world.campaignYear+'|'+clash.count);
    const pair=pairs[Math.floor(random()*pairs.length)];
    // A story mission's fight is never joined by a staged battle.
    if(watched && (missionBusy(world)||world.frontierEncounter)){clash.timer=30;return;}
    if(watched && (world.watchSeconds ?? 0)>=cfg.watchSeconds){
      const live=startLive(world,pair,Math.min(3,Math.max(1,level)),clash.count);
      if(!live){clash.timer=30;return;}
      Object.assign(clash,{phase:'live',elapsed:0,level:Math.min(3,Math.max(1,level)),sides:[pair.a,pair.b],row:pair.id,waveIds:live.ids,center:live.center,
        duration:randomIn(random,cfg.durationSeconds[Math.min(3,Math.max(1,level))]),endedAt:null,winner:undefined});
      hailClash(world,clash,flying,factionNames);
    }else if(!watched){
      Object.assign(clash,{phase:'abstract',elapsed:0,level:Math.min(3,Math.max(1,level)),sides:[pair.a,pair.b],row:pair.id,
        duration:randomIn(random,cfg.durationSeconds[Math.min(3,Math.max(1,level))])});
    }else{clash.timer=10;}
  }else if(clash.phase==='abstract'){
    const reserved=routeBattleReserved(world)&&routeClashCanReserve(world);
    if(!reserved)clash.elapsed+=dt;
    if(clash.elapsed>=clash.duration || flying.length)advanceAbstract(world,clash,flying,dt);
  }else if(clash.phase==='live'){
    clash.elapsed+=dt;
    if(!clash.authored&&(!validPair(world,clash)||routeScene(clash.row)&&missionBusy(world))){
      cancelRouteRadio(world,clash);
      withdrawLive(world,clash);
      logClash(world,{abstract:false,reason:'stand down',row:clash.row,a:clash.sides[0],b:clash.sides[1],level:clash.level});
      finish(world,clash);
      return;
    }
    const waves=world.fleetWaves.filter(wave=>clash.waveIds.includes(wave.id));
    releaseRouteMusterOnContact(world,waves,flying);
    if(clash.row==='centauri-narn-occupation')for(const wave of waves)if(wave.faction==='narn'){
      const raider=wave.members.find(craft=>craft.resistanceMissiles);
      // Reinforced raids fire one Anvil, then break off before the escorts close into a second blast.
      const ammunitionSpent=raider?.mainAmmo<=0 && (wave.members.length<4 || clash.elapsed>=5);
      const breakingOff=!raider || !alive(raider) || ammunitionSpent || clash.elapsed>=24 ||
        !clashPairs(world).some(pair=>pair.id===clash.row) || !waves.some(other=>other!==wave && remaining(other)>0);
      if(breakingOff)for(const [i,craft] of wave.members.entries())if(alive(craft) && !craft.withdrawal){
        craft.withdrawal='approach';craft.gateOffset=[0,50,-100,100][i] ?? 0;craft.assistTarget=null;craft.npcTarget=null;
      }
    }
    const objectiveWinner=routeFleetOutcome(world);
    const done=!!objectiveWinner || waves.length<2 || waves.some(wave=>remaining(wave)===0);
    const timeUp=clash.elapsed>=clash.duration||clash.endedAt===null&&routeFleetDisengaged(world,waves);
    if(!clash.authored && !done && !timeUp && clash.endedAt===null){
      hailClash(world,clash,flying,factionNames);
      advanceRouteChatter(world,clash,flying,waves);
      if(isCommittedRouteFleet(world)&&!routeMusterActive(world))
        advanceRouteReserves(world,waves,clashSlots(world,true)+routeFleetHeadroom(world),flying);
    }
    if(!watched){
      // Nobody is looking any more: settle it off-screen by what is left of each side.
      const [wa,wb]=waves,winner=!wa?clash.sides[1]:!wb?clash.sides[0]:health(wa)>=health(wb)?clash.sides[0]:clash.sides[1];
      clash.winner??=winner;
      settleAid(world,clash,'unwatched');
      withdrawLive(world,clash);
      logClash(world,{abstract:true,reason:'unwatched',row:clash.row,a:clash.sides[0],b:clash.sides[1],winner:clash.winner,level:clash.level});
      finish(world,clash);
      return;
    }
    if((done || timeUp) && clash.endedAt===null){
      // The side with ships left holds the field; when both are still afloat the healthier fleet wins.
      const [wa,wb]=waves,left=wave=>wave?remaining(wave):0;
      clash.endedAt=clash.elapsed;
      clash.winner=objectiveWinner??(left(wa)!==left(wb) && (left(wa)===0 || left(wb)===0)?clash.sides[left(wa)>0?0:1]:(wa?health(wa):0)>=(wb?health(wb):0)?clash.sides[0]:clash.sides[1]);
      settleAid(world,clash,done?'decided':'withdrew');
      recordBattleReport(world,clash,waves,done?'decided':'withdrew');
      closeRouteRadio(world,clash,flying,waves);
      closeRouteChatter(world,clash,flying,waves,done);
    }
    if(clash.endedAt!==null && clash.elapsed-clash.endedAt>=(done?12:0)){
      for(const wave of waves)for(const craft of wave.members)if(alive(craft))craft.retreating=true;
    }
    if(waves.every(wave=>wave.members.every(craft=>craft.destroyed))){
      recordBattleReport(world,clash,waves,done?'decided':'withdrew');
      endLive(world,clash);
      logClash(world,{abstract:false,reason:done?'decided':'withdrew',row:clash.row,a:clash.sides[0],b:clash.sides[1],winner:clash.winner ?? clash.sides[0],level:clash.level});
      finish(world,clash);
    }
  }
}

function finish(world,clash){
  releaseWorldBattleIntercepts(world);
  clearRouteFleet(clash);
  const level=clashLevel(world),random=charterRandom('clash-next|'+world.systemId+'|'+clash.count);
  const theatre=battleTheatre(world);
  const timer=theatre?Math.max(30,randomIn(random,theatre.interval)-clash.elapsed):
    randomIn(random,trafficRules.clashes.intervalSeconds[level]);
  clash.count++;
  approachRetry.delete(clash);
  delete clash.crew;
  delete clash.heard;
  delete clash.authored;
  Object.assign(clash,{phase:'idle',elapsed:0,timer,waveIds:undefined,center:undefined,sides:undefined});
}
