import {createWorld,rampAllocation,snapshot,tick as tickWorld} from './flight.mjs';
import {driveCapability} from './outfit-performance.mjs';
import {resolvePilotLoadoutSafe as resolvePilotLoadout} from './flight-content.mjs';
import {shipKeys,unit} from './hyperspace-lane.mjs';
import {hyperLockRangeM} from './hyperspace-pull.mjs';
import {worldGraph} from './consequences.mjs';
import {markSite,siteRules,sitesOf,transmissionOf} from './hyperspace-sites.mjs';
import {hailCall,stepCalls} from './hyperspace-calls.mjs';
import {flownOver,stepFlyover,stepGuide,stepHunters,stepPassing} from './hyperspace-company.mjs';
import {stepTalk} from './hyperspace-talk.mjs';
import {etaSeconds,exitIndex} from './hyperspace.mjs';
import {holdSleepers,parkLegs,spawnLegSites,steerGuards,updateSiteStates,wake} from './hyperspace-site-ships.mjs';

// The one lane world (owner 2026-12-05: "gameplay should work just like normal space"). Each hyperspace instance has a private world in
// lane metres (z is metres along the beam) that runs the ordinary tick (flight.mjs `tick`): point defence, auto turrets, bursts, the
// secondary, NPC fire, boarding targets and every shot. The loot sites' wrecks and guards live in it from the moment a pilot enters the
// leg before (hyperspace-site-ships.mjs). The pilots are flown on the lane by hyperspace-lane.mjs, as before: each tick the lane pilots
// are swapped into this world with their lane ship (swapIn), the world ticks with its flight step switched off, and they are swapped out
// again. `withLanePilot` does the same for an order or a snapshot between ticks, so boarding, loot and the target list see the lane world.
// Nothing here is saved.

const worlds=new WeakMap();
const maxShots=160;
const noFlight=()=>{};

function laneWorld(region,instance,hooks) {
  let world=worlds.get(instance);
  if(world)return world;
  const home=region.get(instance.route[0]);
  world=createWorld(instance.route[0]);
  let draws=0;
  Object.assign(world,{combatSpace:true,combatInstance:instance.id,laneWorld:true,ambushId:'lane:'+instance.id,sites:[],targets:[],traffic:[],ambientTraffic:[],fleetWaves:[],
    raiders:[],darkContacts:[],shots:[],impacts:[],flyPilot:noFlight,
    prizePortId:home?.sites?.find(site=>site.kind==='port')?.id ?? null,
    objective:{stage:'regional',label:'Hyperspace lane',siteId:null,remaining:0,consequence:'',choice:''}});
  // Boarding rolls are keyed by the trip, so a replayed trip rolls the same way.
  world.randomPrize=()=>unit('lane-prize|'+instance.seed+'|'+(draws++));
  hooks?.registerCombat?.(world);
  worlds.set(instance,world);
  return world;
}

export const laneWorldOf=instance=>worlds.get(instance);
// The shots of the lane, for a pilot's snapshot. Empty until somebody fires.
export const laneShots=instance=>worlds.get(instance)?.shots ?? [];
export const laneWorlds=region=>Object.values(region?.hyper?.instances ?? {}).map(worldOfInstance).filter(Boolean);
const worldOfInstance=instance=>worlds.get(instance);

// A pilot flown on the lane (not in an ambush fight): its lane ship is in pilot.hyper.ship.
export const flownOnLane=pilot=>pilot?.hyper?.state==='lane' && !pilot.hyper.fight && !!pilot.hyper.ship && pilot.jump?.phase==='hyperspace';

// Swap the lane ships into the world. Returns the undo.
function swapIn(world,pilots) {
  const saved=new Map();
  for(const pilot of pilots) {
    const home={};
    for(const key of shipKeys)home[key]=pilot[key];
    saved.set(pilot,{home,input:pilot.input,jump:pilot.jump,inputAge:pilot.inputAge,tracking:pilot.turretTracking});
    // The home world's own tick resets the turret tracking of a pilot it still holds, so the lane keeps its tracking on the member.
    pilot.turretTracking=pilot.hyper.laneTracking;
    Object.assign(pilot,pilot.hyper.ship);
    pilot.jump=null;
    pilot.hyperLockRangeM=hyperLockRangeM(pilot.hyper);
    pilot.input=pilot.tickInput ?? pilot.input;
    world.pilots.set(pilot.id,pilot);
  }
  return ()=>{
    for(const [pilot,{home,input,jump,inputAge,tracking}] of saved) {
      pilot.hyper.laneTracking=pilot.turretTracking;pilot.turretTracking=tracking;
      Object.assign(pilot,home);
      pilot.input=input;pilot.jump=jump;
      if(inputAge!==undefined)pilot.inputAge=inputAge;// the home world's tick already ages it
      delete pilot.hyperLockRangeM;
    }
    world.pilots.clear();
  };
}

const lanePilotsOf=(region,instance)=>instance.members.map(id=>{
  const home=region.get(instance.homes[id]);
  return home?.pilots.get(id);
}).filter(flownOnLane);

// Run `fn(world,pilot)` with `pilot` swapped into its instance's lane world (an order or a snapshot). Other lane pilots are swapped in too,
// so the world is whole. Outside the lane it runs `fn(home world,pilot)` unchanged.
export function withLanePilot(region,home,pilot,fn) {
  const instance=region?.hyper?.instances?.[pilot?.hyper?.instance],world=instance && worlds.get(instance);
  if(!world || !flownOnLane(pilot))return fn(home,pilot);
  const undo=swapIn(world,lanePilotsOf(region,instance));
  try {return fn(world,pilot);} finally {undo();}
}

// Run `fn(world)` for each lane world with its pilots swapped in (timed boarding, advanced once a tick by the host).
export function eachLaneWorld(region,fn) {
  for(const instance of Object.values(region?.hyper?.instances ?? {})) {
    const world=worlds.get(instance);
    if(!world)continue;
    const undo=swapIn(world,lanePilotsOf(region,instance));
    try {fn(world);} finally {undo();}
  }
}

// The live legs of an instance: the leg each lane member is on and the next one.
function liveLegs(instance,pilots) {
  const legs=new Set(),last=instance.legs.length-1;
  for(const pilot of pilots) {
    const leg=Math.min(pilot.hyper.node,last);
    legs.add(leg);if(leg<last)legs.add(leg+1);
  }
  return legs;
}

const siteYearOf=(region,instance,pilots)=>{
  const home=pilots[0] && region.get(instance.homes[pilots[0].id]),graph=home && (worldGraph(home) ?? region.missionGraph);
  return Number.isFinite(graph?.year)?graph.year:null;
};

// A pilot's one hail for the transmission turning into an exact distress signal (once per site and pilot).
function hailTransmission(region,instance,pilot) {
  const member=pilot.hyper,view=transmissionOf(instance,member);
  if(!view || view.stage!=='distress' || member.hailedSites?.[view.id] || flownOver(worlds.get(instance)))return;
  (member.hailedSites ??= {})[view.id]=true;
  if(hailCall(region,instance,pilot,sitesOf(instance).find(site=>site.id===view.id)))return;
  member.hail={from:'Distress beacon',text:view.label+'. Bearing marked on your sensors.',left:8};
}

// Everybody on the lane who is not a wreck or its guard: the ships that call for help, the traffic on the beam, the guide of a lost pilot and the
// talk on the radio. Each part fails on its own.
const failedParts=new WeakSet();
function company(region,instance,world,pilots,dt) {
  const able=pilots.filter(pilot=>!pilot.disabled && !pilot.trainingRecoverySeconds && pilot.hull>0),sites=()=>sitesOf(instance);
  const chased=world.raiders.some(ship=>ship.aggressor && !ship.guardAsleep && !ship.destroyed && !ship.disabled && ship.hull>0);
  const guarded=fn=>{try{fn();}catch(error){if(!failedParts.has(instance)){failedParts.add(instance);console.error('lane company',instance.id,error);}}};
  guarded(()=>stepCalls(region,instance,world,able,dt,{siteFor:id=>sites().find(site=>site.id===id),finish:site=>markSite(instance,site.id,'done'),wake}));
  guarded(()=>{for(const wreck of world.traffic)if(wreck.siteWreck && !wreck.logRead && wreck.boardingState==='plundered'){
    wreck.logRead=true;
    const reader=able.find(pilot=>pilot.id===wreck.boardingPilotId) ?? able[0];
    if(reader)reader.hyper.wreckToRead={hullId:wreck.hullId,key:instance.seed+'|'+wreck.siteId};// hyperspace-logs.mjs
  }});
  guarded(()=>stepPassing(region,instance,world,able,dt));
  guarded(()=>stepGuide(region,instance,world,able,dt));
  guarded(()=>stepFlyover(instance,world,able,dt));
  guarded(()=>stepHunters(world,able,dt));
  for(const pilot of able)guarded(()=>stepTalk(region,instance,region.get(instance.homes[pilot.id]),pilot,dt,{busy:chased || flownOver(world),secondsLeft:etaSeconds(instance,pilot.hyper,exitIndex(instance,pilot.hyper))}));
}

// One tick for every member flying on the lane: spawn the sites of the legs ahead, wake the guards, the energy mix, then the ordinary world
// tick with the lane ships in it, then the guards' hold and the site states.
export function stepLaneWorld(region,instance,hooks,dt) {
  const pilots=lanePilotsOf(region,instance);
  const world=worlds.get(instance) ?? (pilots.length ? laneWorld(region,instance,hooks) : null);
  if(!world)return;
  if(instance.siteYear===undefined && pilots.length)instance.siteYear=siteYearOf(region,instance,pilots);
  // The ships that an ambush left disabled (hyperspace-ambush.mjs finishFight).
  if(instance.leftPrizes){world.traffic.push(...instance.leftPrizes);delete instance.leftPrizes;}
  const legs=liveLegs(instance,pilots);
  const homeId=instance.route[0],portId=world.prizePortId;
  for(const leg of [...legs].sort((a,b)=>a-b))spawnLegSites(world,instance,leg,homeId,portId);
  parkLegs(world,instance,legs);
  const undo=swapIn(world,pilots);
  try {
    for(const pilot of pilots) {
      try {
        const member=pilot.hyper;
        // The manual helm ramps the mix in the ordinary flight step; the autopilot does not fly that step, so it ramps here.
        if(member.helm!=='manual' || member.skip) {
          rampAllocation(pilot,dt);
          Object.assign(pilot,driveCapability(pilot.allocation,resolvePilotLoadout(pilot).drive));
        }
      } catch(error) {
        console.error('lane energy mix',pilot.id,error);
      }
    }
    company(region,instance,world,pilots,dt);
    steerGuards(world,pilots,dt);
    tickWorld(world,dt);
    holdSleepers(world,pilots);
    updateSiteStates(world,instance);
    for(const pilot of pilots)hailTransmission(region,instance,pilot);
    if(world.shots.length>maxShots)world.shots.splice(0,world.shots.length-maxShots);
  } finally {
    undo();
  }
}

// What the lane world adds to a lane pilot's snapshot: the ships, shots and impacts of the sites, from the world's own snapshot.
export function laneSnapshotView(region,home,pilot) {
  return withLanePilot(region,home,pilot,world=>{
    if(!world.laneWorld)return null;
    const state=snapshot(world);
    // The other pilots flying this lane, as ordinary ships in the lane frame (owner 2026-12-05: a friend on the lane was only a marker).
    return {traffic:state.traffic,targets:state.targets,shots:state.shots,impacts:state.impacts,tick:state.tick,
      pilots:state.pilots.filter(entry=>entry.id!==pilot.id)};
  });
}
export {siteRules};
