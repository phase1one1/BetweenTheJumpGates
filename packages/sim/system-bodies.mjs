// The bodies and the star of every system (content/systems/system-bodies.json, owner 2026-12-05).
// Every system has one primary body, which sits exactly where the one global planet always sat, so ports, missions, encounter sites and
// saves stay valid. Sol also holds Luna and Mars. Static content: the lookups below are the per-system cache.
import data from '../../content/systems/system-bodies.json' with {type:'json'};

/** The planet every system had before bodies were per system (and every system's primary body still is). */
export const LEGACY_PLANET=Object.freeze({x:-2312,y:-1709,z:6868,radius:3800,clearance:78});

const legacyBody=Object.freeze({id:'primary',name:'Planet',kind:'planet',primary:true,look:'system',...LEGACY_PLANET});
const fallback=Object.freeze([legacyBody]);
const bodiesById=new Map(),starsById=new Map(),gatesById=new Map();
for(const system of data.systems??[]) {
  const bodies=(system.bodies??[]).map(body=>Object.freeze({...body}));
  bodies.sort((a,b)=>(b.primary?1:0)-(a.primary?1:0)); // the primary first
  bodiesById.set(system.id,Object.freeze(bodies));
  if(system.gate)gatesById.set(system.id,Object.freeze({yaw:system.gate.yaw??0,position:system.gate.position?Object.freeze([...system.gate.position]):null}));
  if(system.star)starsById.set(system.id,Object.freeze({...system.star,direction:Object.freeze([...system.star.direction])}));
}

/** Every body of a system, primary first. An unknown system id has the legacy planet alone. */
export const systemBodies=systemId=>bodiesById.get(systemId)??fallback;
export const primaryBody=systemId=>systemBodies(systemId)[0];
/** The configured star, or undefined for an unknown system id. */
export const systemStar=systemId=>starsById.get(systemId);
/** The angle in degrees between the point right under the sun on a body and the ground below `point` ([x,y,z]): over 90 it is night there. */
export function sunAngle(systemId,bodyId,point) {
  const body=systemBodies(systemId).find(row=>row.id===bodyId),sun=systemStar(systemId).direction,up=[point[0]-body.x,point[1]-body.y,point[2]-body.z];
  return Math.acos(up.reduce((sum,v,i)=>sum+v*sun[i],0)/(Math.hypot(...up)*Math.hypot(...sun)))*180/Math.PI;
}
/** Optional gate pose of a system: {yaw, position:[x,y,z]|null}. Absent means today's gate (on the station's axis, facing +z). */
export const systemGate=systemId=>gatesById.get(systemId);
export const systemBodyIds=()=>[...bodiesById.keys()];

const SUN_TEMPERATURE=5772;
/** Luminosity in solar units from the star's radius and surface temperature (L = R^2 (T/Tsun)^4). */
export const starLuminosity=star=>star.radiusSolar**2*(star.temperatureK/SUN_TEMPERATURE)**4;
/** Angular diameter in degrees as seen from the system: the Sun from 1 AU is 0.53 degrees. */
export const starAngularDegrees=star=>0.53*star.radiusSolar/star.distanceAu;

/** The body of a system that holds (or is nearest to) a point, with its altitude above the surface. */
export function nearestBody(systemId,p) {
  let best=null;
  for(const body of systemBodies(systemId)) {
    const altitude=Math.hypot(p.x-body.x,p.y-body.y,p.z-body.z)-body.radius;
    if(!best||altitude<best.altitude)best={body,altitude};
  }
  return best;
}
