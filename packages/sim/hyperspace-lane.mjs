import content from '../../content/systems/hyperspace.json' with {type:'json'};
import {idleManeuver} from './maneuver-motion.mjs';
import {applyBeamPull,applyWingFlight,blindExitM,pullRadiusOf,wingFlight,zoneOf} from './hyperspace-pull.mjs';
import {startEliteCooldown} from './elite-state.mjs';
import {TICK_HZ} from './tick-rate.mjs';

// Hyperspace flight is the ordinary flight model in lane coordinates (owner 2026-12-04). x and y are metres off the beam, and z is
// signed distance along it. The beam only adds a pull (hyperspace-pull.mjs); there is no autopilot, no helm switch and no lock gauge.
// Storms are seeded. Distance from the beam sets the zone (clear, fading, lost, edge); past the edge the ship is thrown out (blind exit).

// The ordinary flight step is registered by gate-pilot-transit.mjs (importing flight.mjs from here would be a cycle).
let stepPilotMotion=null;
export const useFlightStep=step=>{stepPilotMotion=step;};

export const lane=content.lane;
export const metresPerLu=lane.metresPerLu;
const MILLI=1000;
export const metresPerMilli=metresPerLu/MILLI;
export const laneMetres=member=>(member.s+member.carry)*metresPerMilli+(member.longitudinalOffsetM ?? 0);
export const beamDistance=(x,y,z,min,max)=>Math.hypot(x,y,z-clamp(z,min,max));
export const cruiseMps=member=>member.rating*metresPerLu/content.secondsPerLane;

function hash(text) {
  let h=2166136261;
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}
  return h>>>0;
}
// One seeded unit-interval draw per key.
export function unit(key) {
  let t=(hash(key)+0x6D2B79F5)|0;
  t=Math.imul(t^(t>>>15),1|t);t=(t+Math.imul(t^(t>>>7),61|t))^t;
  return ((t^(t>>>14))>>>0)/4294967296;
}
const between=(range,key)=>range[0]+(range[1]-range[0])*unit(key);
const round3=value=>Math.round(value*MILLI)/MILLI;
const clamp=(value,lo,hi)=>Math.min(hi,Math.max(lo,value));

// --- Traits -----------------------------------------------------------------------------------------------

// `currentBonus` is a retired key (currents were removed 2026-12-04): old saved items may still carry it, so it loads and is ignored.
export const traitKeys=['beamSurge','beamSpeed','stormLockFactor','hopSkips'];
const retiredTraitKeys=['currentBonus'];
export function hyperTraitsProblems(traits,label='traits') {
  const problems=[];
  if(traits===undefined)return problems;
  if(!traits || typeof traits!=='object' || Array.isArray(traits))return [label+' must be an object'];
  const number=(value,min,max)=>Number.isFinite(value) && value>=min && value<=max;
  for(const [key,value] of Object.entries(traits)) {
    if(retiredTraitKeys.includes(key))continue;
    if(!traitKeys.includes(key)){problems.push(label+'.'+key+' is not a known trait');continue;}
    if(key==='beamSurge' && !(number(value?.bonus,0,2) && number(value?.seconds,0,30)))problems.push(label+'.beamSurge needs bonus 0..2 and seconds 0..30');
    if(key==='beamSpeed' && !number(value,0,2))problems.push(label+'.beamSpeed must be 0..2');
    if(key==='stormLockFactor' && !number(value,0,1))problems.push(label+'.stormLockFactor must be 0..1');
    if(key==='hopSkips' && !(Number.isInteger(value?.count) && value.count>=0 && value.count<=3 && Number.isInteger(value?.leanCost) && value.leanCost>=0 && value.leanCost<=20))
      problems.push(label+'.hopSkips needs an integer count 0..3 and leanCost 0..20');
  }
  return problems;
}

// `stormLockFactor` (the old lock-gauge trait) now scales the zone radii inside a storm: the best fitted value wins.
export const noTraits=Object.freeze({beamSurge:{bonus:0,seconds:0},beamSpeed:0,stormLockFactor:lane.lock.stormFactor,hopSkips:{count:0,leanCost:0}});

// Combine the traits of every fitted outfit: bonuses and counts add (numeric bonuses scaled by that outfit's quality
// multiplier), the storm factor takes the best, surge duration the longest. `list` is [{traits,quality}].
export function combineTraits(list) {
  const out=structuredClone(noTraits);
  for(const {traits,quality=1} of list) {
    if(!traits)continue;
    if(traits.beamSurge){out.beamSurge.bonus+=traits.beamSurge.bonus*quality;out.beamSurge.seconds=Math.max(out.beamSurge.seconds,traits.beamSurge.seconds);}
    out.beamSpeed+=(traits.beamSpeed ?? 0)*quality;
    if(traits.stormLockFactor!==undefined)out.stormLockFactor=Math.max(out.stormLockFactor,traits.stormLockFactor);
    if(traits.hopSkips){out.hopSkips.count+=traits.hopSkips.count;out.hopSkips.leanCost=Math.max(out.hopSkips.leanCost,traits.hopSkips.leanCost);}
  }
  return out;
}

// Lock range of a drive outfit id (none = factory), raised 10 percent per +0.1 of rolled quality. It sets the beam pull radius.
export function lockRangeOf(outfitId,qualityBonus=0) {
  const base=lane.lock.ranges[outfitId] ?? lane.lock.ranges.none;
  return base*(1+lane.lock.qualityPerBonus*Math.max(0,qualityBonus));
}

// --- Features: storms, from the instance seed ----------------------------------------------------------------

const featureCache=new WeakMap();
export function featuresOf(instance) {
  let cached=featureCache.get(instance);
  if(cached && cached.seed===instance.seed && cached.legs===instance.legs)return cached;
  const storms=[];
  const sc=lane.storms;
  instance.legs.forEach((leg,index)=>{
    const start=instance.nodes[index]/MILLI,length=leg.lengthMilli/MILLI;
    const key=instance.seed+'|'+index;
    if(unit('sn|'+key)<sc.chance) {
      const side=unit('cs|'+key+'|0')<.5?-1:1;
      const x=side*between(sc.xM,'sx|'+key);
      storms.push({id:'s'+index,kind:'storm',atLu:round3(start+length*(.15+.7*unit('sa|'+key))),x0:Math.round(x),y0:Math.round((unit('sy|'+key)-.5)*240),
        radiusM:Math.round(between(sc.radiusM,'sr|'+key)),ampM:between(sc.driftAmpM,'sd|'+key),periodS:between(sc.driftPeriodS,'sp|'+key),phase:unit('sf|'+key)*Math.PI*2});
    }
  });
  cached={seed:instance.seed,legs:instance.legs,storms};
  featureCache.set(instance,cached);
  return cached;
}

const elapsedSeconds=(instance,dt=1/30)=>(instance.tick-instance.startTick)*dt;
export function stormAt(storm,seconds) {
  const wave=Math.sin(storm.phase+seconds*Math.PI*2/storm.periodS);
  return {x:storm.x0+storm.ampM*wave,y:storm.y0+storm.ampM*.4*Math.cos(storm.phase*1.7+seconds*Math.PI*2/(storm.periodS*1.3))};
}
const stormDistance=(storm,at,u,v,lu)=>Math.hypot(u-at.x,v-at.y,(lu-storm.atLu)*metresPerLu);
export function stormsOver(instance,u,v,lu,seconds) {
  return featuresOf(instance).storms.filter(storm=>stormDistance(storm,stormAt(storm,seconds),u,v,lu)<=storm.radiusM);
}

// --- Member state and one tick ---------------------------------------------------------------------------

// The ship that is flown on the lane: the pose and the hidden controller state of the ordinary flight model, in the lane frame.
export const shipKeys=['x','y','z','yaw','pitch','roll','vx','vy','vz','speed','yawCommand','pitchCommand','rollVelocity','spin',
  'rollJet','maneuver','drivePlume','longitudinalThrust','thrustLimit','throttle','brake','engineDrawJ'];
export function newShip(u=0,v=0) {
  return {x:u,y:v,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,speed:0,yawCommand:0,pitchCommand:0,rollVelocity:0,spin:undefined,rollJet:0,
    maneuver:[...idleManeuver],drivePlume:0,longitudinalThrust:0,thrustLimit:null,throttle:0,brake:false,engineDrawJ:0};
}
export function shipOfPilot(pilot) {
  const ship={};
  for(const key of shipKeys)ship[key]=Array.isArray(pilot[key])?[...pilot[key]]:pilot[key];
  return ship;
}
export function shipProblems(ship) {
  if(ship===undefined)return [];
  if(!ship || typeof ship!=='object')return ['ship'];
  const numbers=['x','y','z','yaw','pitch','roll','vx','vy','vz','speed','yawCommand','pitchCommand','rollVelocity'];
  return numbers.every(key=>Number.isFinite(ship[key]))?[]:['ship pose'];
}

export function laneState(range,traits=noTraits) {
  return {range,lockRange:range,speedMult:1,inStorm:false,surge:0,orb:0,traits,skipsLeft:traits.hopSkips.count,skip:null,
    zone:'clear',lastBeamM:0,fixM:0,staleS:0,ship:newShip()};
}

const idleControls={thrust:0,strafe:0,lift:0,brake:false,turn:0,look:0,roll:0,drift:false,power:''};

// The pilot's own flight: the ordinary flight step runs on the pilot record with the lane ship swapped in, then the home pose
// (the gate the transit began from) goes back, so nothing else that reads the pilot sees lane coordinates.
function flyShip(pilot,ship,input,dt,boost) {
  const home={};
  for(const key of shipKeys)home[key]=pilot[key];
  const before=pilot.input;
  Object.assign(pilot,ship);
  pilot.input={...idleControls,...input};
  stepPilotMotion(pilot,dt,boost);
  pilot.input=before;
  for(const key of shipKeys)ship[key]=Array.isArray(pilot[key])?[...pilot[key]]:pilot[key];
  Object.assign(pilot,home);
}

// The beam's pull on a ship flown in lane metres (z absolute). `zBase` is added when the ship's own z is relative to a fight origin.
export function pullParams(instance,member,{forced=false}={}) {
  return {radiusM:pullRadiusOf(member.lockRange),cruiseMps:cruiseMps(member),endM:instance.nodes[member.dropAt ?? instance.legs.length]*metresPerMilli,
    forced,cruiseMult:forced?lane.skip.speedMult:1};
}

// Is the point within the exit window of the beam (what a drop-out, a skip and the exit plane ask)?
export const onBeam=(instance,member,x,y,z)=>
  beamDistance(x,y,z,0,instance.nodes[member.dropAt ?? instance.legs.length]*metresPerMilli)<=lane.helm.autoRangeM;

// The nearest reference the zones are measured from: the beam, or one of the pilot's own nav beacons (instance.beacons, hyperspace-beacons.mjs)
// when the ship is within its range. Inside a beacon's range the ship counts as Clear relative to it, so the beacon's distance is scaled to the
// Clear zone (range -> clearM). Returns the zone distance (m), the true distance (rawM) and the point (lane metres) the nav marker points at.
export const beaconRules=content.beacons;
export const beaconRangeOf=(instance,beacon)=>beacon.extendedUntilTick>instance.tick?18000:beacon.rangeM??beaconRules.rangeM;
export function nearestReference(instance,member,x,y,z) {
  const total=instance.totalMilli*metresPerMilli;
  const beam={kind:'beam',distanceM:beamDistance(x,y,z,0,total),point:{x:0,y:0,z:clamp(z,0,total)}};
  let near=null;
  for(const beacon of instance.beacons ?? []) {
    if(beacon.slot!==member.slot)continue;
    const d=Math.hypot(x-beacon.x,y-beacon.y,z-beacon.z);
    const radius=beaconRangeOf(instance,beacon);
    if(d<=radius && (!near || d<near.d))near={beacon,d,radius};
  }
  if(!near)return beam;
  const effective=near.d*content.zones.clearM/near.radius;
  if(effective>=beam.distanceM)return beam;
  return {kind:'beacon',distanceM:effective,rawM:near.d,beaconId:near.beacon.id,point:{x:near.beacon.x,y:near.beacon.y,z:clamp(near.beacon.z,0,total)}};
}

// Bearing of a lane point from a ship pose: azimuth and elevation in degrees relative to where the nose points (right and up are positive).
export function bearingOf(pose,at,point) {
  const dx=point.x-at.x,dy=point.y-at.y,dz=point.z-at.z,degrees=180/Math.PI;
  const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
  return {azimuth:Math.round(wrap(Math.atan2(dx,dz)-(pose?.yaw ?? 0))*degrees),elevation:Math.round(wrap(Math.atan2(dy,Math.hypot(dx,dz))-(pose?.pitch ?? 0))*degrees)};
}

// The zone radii shrink in a storm by the fitted drive's storm factor.
export const zoneScale=member=>member.inStorm?(member.traits ?? noTraits).stormLockFactor:1;

// Wing members within wingShareM of each other share the widest range (the pull radius). `members` are the instance's lane members.
export function shareRanges(members) {
  const share=lane.lock.wingShareM;
  for(const a of members) {
    let range=a.range;
    for(const b of members) {
      if(a===b)continue;
      const d=Math.hypot(a.u-b.u,a.v-b.v,laneMetres(a)-laneMetres(b));
      if(d<=share)range=Math.max(range,b.range);
    }
    a.lockRange=range;
  }
}

// One tick of flight and environment. The caller advances route crossings from the resulting absolute position.
export function stepLane(instance,member,input,dt,pilot) {
  const z=laneMetres(member);
  const ship=member.ship ??= newShip(member.u,member.v);
  ship.z=z;
  const skipping=!!member.skip;
  const previousZone=member.zone;
  // A hop skip runs dark with the pilot's hands off: the beam carries the ship at the skip speed.
  const lead=skipping?null:member.wingLead;
  if(lead)applyWingFlight(ship,lead,dt);
  else if(pilot)flyShip(pilot,ship,skipping?idleControls:input,dt,travelBoost(instance,member,z,ship.x,ship.y));
  else {ship.x+=ship.vx*dt;ship.y+=ship.vy*dt;ship.z+=ship.vz*dt;} // no pilot record (a bare lane rig): the ship coasts
  if(!lead)applyBeamPull(ship,skipping?idleControls:input,dt,pullParams(instance,member,{forced:skipping}));
  member.u=ship.x;member.v=ship.y;member.du=ship.vx;member.dv=ship.vy;
  member.alongVelocity=(ship.z-z)/dt;
  const result=laneEffects(instance,member,dt,!skipping,ship.z,input);
  const steering=input?.thrust>0||input?.strafe||input?.lift||input?.turn||input?.look;
  if(pilot&&!skipping&&member.eliteCourierMountId&&previousZone!=='clear'&&result.zone.id==='clear'&&steering&&
     nearestReference(instance,member,member.u,member.v,ship.z).kind==='beam'&&
     startEliteCooldown(instance,pilot,'courierDrive_e',member.eliteCourierMountId)){
    member.eliteCourierAssistUntil=instance.tick+TICK_HZ*7;
    pilot.jumpMessage='Blue Lane Coupler · Powered lane thrust boosted for 7 s.';
  }
  return {positionM:ship.z,...result};
}

// Everything the lane does to a member once its lateral position {u,v} is known: storms, zone, waypoint orbs and the beam
// traits. stepLane calls it after its own motion; an ambush fight calls it with the ship's flown position (manual is true there,
// the pilot is always flying). Sets member.speedMult and member.zone; returns {blind,zone,shieldDrain}. `blind` means the ship has
// flown past the edge and is thrown out.
export function laneEffects(instance,member,dt,manual,z=laneMetres(member),input) {
  const traits=member.traits ?? noTraits;
  const lu=z/metresPerLu,seconds=elapsedSeconds(instance,dt);
  const storms=stormsOver(instance,member.u,member.v,lu,seconds);
  member.inStorm=storms.length>0;
  const reference=nearestReference(instance,member,member.u,member.v,z);
  const zone=zoneOf(reference.distanceM,zoneScale(member));
  member.zone=zone.id;
  // The last position on the beam (where a blind exit is placed) and the last fix a lost pilot still remembers.
  if(reference.distanceM<=pullRadiusOf(member.lockRange))member.lastBeamM=reference.point.z;
  if(zone.index<=1){member.fixM=reference.point.z;member.staleS=0;}
  else member.staleS=(member.staleS ?? 0)+dt;
  // Waypoint orbs stand on the beam at every system the route passes. Crossing one close to its centre at the manual helm
  // starts the beam surge (this replaced the old beacons every 0.25 LU).
  member.orb ??= 0;
  while(member.orb+1<instance.legs.length && lu>=instance.nodes[member.orb+1]/MILLI) {
    member.orb++;
    if(manual && reference.distanceM<=lane.skip.beamM && traits.beamSurge.seconds>0)member.surge=traits.beamSurge.seconds;
  }
  if(member.surge>0)member.surge=Math.max(0,member.surge-dt);
  const boost=manual?travelBoost(instance,member,z,member.u,member.v):{speedMult:1};
  member.speedMult=boost.speedMult;
  member.boostActive=boost.speedMult>1 && !input?.brake && !(input?.thrust<0) && member.alongVelocity>0;
  return {blind:reference.distanceM>=blindExitM(zoneScale(member)),zone,shieldDrain:member.inStorm?lane.storms.shieldDrainPerSecond*dt:0};
}

// A fitted drive's beam traits amplify only existing forward motion (stepPilotMotion's laneBoost).
export function travelBoost(instance,member,z,x,y) {
  const traits=member.traits ?? noTraits,off=Math.hypot(x,y);
  const speedMult=1+(member.surge>0?traits.beamSurge.bonus:0)+(off<=lane.skip.beamM?traits.beamSpeed:0);
  const forwardThrust=member.eliteCourierMountId?1.35+(member.eliteCourierAssistUntil>instance.tick ? .45 : 0):1;
  return {speedMult,cruiseMps:cruiseMps(member),forwardThrust};
}

// Blind exit: the route system whose waypoint orb (or route end) is nearest the pilot's last position on the beam. Returns a route index.
export function blindExitIndex(instance,member) {
  let best=0,bestDistance=Infinity;
  for(let index=0;index<=instance.legs.length;index++) {
    const distance=Math.abs(instance.nodes[index]*metresPerMilli-(member.lastBeamM ?? 0));
    if(distance<bestDistance-1e-9){best=index;bestDistance=distance;}
  }
  return best;
}

// --- Hop skip ---------------------------------------------------------------------------------------------

// Can the pilot skip the next system? A hop must remain after the next system, so a skip never passes the destination.
export function skipAllowed(instance,member) {
  if(!member.traits || member.skipsLeft<=0 || member.skip || member.dropAt!==null)return false;
  if(member.state!=='lane' || member.fight || !onBeam(instance,member,member.u,member.v,laneMetres(member)))return false;
  return member.node+2<=instance.legs.length && member.node+1<instance.legs.length;
}
// Start a skip: the ship runs dark at skipMult to the system after next. Returns the skipped system index or -1.
export function beginSkip(instance,member) {
  if(!skipAllowed(instance,member))return -1;
  const skipped=member.node+1;
  member.skipsLeft--;
  member.skip={skipped,toS:instance.nodes[skipped+1]};
  return skipped;
}

/** For the pilot's screen: the wingmate this ship is flying with, how far off, and the wingmate's motion for the client's prediction. */
function followView(member) {
  const lead=member.wingLead;
  if(!member.follow || !lead)return null;
  const away=Math.hypot(lead.x-member.u,lead.y-member.v,lead.z-laneMetres(member));
  return {id:member.follow.id,name:member.follow.name,distanceM:Math.round(away),beside:away<=wingFlight.holdM*1.3,seconds:Math.ceil(away/wingFlight.maxMps+1.5),
    lead:{x:round3(lead.x),y:round3(lead.y),z:round3(lead.z),vx:round3(lead.vx),vy:round3(lead.vy),vz:round3(lead.vz),yaw:round3(lead.yaw ?? 0),pitch:round3(lead.pitch ?? 0),order:lead.order}};
}

// --- View -------------------------------------------------------------------------------------------------

export function laneView(instance,member,others) {
  const z=laneMetres(member),lu=z/metresPerLu,seconds=elapsedSeconds(instance),v=lane.view,feat=featuresOf(instance);
  const lo=lu-v.behindLu,hi=lu+v.aheadLu,around=lane.storms.radiusM[1]/metresPerLu;
  const features=feat.storms.filter(s=>s.atLu>=lo-around && s.atLu<=hi+around).map(storm=>{const at=stormAt(storm,seconds);
    return {id:storm.id,kind:'storm',atLu:storm.atLu,x:Math.round(at.x),y:Math.round(at.y),radiusM:storm.radiusM};});
  const controlMode=member.fight?'combat':member.skip?'skip':'flight';
  const reference=nearestReference(instance,member,member.u,member.v,z);
  const zone=zoneOf(reference.distanceM,zoneScale(member));
  const pull=pullParams(instance,member);
  return {pos:{x:Math.round(member.u*10)/10,y:Math.round(member.v*10)/10,z:round3(z)},
    vel:{x:Math.round(member.du),y:Math.round(member.dv),z:Math.round(member.alongVelocity ?? member.ship?.vz ?? 0)},
    controlMode,cruiseMps:cruiseMps(member),beamDistanceM:Math.round(beamDistance(member.u,member.v,z,0,instance.totalMilli*metresPerMilli)),
    autoRangeM:lane.helm.autoRangeM,boostActive:!!member.boostActive,
    pull:{radiusM:Math.round(pull.radiusM),cruiseMps:pull.cruiseMps,endM:pull.endM,forced:!!member.skip,cruiseMult:member.skip?lane.skip.speedMult:1},
    zone:{id:zone.id,name:zone.name,index:zone.index,distanceM:Math.round(reference.rawM ?? reference.distanceM),outerM:Math.round(zone.outerM),bounds:zone.bounds.map(Math.round),
      radarRange:zone.radarRange,haze:zone.haze,referenceKind:reference.kind,
      fix:{z:Math.round(member.fixM ?? 0)},staleS:Math.round((member.staleS ?? 0)*10)/10,staleLimitS:content.zones.staleSeconds},
    speedMult:Math.round(member.speedMult*1000)/1000,forwardThrust:travelBoost(instance,member,z,member.u,member.v).forwardThrust,lu:Math.round(lu*1000)/1000,metresPerLu,features,
    wing:others.map(o=>({id:o.id,name:o.name,x:Math.round(o.u),y:Math.round(o.v),lu:round3(laneMetres(o)/metresPerLu),
      controlMode:o.fight?'combat':o.skip?'skip':'flight'})),
    follow:followView(member),
    traits:member.traits ?? noTraits,skipsLeft:member.skipsLeft ?? 0,surge:Math.round((member.surge ?? 0)*10)/10,
    skipping:!!member.skip,canSkip:skipAllowed(instance,member),inStorm:!!member.inStorm,
    // The ship is flown in the lane frame like in normal space (its pose is in the snapshot pilot entry); one waypoint orb stands on the beam at each system.
    flown:!member.fight,nodesLu:instance.nodes.map(milli=>milli/MILLI),orbsPassed:member.orb ?? 0};
}
