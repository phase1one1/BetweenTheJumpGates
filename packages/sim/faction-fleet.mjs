import {stationOrigin} from './station-bodies.mjs';
import {inProtectedSpace,launchCapitalFighters,stepNavyCarriers} from './navy-carriers.mjs';
import {isRouteFleetWave} from './route-battle-fleet.mjs';
import {arrivalWaiting,capitalWaiting} from './mission-gate-queue.mjs';
import {alignedGate,gatePoint,gateYaw,gateYawOf,intoGateFrame,outOfGateFrame} from './gate-frame.mjs';
import {shipSpeedScale} from './ship-speed.mjs';
import {surveyFlybyWaypoint} from './planet-flight.mjs';
import {neighbors,systemNames,systemProfiles} from './galaxy-sortie.mjs';
import {gateChargeSweep,gateActivity,gateApproachDistance,gateExitDistance,transitEase,vortexSeconds} from './jump-timing.mjs';
import {crewShip,exchangeConsignment,trafficSeed as hash} from './npc-pilots.mjs';
import {cruiseMotion} from './formations.mjs';
import {stepStance} from './fleet-stance.mjs';
import {opposingFactions} from './faction-war.mjs';
import {routeScene} from './route-clashes.mjs';
import {resolveSystemAuthority} from './system-authority.mjs';
import {advanceClashes,advanceStandingWave,alertPatrols,ensureStandingPatrols,loiter,retreat,waveContact} from './fleet-ops.mjs';
import {exitStatus} from './fleet-withdraw.mjs';
import {advanceFleetTrafficWindow,consumeFleetTrafficWindow,fleetTrafficAdmission} from './fleet-traffic-budget.mjs';
import {acquirePilotTarget} from './npc-engagement.mjs';
import {planPatrolResponse,patrolOrder} from './patrol-response.mjs';
import {acquireRivals} from './fleet-rivals.mjs';
import {merchantAvailable,merchantHolding,merchantStock} from './merchant-market.mjs';
import trafficRules from '../../content/systems/npc-traffic.json' with {type:'json'};
import {commissionCaptain} from './npc-captains.mjs';
import {shipBudgetFor,trafficProfile} from './traffic-profile.mjs';
import {securityWeights} from './local-effects.mjs';
import {rangerCourierActive} from './campaign-era.mjs';
import {encounterSites,resolveEncounterSite} from './encounter-locations.mjs';
import {waveDuration,fleetWeapons,fit,capital,fleetFits,navies,factionNames,charterRandom,weighted,navyHull,member,slotFor,hasFighters,wingDelay,npcShipCount,localOffset,effectiveTime} from './fleet-roster.mjs';

// Exports that moved to the split-out combat modules, re-exported so importers need no change.
export {fleetWeapons,fleetFits,retiredHullIds,currentHullId,factionNames,charterRandom,weighted,navyHull,member,slotFor,npcShipCount,activeFleetContacts} from './fleet-roster.mjs';
export {trafficProfile,shipBudgetFor};
export {navyWarship,navyTrafficShip} from './fleet-rivals.mjs';

// No hull is canon by itself (owner 2026-12-05): a ship is a canon set piece only when a mission employs it as one and marks it
// `invulnerable` (spec 3.1, canon ships). The old per-hull list (technomage, sun-hawk; 2026-11-27) is gone.

const alliedPorts=new Set(['epsilon','new_harbor','wayfarer','riftwatch','copper_exchange']);
const namedRoutes=[
  ['terran-line','sol',['proxima','sol'],'earth','bulk-freighter','starfury'],
  ['palace-line','centauri_prime',['ragesh','centauri_prime'],'centauri','bulk-freighter','sentri'],
  ['relief-line','narn',['gthar_approach','narn'],'narn','bulk-freighter','frazi'],
  ['temple-line','minbar',['luminous_reach','minbar'],'minbari','bulk-freighter','nial'],
  ['bonded-line','new_harbor',['epsilon','new_harbor','copper_exchange'],'earth','bulk-freighter','starfury'],
  ['ore-line','farpoint_relay',['meridian_spur','farpoint_relay'],'earth','bulk-freighter','artemis'],
  ['border-picket','kar_desh_belt',['wayfarer','kar_desh_belt'],'centauri','vorchan','sentri'],
];
const freightStops=new Set(namedRoutes.filter(([, , , , lead])=>lead==='bulk-freighter'||lead==='cargo').flatMap(([, , stops])=>stops));
// A named freight route already serves these stops. Leave its other services on their normal charters.
const regularFreight=(id,home)=>!!home && !freightStops.has(home) && id==='fleet-'+home+'-service-0';
export const fleetVisitSeconds=trafficRules.visitSeconds;
const departureAt=fleetVisitSeconds;
const prepareDeparture=departureAt-gateChargeSweep, travelTime=14;
const departureQueue=prepareDeparture-8;
// Longer, randomized stays (owner 2026-12-04): a wave flies its route at the usual pace but halts at the on-station point (the route's
// midpoint, beside the station or the planet) for a seeded extra time, so fewer ships cross the gate. `stayFactor` [lo,hi] scales
// visitSeconds; the extra hold is (factor-1)*visitSeconds. Additive wave fields: stayExtra, heldSeconds (old waves have none: no hold).
export const holdAt=vortexSeconds+(prepareDeparture-vortexSeconds)/2;
export function stayExtraFor(wave){
  const [lo,hi]=trafficRules.stayFactor ?? [1,1];
  const extra=Math.max(0,(lo+(hi-lo)*charterRandom(wave.id+'|stay|'+(wave.crossings ?? 0))()-1)*fleetVisitSeconds);
  // The regular freight shuttle unloads and goes. Other visitors keep the
  // full layover and all ships still wait for a clear gate.
  return wave.contractId==='supply' && regularFreight(wave.id,wave.serviceHome)?extra*.35:extra;
}
// Seconds of route time the wave may advance this tick: a hold stops it at holdAt until its stay is used up. The advance rate eases
// down over stayEase route-seconds before holdAt and back up over the same span after the hold, so ships settle instead of stopping dead.
const stayEase=3,stayFloor=.1;
const easeRate=distance=>Math.max(stayFloor,Math.sqrt(Math.max(0,Math.min(1,distance/stayEase))));
function stayStep(wave,leadTime,dt,step){
  if(wave.gatePhase || wave.waitingForGate || wave.retireAfter!==undefined || wave.escapeApproach || wave.faction==='shadow' || !(leadTime<holdAt+stayEase+dt))return step;
  // Past the midpoint: only a wave that actually held eases back up.
  if(leadTime>=holdAt+dt)return wave.heldSeconds>0 ? step*easeRate(leadTime-holdAt) : step;
  wave.stayExtra??=stayExtraFor(wave);
  wave.heldSeconds??=0;
  if(wave.heldSeconds>=wave.stayExtra)return wave.heldSeconds>0 ? step*easeRate(leadTime-holdAt) : step;
  const d=holdAt-leadTime,eased=step*easeRate(d);
  if(d>0 && eased<d)return eased;
  wave.heldSeconds+=Math.max(0,step-Math.max(0,d));
  return Math.max(0,d);
}

const culture=id=>systemProfiles[id]?.culture;

// `war` is the canon envelope war level of the system (0-3). On a war front patrols lead with heavier hulls and bring more
// escorts; every armed lead (anything but a freighter) gets at least one escort; busy systems may reinforce a wave by one more.
// `scheduled` (a port service on a timetable, `serviceHome`): pirates do not keep a timetable into a port, so a service never rolls a
// pirate contract; piracy stays with the independent wandering waves. (Storyboard round 2: Ventari service rolled piracy in
// every new campaign and camped Tau Ceti, the allied hub, killing starter ships on story legs.)
// `lawful` (a wave born in an allied hub, or a service whose timetable touches one) never rolls any outlaw contract (piracy or smuggling,
// both registered `outlaw`), so outlaws never hold a hub where story legs start and end.
export function rollFleetContract(systemId,identity,faction,random=charterRandom(identity),war=0,security=0,{scheduled=false,lawful=false,freight=false,year}={}){
  const profile=trafficProfile(systemId);
  // A copy: securityWeights returns the shared profile object itself when security is 0.
  const weights={...securityWeights(profile.contracts,security)};
  for(const id of Object.keys(weights)){const role=trafficRules.contracts[id]?.role;if(lawful&&role!=='civilian'||scheduled&&role==='pirate')delete weights[id];}
  if(!Object.values(weights).some(w=>w>0))weights.supply=1;
  const contractId=weighted(freight?{supply:1}:weights,random),rule=trafficRules.contracts[contractId];
  const front=war>=2 && rule.warLeaders;
  const role=weighted(front?rule.warLeaders:rule.leaders,random);
  const lead=role==='freighter'?(random()<profile.bulkChance?'bulk-freighter':'cargo'):
    role==='corsair'?'salt-jackal':navyHull(faction,role,random,year);
  const hulls=[lead];
  let guards=Number(weighted(front?Object.fromEntries(rule.warEscorts.map((w,i)=>[i,w])):rule.escorts,random));
  const armedLead=!!fleetFits[lead].weapon;
  if(armedLead && guards<1)guards=1;
  if(armedLead && random()<profile.reinforce)guards++;
  guards=Math.min(guards,5,profile.shipBudget-1); // a wave must always fit its own system's budget
  for(let i=0;i<guards;i++)hulls.push(navyHull(faction,weighted(rule.guards,random),random,year));
  return {contractId,hulls};
}

function regularGeneratedNavyPatrol(wave){
  return !wave?.standing && wave?.clashId===undefined && wave?.id?.startsWith('fleet-') &&
    wave.contractId==='patrol' && !wave.itinerary && !!trafficRules.navies[wave.faction];
}

function eligible(faction,id,world,wave) {
  const authority=resolveSystemAuthority(id,{year:world.campaignYear,belligerents:world.belligerents});
  if(faction==='civilian' || faction==='outlaw')return !!authority.nativeCulture;
  if(regularGeneratedNavyPatrol(wave) && authority.occupation)return authority.authorityFaction===faction;
  const local=culture(id);
  return local===faction || alliedPorts.has(id) || (faction==='narn' && id==='sigma_957');
}

// An outlaw wave (piracy or smuggling, registered `outlaw`) keeps to the frontier: it never picks an allied hub
// (Tau Ceti, Epsilon...) as its next stop while a frontier lane is open, so it never holds station at a hub where story legs start and
// end (storyboard round 3: the wandering Ventari smugglers' Frazi guards killed starter ships at Tau Ceti). Only if every open lane
// leads to a hub does it pass through one. Saved waves pick this up at their next leg.
const outlawWave=wave=>wave.faction==='outlaw'||trafficRules.contracts[wave.contractId]?.role==='pirate';
function destinationFor(world,wave,open) {
  let candidates=(neighbors[world.systemId] || []).filter(id=>(wave.itinerary ? wave.itinerary.includes(id) : eligible(wave.faction,id,world,wave)) && open(id));
  if(outlawWave(wave)){const frontier=candidates.filter(id=>!alliedPorts.has(id));if(frontier.length)candidates=frontier;}
  const alternatives=candidates.filter(id=>id!==wave.originSystemId);
  const routes=alternatives.length ? alternatives : candidates;
  return routes[(hash(wave.id)+wave.crossings)%routes.length] ?? null;
}

// Commission each route once across the region, including existing saved sorties.
// Frontier traffic has one ore run; the capitals and the neutral exchanges carry most bulk freight.
export function commissionNpcRoutes(region,shadowWar=false,fresh=false) {
  const routes=[...namedRoutes];
  if(shadowWar)routes.push(['shadow-recon','silent_spire',['teshar_gate','silent_spire'],'shadow','shadow-scout','shadow-fighter','shadow-fighter']);
  if(rangerCourierActive(region))routes.push(['ranger-courier','minbar',['luminous_reach','minbar'],'rangers','white-star']);
  const waves=[...region.values()].flatMap(world=>world.fleetWaves ?? []);
  // Scheduled government patrols belong to their home authority, including while
  // visiting a neighbouring system. Retire an old charter at the end of this leg.
  for(const wave of waves)if(wave.serviceHome && wave.contractId==='patrol' && trafficRules.navies[wave.faction]){
    const home=region.get(wave.serviceHome);
    if(home && wave.faction!==resolveSystemAuthority(wave.serviceHome,{year:home.campaignYear,belligerents:home.belligerents}).authorityFaction)
      wave.retireAfter=Math.min(wave.retireAfter??(wave.crossings??0),wave.crossings??0);
  }
  const existing=new Set(waves.map(w=>w.id));
  // Fresh systems commission their initial traffic before anyone takes a
  // snapshot. An oversized local wave starts offstage, using the same next
  // leg as other deferred services. Existing saves finish their current leg.
  if(fresh)for(const world of region.values()){
    const wave=world.fleetWaves?.find(w=>w.id==='fleet-'+world.systemId);
    if(wave && world.tick===0 && !fleetTrafficAdmission(world,0))wave.seconds=waveEnd(wave)+travelTime;
  }
  // Let any pre-change saved strike finish its current leg, then retire it.
  // New saves no longer commission a permanent Gorash↔Sigma battlecrab loop.
  for(const wave of waves)if(wave.id==='shadow-strike')
    wave.retireAfter=Math.min(wave.retireAfter??(wave.crossings??0),wave.crossings??0);
  for(const [id,system,itinerary,faction,...hulls] of routes){
    if(existing.has(id))continue;
    const world=region.get(system),incoming=id==='border-picket'||faction==='shadow';
    const wave={id,faction,itinerary,lane:1,crossings:0,gateRevision:3,originSystemId:incoming?itinerary.find(s=>s!==system):null,
      seconds:incoming?-gateChargeSweep-.35:28+hash(id)%24,gatePhase:incoming?'arrival':null,
      members:hulls.map((h,i)=>member(id+'-'+i,h,(h==='bulk-freighter'?({'terran-line':'Longshore','palace-line':'House Venture','relief-line':'Red Basin','temple-line':'Pilgrim Star','bonded-line':'Common Ledger','ore-line':'Deep Haul'})[id]:fleetFits[h].name)))};
    wave.destinationSystemId=destinationFor(world,wave,()=>true);
    if(!fleetTrafficAdmission(world,wave.members.length)){
      wave.gatePhase=null;wave.seconds=waveEnd(wave)+travelTime;
    }
    world.fleetWaves.push(wave);
  }
  // Scheduled services return to their home port. Independent wandering fleets
  // alone gradually drift away from lightly connected capitals such as Sol.
  for(const [home,world] of region){
    const {services}=trafficProfile(home);
    if(!services || !neighbors[home] || world.tradeRestricted || world.dockingClosed)continue;
    const links=neighbors[home].filter(id=>region.has(id) && !region.get(id).tradeRestricted && !region.get(id).dockingClosed);
    const trunk=links.filter(id=>trafficProfile(id).shipBudget>=7);
    const stops=trunk.length?trunk:links;
    if(!stops.length)continue;
    for(let i=0;i<services;i++){
      const register='fleet-'+home+'-service-'+i;
      if(existing.has(register))continue;
      const other=stops[i%stops.length];
      const here=i%2?region.get(other):world;
      const wave=createWave(world,register,0,{scheduled:true,lawful:alliedPorts.has(home)||alliedPorts.has(other),freight:regularFreight(register,home)});
      wave.serviceHome=home;
      prepareServiceCrew(wave,home);
      wave.itinerary=[home,other];
      wave.destinationSystemId=here===world?other:home;
      wave.originSystemId=wave.destinationSystemId;
      const profile=trafficProfile(here.systemId);
      const visible=here.fleetWaves.filter(w=>w.seconds<waveEnd(w));
      const occupied=visible.reduce((n,w)=>n+w.members.length,localTrafficCount(here));
      const lane=Array.from({length:profile.lanes},(_,j)=>j).find(j=>visible.every(w=>w.lane!==j));
      if(fresh && lane!==undefined && occupied+wave.members.length<=shipBudgetFor(here.systemId,here.warLevel ?? 0) &&
        fleetTrafficAdmission(here,wave.members.length)){
        wave.lane=lane;
        wave.seconds=8+((i*27+hash(home)%67)%88);
      } else wave.seconds=waveEnd(wave)+travelTime;
      here.fleetWaves.push(wave);
    }
  }
}

function prepareServiceCrew(wave,home){
  const limit=trafficProfile(home).serviceSize;
  if(limit)wave.members=wave.members.slice(0,limit);
  // Exchange and relief tenders fly under civil charter. National shipyards
  // supply their hulls, but merchant guards do not seek out a naval war.
  if(alliedPorts.has(home) && trafficRules.contracts[wave.contractId].role==='civilian')wave.faction='civilian';
}

function createWave(world,register='fleet-'+world.systemId,crossings=0,{scheduled=false,lawful=false,freight=false}={}) {
  const id=world.systemId,local=culture(id),authority=resolveSystemAuthority(id,{year:world.campaignYear,belligerents:world.belligerents});
  const cultural=navies[local] ? local : alliedPorts.has(id) ?
    ({epsilon:'centauri',new_harbor:'narn',wayfarer:'narn',riftwatch:'minbari',copper_exchange:'civilian'})[id] : 'civilian';
  const seed=hash(id);
  const identity=register+(crossings?'-shift-'+crossings:'');
  // A wave commissioned or re-shifted inside an allied hub is never born an outlaw there: outlaws stay in the frontier (round 3).
  const hub=lawful||alliedPorts.has(id);
  const rolled=rollFleetContract(id,identity,cultural,undefined,world.warLevel ?? 0,world.security ?? 0,{scheduled,lawful:hub,freight,year:world.campaignYear});
  const faction=rolled.contractId==='patrol'&&authority.occupation?authority.authorityFaction:cultural;
  const {contractId,hulls}=faction===cultural?rolled:rollFleetContract(id,identity,faction,undefined,world.warLevel ?? 0,world.security ?? 0,{scheduled,lawful:hub,year:world.campaignYear});
  const civil=trafficRules.contracts[contractId].role==='civilian';
  const registration=civil?faction:'outlaw';
  const callSigns=['Amber Passage','Commerce Star','Daybreak Carrier','Outer Marker','Union Tau Ceti'];
  const wave={id:register,faction:registration,contractId,lane:0,crossings,originSystemId:null,gateRevision:3,
    seconds:8+seed%36,members:hulls.map((hullId,i)=>{
      const name=!fleetFits[hullId].weapon ? callSigns[(hash(identity)+i)%callSigns.length] :
        (factionNames[registration] ?? 'Independent')+' '+fleetFits[hullId].name;
      return member(identity+'-'+i,hullId,name);
    })};
  // Routing keeps the local culture's eligibility, so an influenced patrol never loses its destination.
  wave.destinationSystemId=destinationFor(world,wave,()=>true);
  return wave;
}

export function initializeFleets(world) {
  world.fleetWaves ??= culture(world.systemId) ? [createWave(world)] : [];
  for(const wave of world.fleetWaves) {
    // Migration for v7 saves that still contain the old recurring Gorash route.
    if(wave.id==='shadow-strike')wave.retireAfter=Math.min(wave.retireAfter??(wave.crossings??0),wave.crossings??0);
    // Older campaigns keep their captain, equipment, route progress and current condition.
    wave.contractId ??= wave.members.some(c=>c.kind==='freighter')?'supply':'patrol';
    if(wave.gateRevision===3)continue;
    if(wave.gateRevision===2){
      if(wave.gatePhase==='departure' || wave.seconds>=44)wave.seconds+=departureAt-44;
      wave.gateRevision=3;
      continue;
    }
    if(wave.gateRevision===1 && wave.gatePhase==='departure') {
      const oldEnd=44+vortexSeconds+Math.max(...wave.members.map((craft,i)=>i*4.2+(craft.routeDelay ?? 0)));
      if(wave.seconds>=oldEnd)wave.seconds=arrivingUntil(wave)+departureAt+(wave.seconds-oldEnd);
      else wave.seconds=Math.min(wave.seconds,prepareDeparture);
    } else if(wave.gateRevision!==1) {
      // Rejoin local traffic from saves with off-axis jump points.
      wave.seconds=7;
    }
    wave.gateRevision=3;
    for(const craft of wave.members)Object.assign(craft,{routeDelay:0,returningToRoute:false});
  }
}

// The armed ships of a route wave that are out in the system: through the gate, not yet leaving and not under a carrier's orders.
function wingInSystem(wave,handled){
  return wave.members.filter((craft,i)=>{
    const seconds=effectiveTime(wave,i);
    return fleetFits[craft.hullId]?.weapon && seconds>vortexSeconds && seconds<waveDuration && !(handled&&handled.has(craft));
  });
}

export function convoyUnderFire(world,victim,pilot,{localFactionOnly=false}={}) {
  const wave=world.fleetWaves?.find(group=>group.members.includes(victim));
  if(!wave)return;
  const guards=wave.members.filter(c=>fleetFits[c.hullId]?.weapon && !c.destroyed && !c.disabled);
  // A game room is one cooperative wing. Only pilots present, flying and within
  // the encounter perimeter are identified as part of the attack.
  const wing=[pilot,...[...world.pilots.values()].filter(p=>p!==pilot && !p.docked && !p.jump && !p.disabled && !p.trainingRecoverySeconds &&
    Math.hypot(p.x-victim.x,p.y-victim.y,p.z-victim.z)<1500)];
  guards.forEach((craft,i)=>{
    const target=wing[i%wing.length];
    if(!craft.alertSeconds || craft.aggressor!==target.id)craft.responseDelay=craft.flightCrew?.reaction ?? .8;
    craft.aggressor=target.id;craft.alertSeconds=28;craft.defendingWing=wing.map(p=>p.id);
    craft.startedFightWith=target.id;// a wingmate defending its wing: answering it is self-defence for the whole fight (npc-engagement.mjs)
    if(localFactionOnly&&target===pilot)craft.provokedBy=pilot.id;
    craft.npcTarget=null;
  });
  if(!isRouteFleetWave(world,wave))launchCapitalFighters(world,wave,wing);
  alertPatrols(world,wave,wing,{localFactionOnly});
  if(wave.escapeApproach || wave.gatePhase==='departure' || !wave.destinationSystemId)return;
  if(wave.gatePhase==='arrival'){wave.freightDistress=true;return;}
  evacuateFreight(world,wave);
}

function evacuateFreight(world,wave){
  wave.freightDistress=false;
  const freight=wave.members.filter(c=>c.kind==='freighter' && !c.destroyed && !c.disabled);
  for(const craft of freight){
    const alone=wave.members.length===1;
    const escape=alone?wave:{...wave,id:'escape-'+craft.id,members:[craft],faction:'civilian',retireAfter:wave.crossings+1};
    if(!alone){wave.members.splice(wave.members.indexOf(craft),1);world.fleetWaves.push(escape);}
    Object.assign(escape,{seconds:departureQueue-1,gatePhase:null,waitingForGate:false,escapeApproach:true});
    Object.assign(craft,{alertSeconds:0,aggressor:null,routeDelay:0,returningToRoute:true});
  }
}

const shadowAmbushInterval=480;
function advanceShadowAmbush(world,dt){
  if(world.systemId!=='gorash')return;
  const wave=world.fleetWaves.find(group=>group.shadowAmbush);
  if(wave){
    const craft=wave.members[0];
    if(!world.shadowWar)wave.shadowAmbush.retire=true;
    else if(!craft.aggressor)craft.npcTarget=wave.shadowAmbush.targetId;
    return;
  }
  if(!world.shadowWar)return;
  if(world.fleetWaves.some(group=>group.id==='shadow-strike'))return;
  if(![...(world.traffic??[]),...(world.ambientTraffic??[])].some(ship=>ship.missionEntity&&!ship.destroyed)){
    const pilots=[...world.pilots.values()].filter(p=>!p.docked&&!p.disabled&&!p.jump&&!p.trainingRecoverySeconds);
    if(!pilots.length)return;
    const ships=[...(world.traffic??[]),...(world.ambientTraffic??[]),...world.fleetWaves.flatMap(group=>group.members)];
    const eligible=ships.filter(craft=>{
      const faction=craft.fleetFaction??craft.faction;
      return faction!=='shadow'&&fleetFits[craft.hullId]?.weapon&&!craft.disabled&&!craft.destroyed&&
        opposingFactions(world,'shadow',faction)&&!inProtectedSpace(world,craft);
    });
    if(!eligible.length)return;
    world.shadowAmbushClock=(world.shadowAmbushClock??0)+dt;
    if(world.shadowAmbushClock<shadowAmbushInterval)return;
    const site=encounterSites(world).find(entry=>entry.id==='off-lane');
    if(!site){world.shadowAmbushClock=shadowAmbushInterval-30;return;}
    let anchor;
    let placement;
    try{anchor=resolveEncounterSite(site,{world,seed:'gorash-shadow-ambush'});}catch{world.shadowAmbushClock=shadowAmbushInterval-30;return;}
    const targets=eligible.map(craft=>({craft}))
      .filter(({craft})=>
        Math.hypot(craft.x-anchor.position[0],craft.y-anchor.position[1],craft.z-anchor.position[2])<9500)
      .sort((a,b)=>Math.hypot(a.craft.x-anchor.position[0],a.craft.y-anchor.position[1],a.craft.z-anchor.position[2])-
        Math.hypot(b.craft.x-anchor.position[0],b.craft.y-anchor.position[1],b.craft.z-anchor.position[2]));
    if(!targets.length){world.shadowAmbushClock=shadowAmbushInterval-30;return;}
    const selected=targets[0].craft,away=[anchor.position[0]-selected.x,anchor.position[1]-selected.y,anchor.position[2]-selected.z];
    const length=Math.hypot(...away)||1,unit=away.map(value=>value/length),distance=1800;
    const offset=[anchor.orientation.right,anchor.orientation.up,anchor.orientation.forward].map(axis=>
      (unit[0]*axis[0]+unit[1]*axis[1]+unit[2]*axis[2])*distance);
    try{placement=resolveEncounterSite(site,{world,seed:'gorash-shadow-ambush',offsets:{attack:offset}}).points.attack;}
    catch{world.shadowAmbushClock=shadowAmbushInterval-30;return;}
    world.shadowAmbushClock=0;
    const target=selected,craft=member('gorash-shadow-ambush-'+world.tick,'shadow-vessel','Shadow battlecrab');
    Object.assign(craft,{x:placement[0],y:placement[1],z:placement[2],fleetFaction:'shadow',faction:'shadow',npcTarget:target.id,
      alertSeconds:45,responseDelay:.4,status:'Closing on the patrol',motivation:'Strike an opposing warship',flightPlan:'Off-lane attack · withdraw to gate'});
    craft.yaw=Math.atan2(target.x-craft.x,target.z-craft.z);
    crewShip(craft,'shadow');commissionCaptain(craft,'civilian',charterRandom(craft.id),undefined,world.systemId);
    world.fleetWaves.push({id:'shadow-offlane-ambush',faction:'shadow',standing:true,
      shadowAmbush:{seconds:0,targetId:target.id},members:[craft]});
  }
}

// A wave's route is one spline written in the gate's aligned frame (axis along +z); a turned gate runs it there and the pose comes back.
function routePose(world,wave,seconds,slot,craft) {
  const real=world.gate;
  if(!gateYawOf(real))return alignedRoutePose(world,real,wave,seconds,slot,craft,point=>point);
  return outOfGateFrame(real,alignedRoutePose(world,alignedGate(real),wave,seconds,slot,craft,point=>intoGateFrame(real,point)));
}
function alignedRoutePose(world,gate,wave,seconds,slot,craft,toFrame) {
  const gateX=gate.x+slot.gateX,gateY=gate.y+slot.gateY;
  if(seconds<=vortexSeconds) {
    const progress=Math.max(0,seconds/vortexSeconds);
    return {x:gate.x-slot.gateX,y:gateY,z:gate.z-gateExitDistance*(1-(1-progress)**2),yaw:Math.PI,pitch:0};
  }
  if(seconds>=prepareDeparture) {
    const progress=Math.max(0,(seconds-departureAt)/vortexSeconds)**2;
    return {x:gateX,y:gateY,z:gate.z-gateApproachDistance*(1-progress),yaw:0,pitch:0};
  }
  const t=(seconds-vortexSeconds)/(prepareDeparture-vortexSeconds),a=Math.PI*2*t;
  // A broad loop leaves the mouth heading outward and returns on the reciprocal heading.
  const planetary=trafficRules.contracts[wave.contractId].plan==='planet';
  const port=world.sites.find(site=>site.kind==='port' && !site.surface) ?? gate;
  const station=stationOrigin(port,port.id==='station');
  const waypoint=toFrame(planetary?surveyFlybyWaypoint(world.gate):station);
  const waypointX=waypoint.x,waypointZ=waypoint.z;
  const waypointY=waypoint.y+(planetary?0:580)+(wave.lane || 0)*62;
  const width=(planetary?1250:620)+(wave.lane || 0)*170+hash(wave.id)%181;
  const startZ=gate.z-gateExitDistance;
  const w=(1-Math.cos(a))/2, sin=Math.sin(a);
  const arc=Math.sin(Math.PI*t), arcRate=Math.PI*Math.cos(Math.PI*t);
  const wRate=Math.PI*sin;
  // Separate the arriving and outbound streams immediately outside the
  // aperture. Both turn back onto the gate axis with a continuous tangent.
  const lane=wave.lane || 0, angle=lane===0?0:(lane%2?1:-1)*Math.ceil(lane/2)*.29;
  const taper=Math.exp(-240*w), nearGate=1050*(1-w);
  const laneBend=nearGate*(1-taper),laneRate=(-1050*(1-taper)+nearGate*240*taper)*wRate;
  const bendWidth=width*w+laneBend*Math.cos(angle);
  const widthRate=width*wRate+laneRate*Math.cos(angle);
  const bend=bendWidth*sin;
  const bendRate=bendWidth*2*Math.PI*Math.cos(a)+sin*widthRate;
  // Near the inspection site the lead makes a local circuit. Taper the orbit
  // back into the gate spline with continuous heading on both joins.
  const orbit=planetary?420:205,theta=2*a,blend=w**4;
  const blendRate=4*w**3*wRate;
  const sweepX=orbit*blend*Math.sin(theta),sweepZ=orbit*blend*Math.cos(theta);
  const sweepDX=orbit*(blendRate*Math.sin(theta)+4*Math.PI*blend*Math.cos(theta));
  const sweepDZ=orbit*(blendRate*Math.cos(theta)-4*Math.PI*blend*Math.sin(theta));
  const dx=(waypointX-gate.x)*wRate+bendRate+sweepDX;
  const dy=(waypointY-gate.y)*wRate+(2*Math.PI*Math.cos(a)*laneBend+sin*laneRate)*Math.sin(angle);
  const clearance=width+450;
  const z=startZ+(waypointZ-startZ)*w-clearance*arc*(1-w)+sweepZ;
  const dzdt=(waypointZ-startZ)*wRate-clearance*(arcRate*(1-w)-arc*wRate)+sweepDZ;
  const yaw=Math.atan2(dx,dzdt),pitch=Math.atan2(dy,Math.hypot(dx,dzdt));
  const spread=transitEase(Math.min(t,1-t)/.14);
  const lateral=slot.gateX+(slot.cruiseX-slot.gateX)*spread;
  const phase=craft.flightCrew.phase+seconds*.11;
  const escort=craft!==wave.members[0] ? spread : 0;
  const motion=cruiseMotion(slot.motion,seconds,slot.cruiseX,slot.gateX);
  const stationKeeping=lateral+escort*motion.x;
  const trail=escort*(motion.t+(slot.cruiseT ?? 0));
  return {x:gate.x+(waypointX-gate.x)*w+bend+sweepX+stationKeeping*Math.cos(yaw)+trail*Math.sin(yaw),
    y:gate.y+(waypointY-gate.y)*w+sin*laneBend*Math.sin(angle)+slot.gateY*(1-spread)+(slot.cruiseY ?? 0)*spread+escort*motion.y,
    z:z-stationKeeping*Math.sin(yaw)+trail*Math.cos(yaw),yaw:yaw+escort*.09*Math.cos(phase),pitch:pitch+escort*.035*Math.sin(phase)};
}

function waveEnd(wave){
  const fighterWave=hasFighters(wave);
  return waveDuration+Math.max(...wave.members.map(craft=>localOffset(wave,craft,fighterWave)));
}
const arrivingUntil=wave=>vortexSeconds+Math.max(...wave.members.map(craft=>wingDelay(wave,craft)));
const mobileForGate=craft=>!craft.disabled && !craft.destroyed && (craft.hull===undefined || craft.hull>0);
const readyForGate=craft=>mobileForGate(craft) && !craft.retreating && !craft.withdrawal && !craft.returningToRoute && !craft.rejoiningAfterContact;
function departureLead(wave){
  let latest=-Infinity;
  for(const [i,craft] of wave.members.entries()){
    const time=effectiveTime(wave,i);
    if(readyForGate(craft) && time<waveDuration)latest=Math.max(latest,time);
  }
  return latest;
}
// A disabled wreck keeps its physical hull and recovery state, but cannot
// reserve a future gate crossing. Unknown older hull condition stays conservative.
function gateReserved(wave){
  if(wave.gatePhase==='departure')return departureLead(wave)>=departureQueue;
  if(wave.gatePhase==='arrival')return wave.members.some(craft=>mobileForGate(craft) && wave.seconds<=vortexSeconds+wingDelay(wave,craft));
  return false;
}

export function fleetGateBusy(world) {
  return !world.tradeRestricted && !world.dockingClosed && !!world.fleetWaves?.some(gateReserved);
}

export function fleetGateActivity(world) {
  if(world.tradeRestricted || world.dockingClosed)return;
  for(const wave of world.fleetWaves ?? []) {
    if(!gateReserved(wave))continue;
    if(wave.gatePhase==='arrival')
      return wave.seconds<-.35 ? gateActivity('charging',gateChargeSweep+wave.seconds+.35,-1,'arriving') :
        gateActivity('open',wave.seconds+.35,-1,'arriving');
    if(wave.gatePhase==='departure') {
      const leadTime=departureLead(wave);
      if(leadTime>=departureAt)return gateActivity('open',leadTime-departureAt,-1,'departing');
      if(leadTime>=prepareDeparture)return gateActivity('charging',leadTime-prepareDeparture,-1,'departing');
    }
  }
}

const lastFleetPoseTime=new WeakMap();
// speedLimitOf(craft) is the hull's speed limit (npc-performance.mjs, passed in because that module imports this one's content).
export function advanceFleets(world,dt,moveAlertTraffic,followRoute,speedLimitOf) {
  initializeFleets(world);
  if(world.tradeRestricted || world.dockingClosed){planPatrolResponse(world);return;}
  ensureStandingPatrols(world);
  advanceClashes(world,dt,{moveAlertTraffic,followRoute});
  advanceFleetTrafficWindow(world,dt);
  acquireRivals(world,departureQueue);
  advanceShadowAmbush(world,dt);
  const fleetTargets=[...(world.traffic ?? []),...(world.ambientTraffic ?? []),...(world.raiders ?? []),...(world.fleetWaves ?? []).flatMap(wave=>wave.members)];
  const targetById=new Map(); // the first craft with an id, as find() would give
  for(const other of fleetTargets)if(!targetById.has(other.id))targetById.set(other.id,other);
  for(const wave of [...world.fleetWaves]) {
    if(wave.shadowAmbush){
      const craft=wave.members[0];
      wave.shadowAmbush.seconds=(wave.shadowAmbush.seconds??0)+dt;
      if(craft.destroyed){wave.shadowAmbush.wreckSeconds=(wave.shadowAmbush.wreckSeconds??0)+dt;
        if(wave.shadowAmbush.wreckSeconds>=10)world.fleetWaves=world.fleetWaves.filter(other=>other!==wave);
        continue;}
      if(craft.disabled){
        const nearby=[...world.pilots.values()].some(pilot=>!pilot.docked&&!pilot.jump&&!pilot.trainingRecoverySeconds&&
          Math.hypot(pilot.x-craft.x,pilot.y-craft.y,pilot.z-craft.z)<2000);
        if(!nearby){craft.disabledAt??=wave.shadowAmbush.seconds;
          if(wave.shadowAmbush.seconds-craft.disabledAt>trafficRules.patrols.disabledLingerSeconds){craft.destroyed=true;craft.hull=0;}}
        continue;
      }
      const target=[...(world.traffic??[]),...(world.ambientTraffic??[]),...(world.fleetWaves??[]).flatMap(other=>other===wave?[]:other.members)]
        .find(other=>other.id===wave.shadowAmbush.targetId && !other.disabled && !other.destroyed);
      if(craft.aggressor)craft.npcTarget=null;// answering an attack takes priority over the pass
      else craft.npcTarget=target?.id??null;
      if((!target&&!craft.aggressor) || !world.shadowWar || wave.shadowAmbush.retire ||
        wave.shadowAmbush.seconds>=38 || craft.hull<craft.maxHull*.25)craft.retreating=true;
      if(craft.retreating){if(retreat(world,craft,dt,followRoute)){craft.destroyed=true;craft.hull=0;world.fleetWaves=world.fleetWaves.filter(other=>other!==wave);}continue;}
      moveAlertTraffic(world,craft,dt);
      continue;
    }
    const hasCarrier=!wave.exit&&!isRouteFleetWave(world,wave)&&wave.members.some(ship=>fleetFits[ship.hullId]?.fighterComplement||ship.carrierSlot!==undefined);
    const departing=hasCarrier&&!wave.standing&&(wave.gatePhase==='departure'||wave.waitingForGate||
      wave.members.some((ship,i)=>mobileForGate(ship)&&effectiveTime(wave,i)+dt>=departureQueue));
    const handled=hasCarrier&&stepNavyCarriers(world,wave,dt,targetById,departing);
    if(wave.standing){advanceStandingWave(world,wave,dt,{moveAlertTraffic,followRoute,handled});continue;}
    if(wave.escapeApproach){
      const craft=wave.members[0];
      if(craft.destroyed){wave.escapeApproach=false;wave.seconds=waveEnd(wave);continue;}
      const approach={...gatePoint(world.gate,0,0,-gateApproachDistance),yaw:gateYaw(world.gate,0),pitch:0};
      const before={x:craft.x,y:craft.y,z:craft.z};
      followRoute(craft,approach,dt,craft.hullId==='bulk-freighter'?75:100);
      if(dt>0)Object.assign(craft,{vx:(craft.x-before.x)/dt,vy:(craft.y-before.y)/dt,vz:(craft.z-before.z)/dt});
      if(craft.returningToRoute || world.fleetGateBlocked || fleetGateBusy(world) || capitalWaiting(world) || arrivalWaiting(world))continue;
      wave.escapeApproach=false;wave.seconds=prepareDeparture;wave.gatePhase='departure';
    }
    const end=waveEnd(wave);
    const leadTime=departureLead(wave);
    // A destroyed escort's timetable, or a warship still fighting to rejoin its route, cannot hold an empty gate.
    if(wave.gatePhase==='departure' && leadTime+dt<departureQueue)wave.gatePhase=null;
    if(wave.gatePhase==='arrival' && wave.seconds>arrivingUntil(wave)){
      wave.gatePhase=null;
      if(wave.freightDistress){evacuateFreight(world,wave);continue;}
    }
    const recalling=departing&&handled.size>0;
    if(!recalling && !wave.gatePhase && leadTime+dt>=departureQueue) {
      if(!world.fleetGateBlocked && !fleetGateBusy(world) && !capitalWaiting(world) && !arrivalWaiting(world))wave.gatePhase='departure';
      else wave.waitingForGate=true;
    }
    if(wave.gatePhase==='departure')wave.waitingForGate=false;
    let step=recalling || merchantHolding(wave) ? 0 : wave.waitingForGate ? Math.max(0,Math.min(dt,departureQueue-leadTime)) : dt;
    if(step>0)step=stayStep(wave,leadTime,dt,step);
    if(wave.seconds<end+travelTime+2)wave.seconds+=step;
    if(wave.seconds>=end && !wave.members.some(craft=>craft.alertSeconds || craft.returningToRoute))continue;
    // cruise -> engaged -> reforming -> cruise (fleet-stance.mjs). Held in the gate mouth, where nobody fights.
    const stance=stepStance(wave,dt,{contact:waveContact(world,wave),suspended:wave.gatePhase==='arrival' || wave.gatePhase==='departure',
      formed:wave.members.every(craft=>craft.destroyed || craft.disabled || !craft.returningToRoute)});
    if(stance==='reforming' && !wave.reformEq){
      // The group re-forms around one shared route time, so no ship rejoins the script ahead of or behind its leader.
      wave.reformEq=true;
      const fighting=wave.members.filter(craft=>fleetFits[craft.hullId]?.weapon && !craft.destroyed && !craft.disabled);
      const delay=Math.max(0,...fighting.map(craft=>craft.routeDelay ?? 0));
      for(const craft of fighting)craft.routeDelay=delay;
    }else if(stance==='engaged')wave.reformEq=false;
    for(const [i,craft] of wave.members.entries()) {
      if(handled&&handled.has(craft))continue;
      craft.fleetFaction=wave.faction;
      crewShip(craft,craft.kind==='freighter'?'civilian':wave.faction);
      const rule=trafficRules.contracts[wave.contractId];
      if(!craft.captainTier)commissionCaptain(craft,rule.role,charterRandom(craft.id),undefined,world.systemId);
      const seconds=effectiveTime(wave,i);
      const holding=craft.alertSeconds || craft.returningToRoute;
      if(seconds<0 || (seconds>=waveDuration && !holding) || craft.disabled)continue;
      const {x,y,z}=craft;
      const inGate=seconds<=vortexSeconds || (wave.gatePhase==='departure' && seconds>=prepareDeparture);
      craft.inTransit=inGate;
      if(inGate)craft.npcTarget=null;
      // Hostile ships attack a visible pilot inside sensor range; a navy only when the pilot is on the other side (npc-engagement.mjs).
      const fit=fleetFits[craft.hullId];
      if(fit?.weapon && !inGate && !wave.gatePhase)acquirePilotTarget(world,craft,fleetWeapons[fit.weapon].range,{pirate:rule.role==='pirate',smuggler:rule.role==='smuggler',wing:wingInSystem(wave,handled)});
      // Breaking off (below the hull threshold): fly to the jumpgate and leave. It stays a target until it is gone.
      if(craft.retreating){
        if(retreat(world,craft,dt,followRoute)){craft.destroyed=true;craft.hull=0;craft.departed=true;}
        continue;
      }
      let engaged=!inGate && moveAlertTraffic(world,craft,dt);
      // Engaged: every armed ship flies its own combat AI; one without a target holds near its position until the group reforms.
      if(!engaged && !inGate && stance==='engaged' && fleetFits[craft.hullId]?.weapon && !craft.destroyed){loiter(craft,dt);engaged=true;}
      const lastPose=lastFleetPoseTime.get(craft);
      // Rebased schedules place a ship at a new route position in one tick.
      // The segment between the two positions was never flown.
      if (!engaged && !holding && (lastPose===undefined || Math.abs(seconds-lastPose-step)>1e-5)) {
        (world.routePlacements ??= new Set()).add(craft);
      }
      lastFleetPoseTime.set(craft,seconds);
      if(!engaged)followRoute(craft,routePose(world,wave,Math.min(waveDuration,seconds),slotFor(wave,i),craft),dt,105*shipSpeedScale);
      if(step>0 && !engaged && !craft.returningToRoute && seconds>=departureAt*.49 && seconds<=departureAt*.54 &&
        rule.plan==='station')exchangeConsignment(world,craft,wave.crossings,wave.destinationSystemId);
      if(engaged || craft.returningToRoute)craft.routeDelay=(craft.routeDelay ?? 0)+step;
      if(!dt)continue;
      if(seconds<dt) {
        const velocity=gateExitDistance/vortexSeconds;
        Object.assign(craft,{vx:Math.sin(craft.yaw)*velocity,vy:0,vz:Math.cos(craft.yaw)*velocity});
      } else {
        // A rebased schedule (world.routePlacements) teleports the ship, and the displacement over one tick is no real speed. The derived
        // velocity is capped at the hull's own speed limit, so a placement can never hand shots a fantasy velocity to inherit.
        // (Keeping the previous velocity on placement ticks was tried and broke escape-wave crossings: some waves are re-placed every
        // tick and their movers read this velocity.)
        const vx=(craft.x-x)/dt,vy=(craft.y-y)/dt,vz=(craft.z-z)/dt,limit=speedLimitOf?.(craft)??Infinity,speed=Math.hypot(vx,vy,vz);
        const k=speed>limit&&limit>0?limit/speed:1; // a rebased route can still jump the ship a short way past its last pose
        Object.assign(craft,{vx:vx*k,vy:vy*k,vz:vz*k});
      }
    }
  }
}

export function fleetMemberView(world,craft) {
  const wave=world.fleetWaves?.find(w=>w.members.includes(craft));
  const target=craft.npcTarget && [...(world.ambientTraffic ?? []),...(world.raiders??[]),...(world.fleetWaves??[]).flatMap(group=>group.members)].find(other=>other.id===craft.npcTarget);
  if(!wave)return {faction:craft.faction,captain:craft.flightCrew?.captain,routeStatus:target?'Engaging '+target.name:undefined};
  if(wave.standing){
    const port=world.sites.find(site=>site.kind==='port' && !site.surface);
    const duty=patrolOrder(world,craft)?.mode;
    const escaping=wave.clashId!==undefined&&craft.kind==='freighter';
    const status=craft.inTransit&&craft.missionVortex?'Emerging from a jump point':
      craft.withdrawal||craft.retreating||escaping?exitStatus(craft):target?'Engaging '+target.name:
      duty==='repair'?'Delivering repairs':duty==='supply'?'Delivering supplies':duty==='defend'?'Responding to distress':
      duty==='watch'?'Checking transponder':duty==='escort'?'Escorting an ally':duty==='challenge'?'Intercepting hostile ship':wave.clashId!==undefined?(world.clash?.field?'Holding the field':wave.stance==='engaged'?'Fleet engagement':'Holding position'):
      craft.visitorOf?'Earthforce capital on a station call':
      wave.stance==='engaged'?'Engaged':wave.stance==='reforming'?'Reforming the patrol':wave.security?'Security patrol':wave.occupation?'Occupation patrol':'Station patrol';
    return {faction:wave.faction,captain:craft.flightCrew?.captain,phase:'on-station',routeStatus:status,
      motivation:craft.withdrawal||craft.retreating?'Leave the system':wave.clashId!==undefined?(routeScene(wave.clashRow)?.title??'Fight for '+(factionNames[wave.faction] ?? wave.faction)+' in the war'):craft===wave.members[0]?'Guard '+(port?.name ?? 'the station'):'Cover '+wave.members[0].name,
      flightPlan:craft.withdrawal||craft.retreating||escaping?(craft.withdrawal==='jump'?'Jump point departure':'Jumpgate departure'):wave.clashId!==undefined?'Battle line':'Patrol loop · '+(port?.name ?? 'station'),formation:wave.shape,stance:wave.stance};
  }
  const seconds=effectiveTime(wave,wave.members.indexOf(craft));
  const phase=wave.originSystemId && seconds<7?'arriving':seconds>waveDuration-8?'departing':'on-station';
  const system=phase==='arriving' ? wave.originSystemId : wave.destinationSystemId;
  const rule=trafficRules.contracts[wave.contractId ?? 'supply'];
  const port=world.sites.find(site=>site.kind==='port' && !site.surface);
  const destination=systemNames[wave.destinationSystemId] ?? 'local gate';
  const waypoint=rule.plan==='station'?(port?.name ?? 'main station'):'planetary limb';
  const motivation=wave.id==='shadow-strike'?'Hunt Narn warships on the Gorash frontier':
    wave.id==='ranger-courier'?'Carry Ranger intelligence to the next relay':craft===wave.members[0]?rule.motivation:'Cover '+wave.members[0].name;
  return {faction:craft.kind==='freighter' ? 'civilian' : wave.faction,originSystemId:wave.originSystemId,
    motivation:wave.retireAfter!==undefined?'Leave the system':motivation, flightPlan:wave.retireAfter!==undefined?'Jumpgate departure':waypoint+' → '+destination,
    merchant:merchantAvailable(wave,craft) && !!merchantStock(world,craft),captain:craft.flightCrew?.captain,freight:craft.manifest && craft.cargoStock?craft.cargoStock+' crates of '+craft.manifest.name.toLowerCase():undefined,
    destinationSystemId:wave.destinationSystemId,phase,
    routeStatus:wave.retireAfter!==undefined?'Withdrawing to the jumpgate':wave.escapeApproach?'Escaping to the jumpgate':target?'Engaging '+target.name:wave.waitingForGate?'Holding for gate clearance':phase==='on-station'?(wave.itinerary && craft.manifest?'Freight run to '+destination:rule.plan==='planet'?'Planetary flyby':'Station flyby'):system ? (phase==='arriving'?'Arriving from ':'Bound for ')+systemNames[system] :
      (phase==='departing'?'Entering hyperspace':'On local assignment')};
}

function localTrafficCount(world){
  // Include resident pilots, mission ships and disabled prizes retained in
  // the system. An incoming patrol waits for room instead of evicting them.
  return [world.traffic,world.ambientTraffic,world.raiders].reduce((count,ships)=>
    count+(ships?.filter(ship=>!ship.destroyed).length ?? 0),0);
}

export function transferFleetWaves(region,gateBlocked=()=>false) {
  let retiredService=false;
  const open=id=>{
    const world=region.get(id);
    return world && !world.tradeRestricted && !world.dockingClosed;
  };
  for(const [systemId,world] of region) {
    if(!open(systemId))continue;
    for(const wave of [...world.fleetWaves ?? []]) {
      if(wave.standing)continue;
      if(wave.seconds>=waveEnd(wave)+travelTime && wave.crossings>=wave.retireAfter){
        world.fleetWaves=world.fleetWaves.filter(other=>other!==wave);
        retiredService ||= !!wave.serviceHome;
        continue;
      }
      if(regularGeneratedNavyPatrol(wave) && wave.destinationSystemId &&
        !eligible(wave.faction,wave.destinationSystemId,world,wave)){
        wave.destinationSystemId=destinationFor(world,wave,open);
        if(!wave.destinationSystemId)continue;
      }
      if(wave.destinationSystemId && !open(wave.destinationSystemId))wave.destinationSystemId=destinationFor(world,wave,open);
      if(wave.seconds<waveEnd(wave)+travelTime)continue;
      // A separated freighter serves its destination port, then returns to
      // dispatch. Repeated ambushes cannot accumulate permanent extra routes.
      if(wave.crossings>=wave.retireAfter){
        world.fleetWaves=world.fleetWaves.filter(other=>other!==wave);
        continue;
      }
      if(wave.faction==='shadow' && !world.shadowWar){
        world.fleetWaves=world.fleetWaves.filter(other=>other!==wave);
        continue;
      }
      if(!wave.destinationSystemId)wave.destinationSystemId=destinationFor(world,wave,open);
      if(regularGeneratedNavyPatrol(wave)&&!wave.destinationSystemId)continue;
      const next=region.get(wave.destinationSystemId) ?? world;
      initializeFleets(next);
      const profile=trafficProfile(next.systemId);
      const dockedWaves=next.fleetWaves.filter(other=>other!==wave && other.seconds<waveEnd(other));
      const replacement=wave.id.startsWith('fleet-') && (wave.crossings+1)%trafficRules.refreshAfterLegs===0 &&
        wave.members.every(c=>!c.boardable && !c.disabled && !c.destroyed && c.hull===c.maxHull && c.armor===c.maxArmor);
      const newShift=replacement?createWave(next,wave.id,wave.crossings+1,{scheduled:!!wave.serviceHome,
        lawful:!!wave.serviceHome&&!!wave.itinerary?.some(id=>alliedPorts.has(id)),freight:regularFreight(wave.id,wave.serviceHome)}):null;
      if(newShift && wave.serviceHome)prepareServiceCrew(newShift,wave.serviceHome);
      const arrivingShips=(newShift ?? wave).members.filter(c=>!c.destroyed || (c.missedLeg && !c.launchedComplement)).length;
      const alongside=dockedWaves.reduce((total,other)=>total+other.members.filter(c=>!c.destroyed).length,localTrafficCount(next));
      if(alongside+arrivingShips>shipBudgetFor(next.systemId,next.warLevel ?? 0))continue;
      const admission=fleetTrafficAdmission(next,arrivingShips,{allowOverflow:true});
      if(!admission)continue;
      const available=Array.from({length:profile.lanes},(_,i)=>i).find(lane=>dockedWaves.every(other=>other.lane!==lane));
      if(available===undefined || gateBlocked(next) || fleetGateBusy(next) || next.fleetGateBlocked || capitalWaiting(next) || arrivalWaiting(next))continue;
      if(admission==='overflow')consumeFleetTrafficWindow(next);
      world.fleetWaves=world.fleetWaves.filter(other=>other!==wave);
      wave.originSystemId=systemId;
      wave.crossings++;
      if(newShift)Object.assign(wave,{contractId:newShift.contractId,members:newShift.members,faction:newShift.faction});
      wave.destinationSystemId=destinationFor(next,wave,open);
      wave.lane=available;
      wave.seconds=-gateChargeSweep-.35;
      wave.gatePhase='arrival';
      wave.waitingForGate=false;
      delete wave.stayExtra;delete wave.heldSeconds; // each crossing draws its own stay
      // Honor previous damage across arrival. Destroyed members are replenished
      // after the next leg in formation, with no duplicate contact in the origin.
      wave.members=wave.members.map((craft,i)=>craft.destroyed && craft.missedLeg && !craft.launchedComplement ?
        member(wave.id+'-'+i+'-relief-'+wave.crossings,craft.hullId,craft.name) :
        {...craft,aggressor:null,npcTarget:null,defendingWing:null,alertSeconds:0,returningToRoute:false,
          missedLeg:!!craft.destroyed && !craft.launchedComplement,routeDelay:0});
      next.fleetWaves.push(wave);
    }
  }
  if(retiredService)commissionNpcRoutes(region,region.values().next().value?.shadowWar);
}
