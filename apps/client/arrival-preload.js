import {commissionNpcRoutes,initializeFleets} from '../../packages/sim/faction-fleet.mjs';
import {ensureStandingPatrols} from '../../packages/sim/fleet-ops.mjs';
import {shadowWarActive} from '../../packages/sim/campaign-era.mjs';
import {activeBelligerents} from '../../packages/sim/faction-war.mjs';
import {systemNames,systemProfiles} from '../../packages/sim/galaxy-sortie.mjs';

// What to build before the pilot reaches the next system, and when: its planets' images, then the hulls likely to be there. One job
// at a time with a gap after it, on the hyperspace lane, or on the way to the gate when the trip has no lane. A guess only saves
// time: whatever was not built ahead is built on arrival.
const LANE_SETTLE_MS=2500; // the lane's own scene is still building
const SHORT_GAP_MS=250, HULL_GAP_MS=400; // after an image or the forecast, and after a hull
const CALM_MS=34, PATIENCE_MS=3000; // wait for a calm frame, but not for ever on a slow PC
const HULLS_A_TRIP=6;
const LINGER_MS=5000; // keep the images a moment after arrival, while the planets take them over

const planetTerrain={epsilon:'desert',new_harbor:'ocean',meridian_spur:'basalt'};
const cultureTerrain={earth:'ocean',centauri:'ocean',minbari:'ice',narn:'desert',drazi:'basalt',league:'ocean',shadow:'basalt',haven:'ice'};
/** The terrain of a system's main planet. */
export const systemTerrain=(systemId,culture)=>planetTerrain[systemId]??cultureTerrain[culture]??'ice';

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
/** Hulls to expect in a system, the surest first. */
export function likelyHulls(systemId,year=2258) {
  if(forecast?.year!==year)forecast={year,rows:forecastHulls(year)};
  return forecast.rows.get(systemId)??[];
}

/**
 * @param images the scene's terrain images (terrain-textures.js): hold(terrains), loadNext()
 * @param prepareHull (hullId) => true when it built a template, false when there was nothing to build
 * @param skyTerrains (systemId) => terrains of the bodies besides the main planet
 */
export function createArrivalPreload({images,prepareHull,skyTerrains=()=>[],hullsFor=likelyHulls,onError=()=>{}}) {
  let system=null,leg=null,hulls=[],made=0,since=0,nextAt=0,latest=0,loading=false,arrivedAt=null,disposed=false;
  const failed=new Set(),built=[]; // both bounded by the number of hull types
  function drop() {system=leg=null;hulls=[];arrivedAt=null;images.hold([]);}
  function aim(trip,now) {
    if(trip.leg!==leg)since=now+(trip.leg==='lane'?LANE_SETTLE_MS:0);
    ({system,leg}=trip);
    arrivedAt=null;made=0;
    const culture=systemProfiles[system]?.culture;
    images.hold(culture?[...new Set([systemTerrain(system,culture),...skyTerrains(system)])]:[]);
    hulls=null; // the forecast is a job of its own
  }
  function buildHull(state) {
    if(!hulls) {
      hulls=hullsFor(system,state.missionSystem?.year).filter(id=>!failed.has(id));
      return;
    }
    while(hulls.length) {
      const id=hulls.shift();
      try {
        if(!prepareHull(id))continue;
        built.push(id);
        if(++made>=HULLS_A_TRIP)hulls=[];
        return;
      } catch(error) {failed.add(id);onError(error);return;}
    }
  }
  return {
    /** Once a frame. Does at most one job. */
    frame(state,pilotId,now,frameMs) {
      if(disposed)return;
      latest=now;
      try {
        const trip=tripOf(state,pilotId,system);
        if(!trip) {
          if(!system)return;
          if(state?.systemId!==system||state.hyper)return drop();
          arrivedAt??=now;
          if(now-arrivedAt>LINGER_MS)drop();
          return;
        }
        if(trip.system!==system)aim(trip,now);
        if(trip.fight||loading||now<since||now<nextAt)return;
        if(frameMs>CALM_MS&&now<Math.max(since,nextAt)+PATIENCE_MS)return;
        const job=images.loadNext();
        if(job) {
          loading=true;
          const done=()=>{loading=false;nextAt=latest+SHORT_GAP_MS;};
          job.then(done,error=>{done();onError(error);});
        } else if(!trip.crossing&&(!hulls||hulls.length)) {
          nextAt=now+(hulls?HULL_GAP_MS:SHORT_GAP_MS);
          buildHull(state);
        }
      } catch(error) {
        // Nothing here may stop a frame, or fail again on the next one.
        hulls=[];nextAt=now+PATIENCE_MS;onError(error);
      }
    },
    stats:()=>({system,built:[...built],failed:[...failed]}),
    dispose(){disposed=true;drop();},
  };
}
