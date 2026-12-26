import {systemBodies} from './system-bodies.mjs';

export const BELT_INNER_RADIUS = 1800;
export const SYSTEM_RADIUS = 30000;
const cellSize = 760;
export const maxRockRadius = 74;
const surveyInner = 6500, surveyOuter = 7350, surveyRockRadius = 36;
const turns = 2 * Math.PI;
const maxOrbitRate = 0.0005;
// Keep the old 20 km belt's chart coordinates and occupancy so saved ore and
// fractures still belong to the same rocks. New bands use physical distances.
const innerBeltLimit=20000, innerBeltEdge=innerBeltLimit-maxRockRadius;
const chartRadius=30000, fixedCore=10000;
const radialScale=(innerBeltEdge-fixedCore)/(chartRadius-fixedCore);
export const orbitRadius=r=>r<=fixedCore?r:fixedCore+(r-fixedCore)*radialScale;
const chartDistance=r=>r<=fixedCore?r:fixedCore+(r-fixedCore)/radialScale;
const bandOrigin=5000;
const firstBand=Math.floor((BELT_INNER_RADIUS-bandOrigin)/cellSize);
const firstOuterBand=Math.ceil((chartRadius-bandOrigin)/cellSize);
const outerBandOrigin=innerBeltEdge-firstOuterBand*cellSize;
const lastBand=Math.ceil((SYSTEM_RADIUS-outerBandOrigin)/cellSize)-1;
const bandAt=r=>r<innerBeltEdge?Math.floor((chartDistance(r)-bandOrigin)/cellSize):Math.floor((r-outerBandOrigin)/cellSize);
const cachedBands = new Map();
const batchWorkLimit = 768;
export const MAX_ASTEROID_SPEED = SYSTEM_RADIUS * maxOrbitRate;

function mix(value) {
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  return (value ^ (value >>> 15)) >>> 0;
}

function systemSeed(id) {
  let seed = 2166136261;
  for (const character of id) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  return mix(seed);
}

function sample(seed, channel) {
  return mix(seed + Math.imul(channel, 0x9e3779b9)) / 0x100000000;
}

function dot(a,b) {
  return a.x*b.x + a.y*b.y + a.z*b.z;
}

function intersects(a,b,distance) {
  const x = a.x-b.x, y = a.y-b.y, z = a.z-b.z;
  return x*x+y*y+z*z <= distance*distance;
}

// Check the entire orbital circle so a rock never appears or disappears when it
// passes a cleared approach. Most authored sites fall inside the empty core.
function orbitalClearance(distance, axis, site) {
  const height = dot(site,axis);
  const inPlane = Math.sqrt(Math.max(0, dot(site,site)-height*height));
  return Math.hypot(height, distance-inPlane);
}

// Equal radial steps, increasing numbers of orbital planes, and roughly equal
// slot lengths yield comparable sample volumes at every radius. The density
// curve below then controls actual occupancy. Cache geometry only, never rocks.
function orbitalBand(system, band) {
  const key = system+':'+band;
  if (cachedBands.has(key)) return cachedBands.get(key);
  const extension=band>=firstOuterBand;
  const origin=extension?outerBandOrigin:bandOrigin;
  const limit=extension?SYSTEM_RADIUS:chartRadius;
  const inner = Math.max(BELT_INNER_RADIUS,origin+cellSize*band);
  const outer = Math.min(origin+cellSize*(band+1),limit);
  const middle = (inner+outer)/2;
  const slots = Math.ceil(turns*middle/cellSize);
  const count = Math.ceil(4*middle*(outer-inner)/(cellSize*cellSize));
  const bandSeed = mix(system+Math.imul(band,0x9e3779b9));
  const twist = turns*sample(bandSeed,0);
  const rings = [];
  for (let index=0; index<count; index++) {
    const seed = mix(bandSeed+index);
    // Spread orbit normals evenly in three dimensions using a Fibonacci sphere.
    const y = 2*(index+0.5)/count-1;
    const yaw = twist+index*Math.PI*(3-Math.sqrt(5));
    const horizontal = Math.sqrt(1-y*y);
    const cosine = Math.cos(yaw), sine = Math.sin(yaw);
    const axis = {x:horizontal*cosine, y, z:horizontal*sine};
    const u = {x:sine, y:0, z:-cosine};
    const v = {x:-y*cosine, y:horizontal, z:-y*sine};
    const rate = (sample(seed,11)<0.5 ? -1 : 1)*maxOrbitRate*(0.42+0.58*sample(seed,12));
    rings.push({index,seed,axis,u,v,rate,phase:turns*sample(seed,13)});
  }
  // Empty slots depend only on the seeded orbit, never on the query, clock,
  // cleared sites or fracture state. One bit per slot, evicted with the band.
  const emptySlots = new Uint32Array(Math.ceil(count*slots/32));
  const result = {inner,outer,slots,rings,emptySlots};
  if (cachedBands.size>=64) cachedBands.delete(cachedBands.keys().next().value);
  cachedBands.set(key,result);
  return result;
}

function clearedZones(world, position, range) {
  const zones = systemBodies(world.systemId).map(body=>({...body, clearance:body.radius+1000}));
  for (const site of world.sites ?? []) {
    if (!['port','gate','signal'].includes(site.kind)) continue;
    zones.push({...site, clearance:(site.radius || 0)+1000});
  }
  // Radial distance is conserved by rotation. This inexpensive test eliminates
  // zones that cannot intersect any orbit in this query.
  const radial = Math.hypot(position.x,position.y,position.z);
  return zones.filter(site => Math.abs(radial - Math.hypot(site.x,site.y,site.z)) <= range + GIANT_RADIUS*2 + site.clearance);
}

function body(id, seed, point, axis, rate, radius) {
  const spinY = sample(seed,6)*2-1;
  const spinYaw = turns*sample(seed,7);
  const spinHorizontal = Math.sqrt(1-spinY*spinY);
  return {
    id, seed, oreRock:true, ...point, radius,
    vx:rate*(axis.y*point.z-axis.z*point.y),
    vy:rate*(axis.z*point.x-axis.x*point.z),
    vz:rate*(axis.x*point.y-axis.y*point.x),
    spinAxis:{x:spinHorizontal*Math.cos(spinYaw), y:spinY, z:spinHorizontal*Math.sin(spinYaw)},
    spinRate:(0.035+0.25*sample(seed,8))*Math.sqrt(18/radius),
    spinPhase:turns*sample(seed,9),
    initialOre:2+Math.floor(radius/9)+Math.floor(4*sample(seed,10)),
  };
}

function beltSeconds(world,tick) {
  return ((tick ?? 0) + (world.beltTickOffset ?? 0))/30;
}

// A surveyed deposit gives pilots a reachable first claim even where the
// natural distribution is still sparse. Its orbit lies clear of the planet.
export function firstBeltAsteroid(world, tick=world.tick) {
  const seed = systemSeed(world.systemId);
  const radius = surveyInner+(surveyOuter-surveyInner)*sample(seed,1);
  const rate = 0.00029;
  const angle = turns*sample(seed,2) + rate*beltSeconds(world,tick);
  const point = {x:radius*Math.cos(angle), y:radius*Math.sin(angle), z:0};
  return body('outer-rock-'+world.systemId+'-survey',seed,point,{x:0,y:0,z:1},rate,surveyRockRadius);
}

// --- Giant asteroids (owner 2026-11-28): solid cover in fights --------------------------------------------------
// A giant is 5x the largest ordinary rock and has 4x its integrity (asteroidAssay). Owner 2026-11-28: giants are generated, not
// placed. Each occupied belt slot becomes a giant with probability GIANT_FRACTION (its own seed decides), but only on an orbit
// at least GIANT_MIN_ORBIT from the centre (1 km outside where asteroids start). A giant rides its ring like any other rock, so
// the same system and tick give the same giants on server and client and nothing is saved: a broken giant is a fracture record
// on its rock id. Broken, it leaves GIANT_FRAGMENTS ordinary small rocks in its place. Whole-orbit checks (giantOrbitOk) keep a
// giant off the dock and gate lane (station-to-gate axis), the planet, port/gate/signal sites, the contract fight area and
// the sighting point at every moment of its orbit; a slot that fails them stays an ordinary rock.
export const GIANT_RADIUS=7.5*maxRockRadius;// owner 2026-11-28: 50% bigger than the first 5x
export const GIANT_INTEGRITY_FACTOR=4;
export const GIANT_FRAGMENTS=5;
export const GIANT_MIN_ORBIT=BELT_INNER_RADIUS+1000;
// Owner 2026-11-28 (render cost): ordinary rock density is halved. Occupancy keeps the same hash, so every remaining rock keeps its
// id and old fracture records still match; removed rocks' records simply go unused. GIANT_FRACTION is doubled to keep the giant count.
export const ROCK_DENSITY=0.5;// share of the original belt slot occupancy that is kept
export const GIANT_FRACTION=0.0008;// share of occupied belt slots (beyond GIANT_MIN_ORBIT) that become giants
const outerSlotDensity=.10;// limit the added fringe's collision and scenery costs
const outerGiantFraction=.003;// keep visible landmarks in the sparser fringe
const giantAxis={x:0,y:1,z:0};
const giantProtected=(()=>{// points (with clearance beyond the giant radius) no giant orbit may come near
  const points=[];
  for(let z=-600; z<=4300; z+=400)points.push({x:0,y:0,z,clearance:1300});// station-to-gate lane
  for(let x=3500; x<=5200; x+=425)for(let y=0; y<=300; y+=300)for(let z=2900; z<=4000; z+=275)points.push({x,y,z,clearance:500});// contract fight area
  points.push({x:6800,y:350,z:5400,clearance:700});// observation contact
  return points;
})();

function giantOrbitOk(distance,axis,zones,limit) {
  if(distance<GIANT_MIN_ORBIT || distance+GIANT_RADIUS>limit)return false;
  if(zones.some(site=>orbitalClearance(distance,axis,site)<site.clearance+GIANT_RADIUS))return false;
  return !giantProtected.some(point=>orbitalClearance(distance,axis,point)<point.clearance+GIANT_RADIUS);
}

// Every giant of the system at the given tick, intact (a broken one is still listed: check rockBroken). For tests and tools;
// the game queries nearbyAsteroids.
export function giantAsteroids(world,tick=world?.tick) {
  const systemId=world?.systemId;
  if(!systemId || world.combatSpace)return [];
  return nearbyAsteroids({...world,mining:undefined},{x:0,y:0,z:0},SYSTEM_RADIUS+GIANT_RADIUS,tick,true);
}

export function giantFragments(giant) {
  if(giant.fragments)return giant.fragments;
  const pieces=[];
  for(let i=0; i<GIANT_FRAGMENTS; i++) {
    const up=1-2*(i+.5)/GIANT_FRAGMENTS, a=i*2.39996+giant.seed%113*.116, side=Math.sqrt(1-up*up);
    const seed=mix(giant.seed+Math.imul(i+1,0x9e3779b9));
    const radius=26+20*sample(seed,30);
    const point={x:giant.x+Math.cos(a)*side*giant.radius*.5,y:giant.y+up*giant.radius*.5,z:giant.z+Math.sin(a)*side*giant.radius*.5};
    const piece=body(giant.id+'-frag-'+i,seed,point,giantAxis,0,radius);
    piece.vx=giant.vx;piece.vy=giant.vy;piece.vz=giant.vz;// the pieces drift on with the old giant's ring
    piece.fragmentOf=giant.id;
    pieces.push(piece);
  }
  Object.defineProperty(giant,'fragments',{value:pieces,enumerable:false});
  return pieces;
}

// The authority, renderer and mining queries derive the same poses from the
// world's 30 Hz tick and saved belt clock offset. Nothing spawns per player or
// needs an entity save. Ore depletion can be stored against the stable rock ID.
export function nearbyAsteroids(world, position, range, tick=world.tick, giantsOnly=false) {
  return scanAsteroids(world,position,range,tick,giantsOnly,false).next().value ?? [];
}

// Negative broad phase for ships steering, colliding and firing in the same
// patch of sky, in every system: most fleets fly where no pilot is. Keep a conservative list per 800 m cell for eight seconds.
// Scan without clearance or fractures: a possible giant encloses both its
// ordinary fallback and all fragments. Only the exact scan emits contacts,
// preserving slot order, live site clearances and same-tick mining changes.
const combatCells=new WeakMap();
const cellWidth=800,windowSeconds=8,drift=MAX_ASTEROID_SPEED*windowSeconds+1;
export function combatAsteroids(world,position,range,tick=world.tick,giantsOnly=false){
  const exact=()=>nearbyAsteroids(world,position,range,tick,giantsOnly);
  if(!(range>=0 && range<=1400))return exact();
  if(world.combatSpace||world.hyper)return [];
  const clock=beltSeconds(world,tick);
  if(!Number.isFinite(clock)||Math.abs(clock)>1e10)return exact();
  const radial=Math.hypot(position.x,position.y,position.z);
  if(!Number.isFinite(radial)||radial+range<BELT_INNER_RADIUS||radial-range>SYSTEM_RADIUS)return [];
  const epoch=Math.floor(clock/windowSeconds);
  let cache=combatCells.get(world);
  if(!cache||cache.epoch!==epoch||cache.system!==world.systemId){
    cache={epoch,system:world.systemId,cells:new Map()};
    combatCells.set(world,cache);
  }
  const x=Math.round(position.x/cellWidth),y=Math.round(position.y/cellWidth),z=Math.round(position.z/cellWidth);
  const size=range<=250?250:1400,key=[x,y,z,size].join(',');
  let rocks=cache.cells.get(key);
  if(!rocks){
    const centre={x:x*cellWidth,y:y*cellWidth,z:z*cellWidth};
    const reach=size+cellWidth*Math.sqrt(3)/2+drift;
    rocks=scanAsteroids(world,centre,reach,tick,false,false,true).next().value??[];
    if(cache.cells.size>=512)cache.cells.delete(cache.cells.keys().next().value);
    cache.cells.set(key,rocks);
  }
  for(const rock of rocks){
    if((!giantsOnly||rock.giant)&&intersects(rock,position,range+rock.radius+drift))return exact();
  }
  return [];
}

// A long scenery scan can pause after a fixed amount of slot and ring work.
// Each batch uses the same query, clock, clearance and ordering as collision and mining.
export function asteroidBatches(world,position,range) {
  return scanAsteroids(world,position,range,world.tick,false,true);
}

function* scanAsteroids(world, position, range, tick, giantsOnly, batched, potential=false) {
  if (!Number.isFinite(range) || range < 0) return;
  // No asteroids in hyperspace, ever: the ambush combat world flies in lane coordinates and holds none.
  if (world.combatSpace || world.hyper) return;
  const radial = Math.hypot(position.x,position.y,position.z);
  if (!Number.isFinite(radial) || radial+range < BELT_INNER_RADIUS || radial-range > SYSTEM_RADIUS) return;

  let rocks = [], work = 0;
  if (giantsOnly && radial+range+GIANT_RADIUS<GIANT_MIN_ORBIT) return;
  if (!giantsOnly && radial-range <= surveyOuter+surveyRockRadius && radial+range >= surveyInner-surveyRockRadius) {
    const surveyed = firstBeltAsteroid(world,tick);
    if (intersects(surveyed,position,range+surveyed.radius)) rocks.push(surveyed);
  }
  const zones = potential ? [] : clearedZones(world,position,range);
  const system = systemSeed(world.systemId);
  const seconds = beltSeconds(world,tick);
  const padding = range+GIANT_RADIUS;
  const radialDifference=radial*radial-padding*padding;
  const closestOrbit=Math.sqrt(Math.max(0,radialDifference));
  const lower = Math.max(firstBand,bandAt(radial-padding));
  const upper = Math.min(lastBand,bandAt(radial+padding));
  for (let band=lower; band<=upper; band++) {
    const {inner,outer,slots,rings,emptySlots} = orbitalBand(system,band);
    const extension=band>=firstOuterBand;
    const toDistance=extension?r=>r:orbitRadius;
    const limit=extension?SYSTEM_RADIUS:innerBeltLimit;
    const giantFraction=extension?outerGiantFraction:GIANT_FRACTION;
    const slotAngle = turns/slots;
    // For a wide scan refine the angular bound using the radius interval of
    // this band. The nearest possible slot minimizes (r² + radial² - padding²)/r.
    const boundOrbit=Math.max(toDistance(inner),Math.min(toDistance(outer),closestOrbit));
    const projectionNeeded=(boundOrbit*boundOrbit+radialDifference)/(2*boundOrbit)-1e-9;
    for (const ring of rings) {
      if (batched && ++work>=batchWorkLimit) { yield rocks; rocks=[]; work=1; }
      if (Math.abs(dot(position,ring.axis))>padding) continue;
      const a = dot(position,ring.u), b = dot(position,ring.v);
      const projected = Math.hypot(a,b);
      if (batched && projected<projectionNeeded) continue;
      const phase = ring.phase+ring.rate*seconds;
      // Find only slots whose moving arcs cross the search sphere. Wrapping the
      // slot into [0,slots) keeps a deposit's ID stable across full revolutions.
      const direction = (Math.atan2(b,a)-phase)%turns;
      let spread = projected>padding ? Math.asin(padding/projected) : Math.PI;
      if (batched && projected>0 && projectionNeeded>-projected) {
        const tighterSpread=Math.acos(projectionNeeded/projected);
        // An almost-full arc can repeat its first wrapped slot at the end.
        // Keep the original ordering when pruning cannot exclude a full slot.
        if(tighterSpread<=Math.PI-slotAngle)spread=Math.min(spread,tighterSpread);
      }
      const first = Math.floor((direction-spread)/slotAngle);
      const end = Math.min(first+slots-1,Math.floor((direction+spread)/slotAngle));
      if (batched) work+=end-first+1;
      for (let i=first; i<=end; i++) {
        const slot = ((i%slots)+slots)%slots;
        const index=ring.index*slots+slot,word=index>>>5,bit=1<<(index&31);
        if(emptySlots[word]&bit)continue;
        const seed = mix(ring.seed+Math.imul(slot,0x9e3779b9));
        if (giantsOnly && sample(seed,20)>=giantFraction) continue;
        const chart=inner+(outer-inner)*sample(seed,1);
        const distance=toDistance(chart);
        let density=outerSlotDensity;
        if(!extension){
          const gradient=(distance-BELT_INNER_RADIUS)/(innerBeltLimit-BELT_INNER_RADIUS);
          // Compensate for the compressed chart's shell volume.
          const volume=chart<=fixedCore?1:radialScale*(distance/chart)**2;
          density=(0.018+0.762*gradient**1.5)*volume;
        }
        if(sample(seed,4)>=density*ROCK_DENSITY){emptySlots[word]|=bit;continue;}
        const giant = (giantsOnly || sample(seed,20)<giantFraction) && giantOrbitOk(distance,ring.axis,zones,limit);
        if (giantsOnly && !giant) continue;
        const radius = giant ? GIANT_RADIUS : 10+(maxRockRadius-10)*sample(seed,3)**2;
        if (distance-radius<BELT_INNER_RADIUS || distance+radius>limit) continue;
        const angle = phase+slotAngle*(slot+sample(seed,2));
        const alongU = distance*Math.cos(angle), alongV = distance*Math.sin(angle);
        const point = {
          x:ring.u.x*alongU+ring.v.x*alongV,
          y:ring.u.y*alongU+ring.v.y*alongV,
          z:ring.u.z*alongU+ring.v.z*alongV,
        };
        if (!intersects(point,position,range+radius)) continue;
        if (zones.some(site => orbitalClearance(distance,ring.axis,site)<site.clearance+radius)) continue;
        const id = 'outer-rock-'+world.systemId+'-'+[band,ring.index,slot].join('.');
        const rock = body(id,seed,point,ring.axis,ring.rate,radius);
        if (!giant) { rocks.push(rock); continue; }
        rock.giant=true;rock.initialOre=0;rock.spinRate=.012+.01*sample(seed,8);
        // A broken giant leaves its fragments: ordinary small rocks that are cut and mined like any other.
        if (!potential && !giantsOnly && world.mining?.fractures?.[id]?.integrity===0) {
          for (const piece of giantFragments(rock)) if (intersects(piece,position,range+piece.radius)) rocks.push({...piece});
        } else rocks.push(rock);
      }
    }
  }
  yield rocks;
}
