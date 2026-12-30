import {BREAK} from './shatter-plan.mjs';

// Shared presentation timing for a planet-killing strike. A missing or malformed row stays silent.
export function activeShatter(state){
  return (Array.isArray(state?.bodyStrikes)?state.bodyStrikes:[]).find(s=>s?.kind==='shatter' && Number.isFinite(s.age) && Number.isFinite(s.charge) && s.age>=0 && s.charge>=0 && s.age<s.charge+BREAK);
}

// Move the visual origin from the snapshot's ship centre to its forward emitter.
export function strikeMuzzle(from,traffic,body,focus){
  if(!Array.isArray(from)||from.length!==3||!from.every(Number.isFinite))return from;
  const [x,y,z]=from;
  const ship=(Array.isArray(traffic)?traffic:[]).find(row=>row.hullId==='vorlon-planet-killer' && Math.hypot(row.x-x,row.y-y,row.z-z)<10);
  if(!ship)return from;
  const yaw=ship.yaw||0,pitch=ship.pitch||0,forward=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  const clearance=Math.max(0,Math.hypot(x-body.x,y-body.y,z-body.z)-body.radius);
  // Keep a visible span even when the huge hull overlaps the planet's atmosphere.
  const offset=Math.min(focus,clearance*.8);
  return [x+forward[0]*offset,y+forward[1]*offset,z+forward[2]*offset];
}
