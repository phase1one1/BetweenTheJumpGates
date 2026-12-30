import {commissionNpcRoutes,initializeFleets} from '../../packages/sim/faction-fleet.mjs';
import {ensureStandingPatrols} from '../../packages/sim/fleet-ops.mjs';
import {shadowWarActive} from '../../packages/sim/campaign-era.mjs';
import {activeBelligerents} from '../../packages/sim/faction-war.mjs';
import {systemNames,systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';
import {portApproach,ports} from '../../packages/sim/port-services.mjs';

// What to build before the pilot reaches the next system, and when: its planets' images, its moons and station, the hulls likely to be
// there, then the town on its landing site. One job at a time with a gap after it, on the hyperspace lane, or on the way to the gate when
// the trip has no lane. The jobs run in slices (build-queue.js). A guess only saves time: whatever was not built ahead is built on arrival.
const LANE_SETTLE_MS=2500; // the lane's own scene is still building
const SHORT_GAP_MS=250, BUILD_GAP_MS=400; // after an image, and after anything built
const CALM_MS=34, PATIENCE_MS=3000; // wait for a calm frame, but not for ever on a slow PC
const HULLS_A_TRIP=6;
const LINGER_MS=5000; // keep the images a moment after arrival, while the planets take them over

const planetTerrain={epsilon:'desert',new_harbor:'ocean',meridian_spur:'basalt'};
const cultureTerrain={earth:'ocean',centauri:'ocean',minbari:'ice',narn:'desert',drazi:'basalt',league:'ocean',shadow:'basalt',haven:'ice'};
/** The terrain of a system's main planet. */
export const systemTerrain=(systemId,culture)=>planetTerrain[systemId]??cultureTerrain[culture]??'ice';

// How brightly the main planet's night side is settled, 0 (nobody) to 1. Cultures with no entry (neutral, frontier, haven, Shadow,
// Vorlon, unknown) have no lights; a system's own entry wins over its culture's.
const cultureLights={earth:.55,centauri:.5,minbari:.45,narn:.18,drazi:.4,league:.5};
const systemLights={sol:1,proxima:.7,centauri_prime:1,minbar:.8,narn:.3,brakir:.75,new_harbor:.3,carthage_reach:.4,
  meridian_spur:.12,kar_desh_belt:.1,silent_spire:0,coriana:0};
export const cityLightsOf=(systemId,culture)=>systemLights[systemId]??cultureLights[culture]??0;

/**
 * The trip that makes loading worthwhile: {system, leg:'lane'|'gate', fight, crossing}, or null. A fight stops all work; the crossing of a
 * gate only the hulls, because an image costs no visible frame. The snapshot of a jump does not name its destination, so without a course the last known one stands.
 */
export function tripOf(state,pilotId,last=null) {
  const me=state?.pilots?.find(pilot=>pilot.id===pilotId);
  if(!me||me.docked||me.disabled||me.trainingRecoverySeconds>0)return null;
  if(state.hyper) {
    // The exit is the system the pilot will really see: an early drop-out moves it.
    const system=state.hyper.exit?.id??state.hyper.destinationId;
    return system?{system,leg:'lane',fight:!!state.hyper.combat?.active,crossing:false}:null;
  }
  if(me.jump?.phase==='arriving')return null;
  const next=state.course?.next;
  if(next?.hops>1)return null; // the lane comes first
  const underway=me.jump||me.gateStage;
  const system=underway?next?.id??me.gateStage?.destination??last:null;
  return system&&system!==state.systemId?{system,leg:'gate',fight:false,crossing:!!me.jump&&me.jump.phase!=='charging'}:null;
}

// The sim commissions patrols, services and routes from seeds alone, so a scratch region holds the same ships as a new campaign.
// Nothing in it is shared with a real one. One result is kept: the year changes rarely.
let forecast=null;
function forecastHulls(year) {
  const region=new Map(),rows=new Map();
  region.missionGraph={year,flags:{},resolved:[]};
  const shadowWar=shadowWarActive(region),belligerents=activeBelligerents(year,{},shadowWar);
  for(const systemId of Object.keys(systemNames)) {
    const world={systemId,campaignYear:year,belligerents,gate:{id:'gate',x:0,y:0,z:2500},sites:[],pilots:new Map(),tick:0};
    initializeFleets(world);
    ensureStandingPatrols(world);
    region.set(systemId,world);
  }
  commissionNpcRoutes(region,shadowWar,true);
  for(const [systemId,world] of region)for(const wave of world.fleetWaves) {
    // A patrol on station is there for certain. A service or route is at one of its stops.
    const stops=wave.standing?[systemId]:wave.itinerary??[systemId,wave.destinationSystemId];
    for(const stop of new Set(stops))for(const {hullId} of wave.members) {
      if(!rows.has(stop))rows.set(stop,new Map());
      const row=rows.get(stop);
      row.set(hullId,(row.get(hullId)??0)+(wave.standing?100:1));
    }
  }
  return new Map([...rows].map(([id,row])=>[id,[...row].sort((a,b)=>b[1]-a[1]).map(([hullId])=>hullId)]));
}
/** The ports of a system as they will stand among its sites. */
export const portSites=systemId=>ports.filter(port=>port.systemId===systemId).map(portApproach);

/** Hulls to expect in a system, the surest first. */
export function likelyHulls(systemId,year=2258) {
  if(forecast?.year!==year)forecast={year,rows:forecastHulls(year)};
  return forecast.rows.get(systemId)??[];
}

/**
 * @param images the scene's terrain images (terrain-textures.js): hold(terrains), loadNext()
 * @param prepareHull (hullId) => false when there is nothing to build, else a promise of whether it could be built
 * @param first, last  jobs before and after the hulls, (systemId) => a promise, or false when there is nothing to build
 * @param forget called when a trip ends without an arrival, or long enough after one
 * @param skyTerrains (systemId) => terrains of the bodies besides the main planet
 */
export function createArrivalPreload({images,prepareHull,first=[],last=[],forget=()=>{},skyTerrains=()=>[],hullsFor=likelyHulls,onError=()=>{}}) {
  let system=null,leg=null,todo=[],made=0,since=0,nextAt=0,latest=0,loading=false,arrivedAt=null,disposed=false;
  const failed=new Set(),built=new Set(); // both bounded by the number of hull types
  function drop() {system=leg=null;todo=[];arrivedAt=null;images.hold([]);forget();}
  function aim(trip,now) {
    if(trip.leg!==leg)since=now+(trip.leg==='lane'?LANE_SETTLE_MS:0);
    ({system,leg}=trip);
    arrivedAt=null;made=0;
    const culture=systemProfiles[system]?.culture;
    images.hold(culture?[...new Set([systemTerrain(system,culture),...skyTerrains(system)])]:[]);
    const to=system,job=build=>()=>build(to);
    todo=[...first.map(job),forecastJob,...last.map(job)];
  }
  // The forecast is a job of its own; the hulls it names come next.
  function forecastJob(state) {
    todo.unshift(...hullsFor(system,state.missionSystem?.year).filter(id=>!failed.has(id)).map(id=>()=>hullJob(id)));
    return Promise.resolve();
  }
  function hullJob(id) {
    if(made>=HULLS_A_TRIP)return false;
    let job;
    try {job=prepareHull(id);} catch(error) {failed.add(id);onError(error);return Promise.resolve();}
    if(!job)return false;
    made++;
    return job.then(ok=>{if(ok)built.add(id);else failed.add(id);});
  }
  // One job at a time; `gap` after it.
  function wait(job,gap) {
    loading=true;
    const done=()=>{loading=false;nextAt=latest+gap;};
    job.then(done,error=>{done();onError(error);});
  }
  return {
    /** Once a frame. Starts at most one job. True while building ahead may go on: never in a fight or while the pilot crosses a gate. */
    frame(state,pilotId,now,frameMs) {
      if(disposed)return false;
      latest=now;
      try {
        const trip=tripOf(state,pilotId,system);
        if(!trip) {
          if(!system)return false;
          if(state?.systemId!==system||state.hyper){drop();return false;}
          arrivedAt??=now;
          if(now-arrivedAt>LINGER_MS)drop();
          return false;
        }
        if(trip.system!==system)aim(trip,now);
        const may=!trip.fight&&!trip.crossing;
        if(trip.fight||loading||now<since||now<nextAt)return may;
        if(frameMs>CALM_MS&&now<Math.max(since,nextAt)+PATIENCE_MS)return may;
        const image=images.loadNext();
        if(image)wait(image,SHORT_GAP_MS);
        else if(may)while(todo.length) {
          const job=todo.shift()(state);
          if(job){wait(job,BUILD_GAP_MS);break;}
        }
        return may;
      } catch(error) {
        // Nothing here may stop a frame, or fail again on the next one.
        nextAt=now+PATIENCE_MS;onError(error);
        return false;
      }
    },
    stats:()=>({system,built:[...built],failed:[...failed]}),
    dispose(){disposed=true;drop();},
  };
}
