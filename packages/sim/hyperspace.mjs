import content from '../../content/systems/hyperspace.json' with {type:'json'};
import launch from '../../content/systems/launch40.json' with {type:'json'};
import {getFittingOutfit,resolvePilotLoadoutSafe} from './flight-content.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {beamDistance,combineTraits,cruiseMps,laneMetres,laneState,laneView,lockRangeOf,metresPerMilli,noTraits} from './hyperspace-lane.mjs';
import {slipstreamTraits} from './unique-traits.mjs';
import {navView} from './hyperspace-beacons.mjs';
import {signalsOf} from './hyperspace-sites.mjs';
import {hyperLockRangeM} from './hyperspace-pull.mjs';

// Hyperspace travel, phases P0 and P1 (docs/reviews/hyperspace-travel-contract.md).
// This module is pure data and arithmetic: content, ratings, the transit formula, the instance model and its
// progress. It never moves a ship between worlds; gate-pilot-transit.mjs does that. Progress is an integer
// number of milli lane units, so a saved transit replays the same events on the same ticks.

export const hyperContent=content;
export const secondsPerLane=content.secondsPerLane;
export const floorSeconds=content.floorSeconds;
export const exitLeadSeconds=content.exitLeadSeconds;
export const holdSeconds=content.holdSeconds;
export const MILLI=1000;
export {laneState,noTraits};
export const windowMilli=Math.round(content.windowLu*MILLI);
const hazards=['quiet','debris','storm'];
const beacons=['relay','plain','dead'];

export const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;

// --- Content -------------------------------------------------------------------------------------------

export function launchEdgeKeys(source=launch) {
  const ids=new Map(source.systems.map(system=>[system.key,system.id]));
  return source.edges.map(([a,b])=>edgeKey(ids.get(a),ids.get(b)));
}

// Every problem with the lane content, as readable strings. Empty when the content is valid.
export function hyperspaceProblems(data=content,source=launch) {
  const problems=[];
  const bad=(condition,text)=>{if(!condition)problems.push(text);};
  const finitePositive=value=>Number.isFinite(value) && value>0;
  bad(data?.version===1,'version must be 1');
  const lanePart=data?.lane;
  bad(lanePart && finitePositive(lanePart.metresPerLu) && finitePositive(lanePart.lock?.ranges?.none) && finitePositive(lanePart.skip?.speedMult),'lane section is incomplete');
  const helm=lanePart?.helm;
  bad(finitePositive(helm?.autoRangeM) && finitePositive(helm?.missedExitSeconds),'exit window must be positive');
  const pull=lanePart?.pull;
  bad(finitePositive(pull?.radiusM) && finitePositive(pull?.lateralMaxMps) && finitePositive(pull?.lateralGainPerS) && finitePositive(pull?.carryRampFraction) && pull.carryRampFraction<=1 &&
    helm?.autoRangeM<pull.radiusM,'beam pull section is incomplete or the exit window is wider than the pull');
  for(const [id,range] of Object.entries(lanePart?.lock?.ranges ?? {}))bad(finitePositive(range),'lock range '+id);
  const zones=data?.zones;
  const bounds=[zones?.clearM,zones?.fadingM,zones?.lostM,zones?.edgeM];
  bad(bounds.every(finitePositive) && bounds.every((bound,i)=>i===0 || bound>bounds[i-1]) && finitePositive(zones?.staleSeconds),'zones must have rising radii');
  for(const id of ['clear','fading','lost','edge'])bad(finitePositive(zones?.radarRange?.[id]) && zones.radarRange[id]<=1 && finitePositive(zones?.haze?.[id]),'zone '+id+' radar or haze');
  const ambush=data?.ambush;
  bad(ambush && ['scale','cargoDivisor','cargoMin','cargoMax','cap','warnSeconds','minFightSeconds','leadLu','spawnAheadM','spawnSpreadM','scoutRangeM','fireDelaySeconds','maxSeconds','heavyCentauriWing'].every(key=>finitePositive(ambush[key])) &&
    Number.isFinite(ambush.minWar) && Number.isFinite(ambush.skipBonus) && ambush.skipBonus>=0 && ambush.cap<=1 && ambush.cargoMin<=ambush.cargoMax &&
    Array.isArray(ambush.atFraction) && ambush.atFraction.length===2 && ambush.atFraction[0]>0 && ambush.atFraction[0]<=ambush.atFraction[1] && ambush.atFraction[1]<1 &&
    Array.isArray(ambush.centauriYears) && Array.isArray(ambush.shadowYears) && ambush.attackers && finitePositive(ambush.attackers.base) && finitePositive(ambush.attackers.max),'ambush section is incomplete');
  for(const field of ['secondsPerLane','floorSeconds','exitLeadSeconds','holdSeconds','windowLu','noDriveRating'])
    bad(finitePositive(data?.[field]),field+' must be a positive number');
  const limits=data?.limits ?? {};
  for(const field of ['minLu','maxLu','coreMaxLu','frontierMinLu'])bad(finitePositive(limits[field]),'limits.'+field+' must be a positive number');
  const ids=new Set(source.systems.map(system=>system.id));
  const known=new Set(launchEdgeKeys(source));
  const frontier=new Set(data?.frontierSystems ?? []);
  for(const id of frontier)bad(ids.has(id),'frontier system '+id+' is not in launch40');
  const defaults=data?.defaults ?? {};
  bad(finitePositive(defaults.lengthLu),'defaults.lengthLu must be positive');
  bad(Number.isFinite(defaults.bendDeg) && defaults.bendDeg>=0 && defaults.bendDeg<=120,'defaults.bendDeg must be 0 to 120');
  bad(hazards.includes(defaults.hazard),'defaults.hazard is unknown');
  bad(finitePositive(defaults.corridorM),'defaults corridor must be positive');
  const edges=data?.edges ?? {};
  for(const [key,edge] of Object.entries(edges)) {
    const [a,b]=key.split(':');
    bad(known.has(key) && key===edgeKey(a,b),'edge '+key+' is not a sorted launch40 edge');
    bad(Number.isFinite(edge.lengthLu) && Math.abs(edge.lengthLu*MILLI-Math.round(edge.lengthLu*MILLI))<1e-6,key+' length must be a multiple of 0.001 LU');
    bad(edge.lengthLu>=limits.minLu && edge.lengthLu<=limits.maxLu,key+' length '+edge.lengthLu+' is outside '+limits.minLu+' to '+limits.maxLu);
    const outer=frontier.has(a) || frontier.has(b);
    if(outer)bad(edge.lengthLu>=limits.frontierMinLu,key+' is a frontier leg and must be at least '+limits.frontierMinLu+' LU');
    else bad(edge.lengthLu<=limits.coreMaxLu,key+' is a core leg and must be at most '+limits.coreMaxLu+' LU');
    if(edge.bendDeg!==undefined)bad(Number.isFinite(edge.bendDeg) && edge.bendDeg>=0 && edge.bendDeg<=120,key+' bend must be 0 to 120');
    if(edge.hazard!==undefined)bad(hazards.includes(edge.hazard),key+' hazard is unknown');
    if(edge.corridorM!==undefined)bad(finitePositive(edge.corridorM),key+' corridor must be positive');
  }
  for(const key of known)bad(Object.hasOwn(edges,key),'launch40 edge '+key+' has no length');
  for(const [id,node] of Object.entries(data?.nodes ?? {})) {
    bad(ids.has(id),'node '+id+' is not in launch40');
    bad(beacons.includes(node.beacon),'node '+id+' beacon is unknown');
  }
  // The graph must be connected.
  const adjacent=new Map([...ids].map(id=>[id,[]]));
  for(const key of known){const [a,b]=key.split(':');adjacent.get(a)?.push(b);adjacent.get(b)?.push(a);}
  const seen=new Set(),queue=[[...ids][0]];
  while(queue.length){const id=queue.pop();if(seen.has(id))continue;seen.add(id);queue.push(...(adjacent.get(id) ?? []));}
  bad(seen.size===ids.size,'the lane graph is not connected');
  return problems;
}

export function validateHyperspace(data=content,source=launch) {
  const problems=hyperspaceProblems(data,source);
  if(problems.length)throw new Error('Hyperspace content: '+problems.join('; '));
  return data;
}
validateHyperspace();

// One leg of a route, from content, with defaults for a link the lane chart has not measured.
export function legOf(a,b) {
  const edge=content.edges[edgeKey(a,b)] ?? {};
  const d=content.defaults;
  return {a,b,lengthMilli:Math.round((edge.lengthLu ?? d.lengthLu)*MILLI),bendDeg:edge.bendDeg ?? d.bendDeg,hazard:edge.hazard ?? d.hazard};
}
export const legMilli=(a,b)=>legOf(a,b).lengthMilli;
export function routeLegs(route) {
  return route.slice(1).map((id,i)=>legOf(route[i],id));
}
export function routeLengthMilli(route) {
  return routeLegs(route).reduce((sum,leg)=>sum+leg.lengthMilli,0);
}

// --- Rating and time ---------------------------------------------------------------------------------

// Hull trim: a hull's top speed stands for its drive quality, softened by a square root. A hull may author its own.
export function hullTrimOf(hull) {
  if(Number.isFinite(hull?.hyperTrim) && hull.hyperTrim>0)return hull.hyperTrim;
  const speed=hull?.drive?.driveSupportedSpeedMps;
  return Number.isFinite(speed) && speed>0?Math.sqrt(speed/250):1;
}

// Drive rating from the drive outfit: hyperRating, else the starter value.
export function driveRatingOf(outfit) {
  if(Number.isFinite(outfit?.hyperRating) && outfit.hyperRating>0)return outfit.hyperRating;
  return content.noDriveRating;
}

// Quality adds half of the speed bonus a rolled drive has over its stock grade.
export function qualityMultOf(outfit) {
  const bonus=Number.isFinite(outfit?.baseStat) && outfit?.property==='speedMultiplier'?outfit.speedMultiplier-outfit.baseStat:0;
  return 1+.5*bonus;
}

// The three factors of a resolved fit (resolvePilotLoadout result): drive rating, hull trim, rolled quality.
// Read from the fit's installed drive outfit, so no field is added to the shared fit record.
export function hyperFactorsOfFit(fit) {
  const drive=fit?.installed?.find(item=>item.socket==='drive');
  const outfit=drive && getFittingOutfit(drive.id);
  return {rating:driveRatingOf(outfit),trim:hullTrimOf(fit?.hull),quality:qualityMultOf(outfit)};
}

// The rating of a resolved fit. Solo; a wing uses the slowest member.
export function hyperRatingOfFit(fit) {
  if(!fit)return content.noDriveRating;
  const {rating,trim,quality}=hyperFactorsOfFit(fit);
  return rating*trim*quality;
}

// Lock range and combined travel traits of a resolved fit (Amendment A 20.2, 20.11). The range follows the drive outfit
// and its rolled quality; traits combine over every fitted outfit.
export function hyperLaneOfFit(fit) {
  const drive=fit?.installed?.find(item=>item.socket==='drive');
  const outfit=drive && getFittingOutfit(drive.id);
  const bonus=Number.isFinite(outfit?.baseStat) && outfit?.property==='speedMultiplier'?Math.max(0,outfit.speedMultiplier-outfit.baseStat):0;
  const list=(fit?.installed ?? []).map(item=>{const o=getFittingOutfit(item.id);return {traits:o?.hyperTraits,quality:qualityMultOf(o)};});
  return {range:lockRangeOf(drive?.id && outfit?.hyperRating?baseDriveId(drive.id):undefined,bonus),traits:slipstreamTraits(combineTraits(list),fit)}; // unique-traits hook
}
// Rolled variants (courierDrive_r1, _u) share the base drive's lock range.
export const baseDriveId=id=>id.replace(/_(r\d+|u|e)(_[a-z]{1,3}\d+)*$/,'');

export function transitSeconds(lengthMilli,rating) {
  return Math.max(floorSeconds,lengthMilli/MILLI*secondsPerLane/rating);
}

// The 20 s floor is applied by capping the rating once at entry: the same integer arithmetic then runs the whole way.
export function effectiveRating(lengthMilli,rating) {
  return Math.min(rating,lengthMilli/MILLI*secondsPerLane/floorSeconds);
}

export const milliPerSecond=rating=>rating*MILLI/secondsPerLane;

// --- Random draws (used from P6; here so the instance carries its generator) ---------------------------

function hash(text) {
  let h=2166136261;
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}
  return h>>>0;
}
export function nextRandom(instance) {
  instance.rng=(instance.rng+0x6D2B79F5)>>>0;
  let t=instance.rng;
  t=Math.imul(t^(t>>>15),t|1);
  t^=t+Math.imul(t^(t>>>7),t|61);
  return ((t^(t>>>14))>>>0)/4294967296;
}

// --- The region and its instances ---------------------------------------------------------------------

export function ensureHyper(region) {
  if(!region.hyper || typeof region.hyper!=='object')region.hyper={version:1,instances:{},nextId:1};
  return region.hyper;
}

// A pilot fighting an ambush has left the lane for a temporary combat world and has no `jump` there (flight rules treat
// `jump` as "not flying"); member.fight marks it and holds the jump record until the fight ends.
export const inHyper=pilot=>!!pilot && !!pilot.hyper && (pilot.jump?.phase==='hyperspace' || !!pilot.hyper.fight);

// The temporary combat worlds of the region's live ambushes (region.hyper.combat, never saved). A pilot in a fight is
// held by one of these, not by a region world; `locate` and the mission code use them to find the pilot.
export const combatWorlds=region=>Object.values(region?.hyper?.combat ?? {}).map(entry=>entry.world);
export const worldsOf=region=>[...region.values(),...combatWorlds(region)];
// The pilot of an instance member, wherever it is held: its home world, or the instance's combat world.
export function hyperSeat(region,instance,id) {
  const home=region.get(instance.homes[id]);
  const fighting=region.hyper?.combat?.[instance.id]?.world.pilots.get(id);
  if(fighting)return {home,pilot:fighting,member:fighting.hyper,fighting:true};
  const pilot=home?.pilots.get(id);
  return pilot?{home,pilot,member:pilot.hyper,fighting:false}:null;
}

function memberState(instance,pilot,slot,rating,base,home,lanePart) {
  const member={instance:instance.id,slot,s:0,carry:0,longitudinalOffsetM:0,u:0,v:0,du:0,dv:0,state:'lane',offSince:null,drift:0,recovery:null,
    dropAt:null,rating,ratingBase:base,cooperative:true,node:0,hold:0,home,...laneState(lanePart?.range ?? lockRangeOf(),lanePart?.traits ?? noTraits)};
  const eliteCourier=resolvePilotLoadoutSafe(pilot)?.installed.find(part=>part.id==='courierDrive_e');
  if(eliteCourier)member.eliteCourierMountId=eliteCourier.mountId;
  member.ship.vz=member.ship.speed=cruiseMps(member);
  return member;
}

// Create an instance for a batch that has just crossed an origin gate. `entries` are {pilot,rating}.
export function createInstance(region,{batch,route,entries,tick}) {
  const hyper=ensureHyper(region);
  const legs=routeLegs(route);
  const nodes=[0];
  for(const leg of legs)nodes.push(nodes.at(-1)+leg.lengthMilli);
  const total=nodes.at(-1);
  const wing=Math.min(...entries.map(entry=>entry.rating));
  const rating=effectiveRating(total,wing);
  const id='h'+hyper.nextId++;
  const instance={id,seed:hash(batch+'|'+route.join('>')+'|'+tick),route:[...route],legs,nodes,totalMilli:total,mode:'lane',
    members:[],homes:{},startTick:tick,tick,nextSlot:entries.length,
    dark:{windowIndex:0,active:null,resolved:[]},pursuit:{windowIndex:0,active:null},rng:0};
  instance.rng=instance.seed;
  hyper.instances[id]=instance;
  for(const [slot,{pilot,range,traits}] of entries.entries())attachMember(instance,pilot,slot,rating,wing,route[0],{range,traits});
  return instance;
}

// --- Joining a trip in flight (owner 2026-12-05) ---------------------------------------------------------
// Two pilots who click Leave on the same gate a few seconds apart are not a wing, but they should still share the beam. A batch that
// enters hyperspace joins the instance that left the same gate on the same route within lane.joinWindowSeconds, while that instance is
// in plain lane flight on its first leg with no ambush warned or running.
const ticksPerSecond=30;
const sameRoute=(a,b)=>a.length===b.length && a.every((id,index)=>id===b[index]);

// The existing member that a joiner should fly beside: the earliest one still on the lane (members are in entry order).
export function joinLeader(region,instance) {
  for(const id of instance.members) {
    const seat=hyperSeat(region,instance,id),member=seat?.pilot.hyper;
    if(member && !seat.fighting && !member.fight && !member.skip && member.state==='lane' && member.node===0)return seat.pilot;
  }
  return null;
}

// Returns {instance,leader} for a batch about to enter `route`, or null. `hostile(a,b)` says two pilots must not share a lane.
export function joinableInstance(region,route,pilots,hostile=()=>false) {
  const window=content.lane.joinWindowSeconds ?? 0;
  for(const instance of Object.values(region.hyper?.instances ?? {})) {
    if(!sameRoute(instance.route,route) || instance.mode!=='lane' || region.hyper.combat?.[instance.id])continue;
    // Close behind them the newcomer comes out beside the first pilot; later, or while a fight is on, at the gate, on the same trip.
    const close=instance.tick-instance.startTick<=window*ticksPerSecond &&
      !Object.values(instance.ambush?.legs ?? {}).some(record=>record.state==='warned' || record.state==='active');
    const beside=close?joinLeader(region,instance):null,leader=beside ?? instance.members.map(id=>hyperSeat(region,instance,id)?.pilot).find(pilot=>pilot?.hyper);
    if(!leader)continue;
    const others=instance.members.map(id=>hyperSeat(region,instance,id)?.pilot).filter(Boolean);
    if(others.some(other=>pilots.some(pilot=>hostile(pilot,other) || hostile(other,pilot))))continue;
    return {instance,leader,beside:!!beside};
  }
  return null;
}

// Attach a batch to a running instance behind `leader`: on the beam where the leader is, joinOffsetM behind per joiner (a column), same leg,
// waypoint count and velocity. Each joiner keeps its own drive rating (capped for the route as for a new trip): the existing members are never
// slowed. On the beam, not beside it: the beam carries a ship at cruise only inside its pull radius (150 m), and a joiner placed 150 m to the
// side was never carried, fell kilometres behind and was only an orange marker on the beam line (owner 2026-12-05).
export const joinOffsetM=150;
export function joinInstance(instance,leader,entries,beside=true) {
  const total=instance.totalMilli,base=leader.hyper,leadM=laneMetres(base);
  // Slots are never reused in a trip (a beacon belongs to its slot), so a leaver's slot does not pass to a joiner.
  instance.nextSlot ??= instance.members.length;
  for(const [index,{pilot,range,traits,rating}] of entries.entries()) {
    const member=attachMember(instance,pilot,instance.nextSlot++,effectiveRating(total,rating),rating,instance.route[0],{range,traits});
    if(!beside)continue;// at the gate, like the first pilot of a trip
    const positionM=Math.max(0,leadM-joinOffsetM*(index+1)),milli=positionM/metresPerMilli,s=Math.floor(milli);
    const node=Math.max(0,instance.nodes.findLastIndex(at=>at<=s));
    Object.assign(member,{s,carry:milli-s,longitudinalOffsetM:0,node:Math.min(node,base.node),orb:Math.min(node,base.orb ?? 0),
      u:base.u,v:base.v,du:base.du,dv:base.dv,alongVelocity:base.alongVelocity});
    member.ship=structuredClone(base.ship);
    Object.assign(member.ship,{x:member.u,y:member.v,z:positionM});
  }
}

export function attachMember(instance,pilot,slot,rating,base,home,lanePart) {
  pilot.hyper=memberState(instance,pilot,slot,rating,base,home,lanePart);
  if(!instance.members.includes(pilot.id))instance.members.push(pilot.id);
  instance.homes[pilot.id]=home;
  return pilot.hyper;
}

export function detachMember(region,pilotId) {
  const hyper=region.hyper;
  if(!hyper)return;
  for(const [id,instance] of Object.entries(hyper.instances)) {
    const at=instance.members.indexOf(pilotId);
    if(at<0)continue;
    instance.members.splice(at,1);
    delete instance.homes[pilotId];
    if(!instance.members.length){delete hyper.instances[id];delete hyper.combat?.[id];}
  }
}

export function exitIndex(instance,member) {
  return member.dropAt ?? instance.legs.length;
}

export function etaSeconds(instance,member,index=exitIndex(instance,member)) {
  return Math.max(0,(instance.nodes[index]*metresPerMilli-laneMetres(member))/cruiseMps(member));
}

// Advance one member by one tick. Returns the events it produced, in order:
// {type:'node',index} for each intermediate node passed and {type:'exit',index} when the exit node is reached.
export function stepMember(instance,member,dt,positionM=laneMetres(member)+cruiseMps(member)*dt) {
  // A ship flying with a wingmate is a little off the beam: the exit takes it anyway.
  const events=advanceMember(instance,member,positionM,true,!!member.wingLead && Math.hypot(member.u,member.v)<=2*content.lane.helm.autoRangeM);
  if(events.length || member.state!=='lane')return events;
  // A ship that flew through the exit plane wide of the beam and kept going is carried in after missedExitSeconds
  // (owner playtest 2026-12-03: stuck past a drop-out waypoint with no way to arrive). Turning back in time still works.
  const last=exitIndex(instance,member);
  if(member.node+1!==last)return events;
  const beyond=positionM-instance.nodes[last]*metresPerMilli;
  // Past the plane and still not out (too far along or too wide of the beam to exit): count. Back before the plane: reset.
  if(beyond<=0){member.missedS=0;return events;}
  member.missedS=(member.missedS ?? 0)+dt;
  return member.missedS>=content.lane.helm.missedExitSeconds ? advanceMember(instance,member,positionM,true,true) : events;
}

// Use physical position for reversible motion. The crossing index stays monotonic so a reverse pass cannot repeat customs.
export function advanceMember(instance,member,positionM,allowExit=true,carried=false) {
  if(member.state==='exiting' || member.state==='holding')return [];
  const wholeRouteM=instance.totalMilli*metresPerMilli;
  const onRouteM=Math.max(0,Math.min(wholeRouteM,positionM));
  const precise=onRouteM/metresPerMilli;
  member.s=Math.floor(precise+1e-9);
  member.carry=Math.max(0,precise-member.s);
  member.longitudinalOffsetM=positionM-onRouteM;
  const events=[];
  const last=exitIndex(instance,member);
  while(member.node<last && member.s>=instance.nodes[member.node+1]) {
    if(member.node+1===last) {
      const beyond=positionM-instance.nodes[last]*metresPerMilli;
      if(!allowExit || (!carried && Math.hypot(member.u,member.v,beyond)>content.lane.helm.autoRangeM))break;
      events.push({type:'exit',index:last});member.state='exiting';
    }
    member.node++;
    if(member.node===last)break;
    // A hop skip runs dark past a system: no node event, no customs.
    if(member.skip && member.node===member.skip.skipped)continue;
    events.push({type:'node',index:member.node});
  }
  if(member.skip && member.s>=member.skip.toS){member.skip=null;member.speedMult=1;}
  return events;
}

// Windows are bookkeeping only until P6 draws encounters from them.
export function windowIndexOf(milli) {
  return Math.floor(milli/windowMilli);
}
export function updateWindows(instance,leadMilli) {
  const index=windowIndexOf(leadMilli);
  instance.dark.windowIndex=Math.max(instance.dark.windowIndex,index);
  instance.pursuit.windowIndex=Math.max(instance.pursuit.windowIndex,index);
}

// Drop out at the next system. Returns {index,systemId} or null when the pilot is already at the exit.
export function requestDropOut(instance,member) {
  if(member.state==='exiting' || member.state==='holding' || member.skip || member.fight || !beamApproach(instance,member))return null;
  const next=member.node+1;
  if(next>=instance.legs.length)return null;
  if(member.dropAt!==null && member.dropAt<=next)return {index:member.dropAt,systemId:instance.route[member.dropAt]};
  member.dropAt=next;
  return {index:next,systemId:instance.route[next]};
}

function wingOf(region,instance,pilot) {
  const others=[];
  for(const id of instance.members) {
    if(id===pilot.id)continue;
    const other=hyperSeat(region,instance,id)?.pilot.hyper;
    if(other)others.push({id,u:other.u,v:other.v,s:other.s,carry:other.carry,longitudinalOffsetM:other.longitudinalOffsetM,
      fight:!!other.fight,skip:!!other.skip,name:hyperSeat(region,instance,id).pilot.name});
  }
  return others;
}

function beamApproach(instance,member) {
  return beamDistance(member.u,member.v,laneMetres(member),0,instance.nodes[exitIndex(instance,member)]*metresPerMilli)<=content.lane.helm.autoRangeM;
}

const angleWrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));

// What the pilot's client shows. `nameOf(systemId)` supplies the display names.
export function hyperView(region,pilot,nameOf=id=>id) {
  const member=pilot?.hyper,instance=region.hyper?.instances?.[member?.instance];
  if(!member || !instance)return null;
  const hops=instance.legs.length,exit=exitIndex(instance,member),next=Math.min(member.node+1,hops);
  const nearBeam=beamApproach(instance,member),signals=member.fight?[]:signalsOf(instance,member);
  const maxZ=instance.nodes[exit]*metresPerMilli;
  const z=laneMetres(member),off=Math.hypot(member.u,member.v);
  const lookAhead=Math.max(0,Math.min(maxZ,z+Math.max(250,off)))-z;
  const pose=member.fight?pilot:member.ship;
  const azimuth=Math.atan2(-member.u,lookAhead)-(pose?.yaw ?? 0);
  const elevation=Math.atan2(-member.v,Math.hypot(member.u,lookAhead))-(pose?.pitch ?? 0);
  const degrees=180/Math.PI;
  // The beam cue always points at the beam, also while one of the pilot's nav beacons is the zone reference: a pilot following it must
  // get back to the route, where the pull takes over. Pointing it at the beacon left a pilot circling the beacon (scenario check
  // 2026-12-05). The beacons have their own bearing in `nav` (the HUD's beacon line and the 3D markers).
  const beamBearing={azimuth:Math.round(angleWrap(azimuth)*degrees),elevation:Math.round(elevation*degrees)};
  const at={x:member.u,y:member.v,z},nav=navView(instance,pilot,pose,at);
  const eta=nearBeam && !member.fight?Math.ceil(etaSeconds(instance,member,exit)-1e-9):null;
  const arriving=next===exit;
  // Lost and Edge: the bearing to the last place the beam was in sight. It stays where it was while the ship drifts (it goes stale).
  const fixZ=member.fixM ?? 0,fdz=fixZ-z,fdh=Math.hypot(member.u,fdz);
  const lastKnown={azimuth:Math.round(angleWrap(Math.atan2(-member.u,fdz)-(pose?.yaw ?? 0))*degrees),
    elevation:Math.round(angleWrap(Math.atan2(-member.v,fdh)-(pose?.pitch ?? 0))*degrees)};
  return {phase:'hyperspace',instance:instance.id,state:member.state,
    route:instance.route.map(id=>({id,name:nameOf(id)})),
    node:member.node,hops,next:{index:next,id:instance.route[next],name:nameOf(instance.route[next])},
    leg:Math.min(member.node,hops-1),progressMilli:member.s,totalMilli:instance.totalMilli,
    fraction:instance.totalMilli?member.s/instance.totalMilli:1,etaSeconds:eta,rating:member.rating,
    destinationId:instance.route[hops],destinationName:nameOf(instance.route[hops]),
    exit:{index:exit,id:instance.route[exit],name:nameOf(instance.route[exit])},
    dropping:member.dropAt!==null,canDropOut:member.state==='lane' && next<hops && member.dropAt===null && !member.skip && !member.fight && nearBeam,
    ...laneView(instance,member,wingOf(region,instance,pilot)),beamBearing,lastKnown,alert:member.alert ? {kind:member.alert.kind,inSeconds:Math.max(0,Math.ceil(member.alert.inSeconds-1e-9)),...(member.alert.hail && {hail:member.alert.hail})} : null,
    hail:member.hail ? {from:member.hail.from,text:member.hail.text} : null,nav,transmission:signals[0] ?? null,signals,lockRangeM:Math.round(hyperLockRangeM(member)),
    header:'Hyperspace · '+nameOf(instance.route[0])+' → '+nameOf(instance.route[hops]),
    text:eta===null?'Next waypoint · '+nameOf(instance.route[next]):(arriving?'Arriving at ':'Passing ')+nameOf(instance.route[next])+' · '+next+' of '+hops+' · ETA '+eta+' s'};
}

// Systems whose gate the exit will need soon: reserved from exitLeadSeconds before the exit node.
export function reservedExits(region) {
  const reserved=new Set();
  for(const instance of Object.values(region.hyper?.instances ?? {})) {
    for(const id of instance.members) {
      const member=hyperSeat(region,instance,id)?.pilot.hyper;
      if(!member)continue;
      const exit=exitIndex(instance,member);
      if(member.state==='exiting' || member.state==='holding' ||
        (!member.fight && beamApproach(instance,member) && etaSeconds(instance,member,exit)<=exitLeadSeconds))reserved.add(instance.route[exit]);
    }
  }
  return reserved;
}

// --- Save and restore --------------------------------------------------------------------------------

// Hyperspace trip state is transient (owner 2026-12-04): a trip is never written to a save. A seat that is on the lane at a
// checkpoint is saved with a small marker only, and a seat whose save carries any hyperspace state (this marker, or the full
// state of older saves) loads parked at the gate it left from (recoverDeparted). No migration: the old fields are simply ignored.
export function exportMember(region,pilot) {
  return inHyper(pilot)?{version:2,transient:true}:undefined;
}

// Park a pilot whose saved trip is gone at its departure gate, still, a little way out in front of it. `world` is the system it left from.
export function recoverDeparted(world,pilot) {
  const gate=world.gate;
  if(!gate)return false;
  Object.assign(pilot,gatePoint(gate,0,0,-650),{yaw:gateYaw(gate,0),pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,docked:false,portId:null,jump:null,hyper:undefined});
  delete pilot.hyper;
  pilot.jumpMessage='Your hyperspace transit did not survive the restart. You are holding at the '+(world.name || world.systemId)+' gate.';
  return true;
}

// The region keeps only the id counter: members are session ids that do not outlive a restart.
export function exportRegionHyper(region) {
  const hyper=ensureHyper(region);
  return {version:1,nextId:hyper.nextId,instances:{}};
}
export function restoreRegionHyper(region,saved) {
  const hyper=ensureHyper(region);
  if(saved?.version===1 && Number.isInteger(saved.nextId) && saved.nextId>=1)hyper.nextId=Math.max(hyper.nextId,saved.nextId);
  hyper.instances={};
  hyper.combat={};
}
