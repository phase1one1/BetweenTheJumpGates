// Shared by the rendered globes, orbital protection, traffic and encounter placement.
// The offset leaves the gate corridor and previously issued far-side contracts in space.
import {LEGACY_PLANET} from './system-bodies.mjs';
import {fieldWall,solidBodies,steeringBodies} from './broken-planet.mjs';

/** @deprecated The legacy planet, which is every system's primary body. Use systemBodies(systemId) / primaryBody(systemId) (system-bodies.mjs). */
export const planetBody = LEGACY_PLANET;
const legacyList=Object.freeze([planetBody]);

/** Altitude above the nearest body's surface: of the given bodies (a system's systemBodies), by default the primary planet. */
export function planetAltitude(p,bodies=legacyList) {
  let low=Infinity;
  for(const b of bodies)low=Math.min(low,Math.hypot(p.x-b.x,p.y-b.y,p.z-b.z)-b.radius);
  return low;
}

// Survey traffic stays on the gate-facing hemisphere. Aim above the incoming
// lane so the inspection loop is offset from the mouth even at the closest gate.
export function surveyFlybyWaypoint(gate) {
  const dx=gate.x-planetBody.x, dz=gate.z-planetBody.z;
  const dy=gate.y-planetBody.y+0.55*Math.hypot(dx,dz);
  const scale=(planetBody.radius+840)/Math.hypot(dx,dy,dz);
  return {x:planetBody.x+dx*scale,y:planetBody.y+dy*scale,z:planetBody.z+dz*scale};
}

// Resolve the whole movement segment so a fast approach cannot skip the shell.
export function protectOrbit(p, start, dt, bodies=legacyList) {
  const held=p.orbitHold;
  let hold=false;
  for(const body of bodies) {
    p.orbitHold=held;
    protectBody(p,start,dt,body);
    hold=hold||p.orbitHold;
  }
  p.orbitHold=hold;
}

function protectBody(p, start, dt, planetBody) {
  const radius=planetBody.radius+planetBody.clearance;
  const x=start.x-planetBody.x,y=start.y-planetBody.y,z=start.z-planetBody.z;
  const length=Math.hypot(x,y,z);
  const dx=p.x-start.x,dy=p.y-start.y,dz=p.z-start.z;
  const distance2=dx*dx+dy*dy+dz*dz;
  const dot=x*dx+y*dy+z*dz;
  const c=length*length-radius*radius;
  const holding=p.orbitHold && Math.abs(length-radius)<0.1 && dot<=length*dt*.5;
  p.orbitHold=false;
  let t=0;
  if(!holding && c>0.01) {
    if(dot>=0 || !distance2)return;
    const discriminant=dot*dot-distance2*c;
    if(discriminant<0)return;
    t=c/(-dot+Math.sqrt(discriminant));
    if(t>1)return;
  } else if(!holding && length>=radius-0.001 && dot>=0)return;
  p.orbitHold=true;
  const hx=x+t*dx,hy=y+t*dy,hz=z+t*dz;
  const h=Math.hypot(hx,hy,hz);
  const nx=h?hx/h:0,ny=h?hy/h:1,nz=h?hz/h:0;
  const inward=p.vx*nx+p.vy*ny+p.vz*nz;
  let tx=p.vx-inward*nx,ty=p.vy-inward*ny,tz=p.vz-inward*nz;
  let mag=Math.hypot(tx,ty,tz);
  if(mag<0.001) {
    // A head-on approach takes the local eastbound lane, including at a pole.
    if(Math.abs(ny)<0.95){tx=nz;ty=0;tz=-nx;}
    else {tx=0;ty=-nz;tz=ny;}
    mag=Math.hypot(tx,ty,tz);
  }
  tx/=mag;ty/=mag;tz/=mag;
  const speed=Math.hypot(p.vx,p.vy,p.vz);
  const arc=(1-t)*dt*speed/radius;
  const cos=Math.cos(arc),sin=Math.sin(arc);
  p.x=planetBody.x+radius*(nx*cos+tx*sin);
  p.y=planetBody.y+radius*(ny*cos+ty*sin);
  p.z=planetBody.z+radius*(nz*cos+tz*sin);
  p.vx=speed*(tx*cos-nx*sin);
  p.vy=speed*(ty*cos-ny*sin);
  p.vz=speed*(tz*cos-nz*sin);
}

// Planets are solid (owner 2026-12-03): ships cannot pass through the globe, weapons stop at its surface, and NPCs steer around it.
// Every flight world has its system's bodies (Sol: Earth, Luna, Mars), except a hyperspace lane and an ambush's combat space (they have none).
export const planetSolid=world=>!world?.combatSpace && !world?.hyper;
/** The bodies of a world's system as ships steer round them, or null where the world has none (a hyperspace lane, a combat space). Pass as flyToward's
 * avoidPlanet. A broken planet counts as the ball round all of its pieces (`field:true`). */
export const worldBodies=(world,id)=>planetSolid(world)?steeringBodies(world,id):null;
/** The same, as solid globes: a broken planet has only its core left, and its pieces are solid by themselves (broken-planet.mjs). */
export const worldGlobes=(world,id)=>planetSolid(world)?solidBodies(world,id):null;
const shellOf=body=>body.radius+body.clearance;

/** Distance along the unit `axis` from `from` to the nearest body's surface, or a piece of a broken planet, when the ray enters one within `limit`, else null. */
export function planetWall(world,from,axis,limit) {
  const bodies=worldGlobes(world);
  if(!bodies)return null;
  let hit=fieldWall(world,from,axis,limit);
  for(const body of bodies) {
    const x=from.x-body.x,y=from.y-body.y,z=from.z-body.z;
    const b=x*axis.x+y*axis.y+z*axis.z,c=x*x+y*y+z*z-body.radius*body.radius;
    if(!(c>0) || b>=0)continue; // already inside, or moving away
    const discriminant=b*b-c;
    if(discriminant<0)continue;
    const t=-b-Math.sqrt(discriminant);
    if(t<=limit && (hit===null || t<hit))hit=Math.max(0,t);
  }
  return hit;
}

/** Does the planet sit on the straight line between two points? Used so NPCs hold fire instead of shooting into it. */
export function planetBlocks(world,a,b) {
  if(!planetSolid(world))return false;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,length=Math.hypot(dx,dy,dz);
  if(!(length>0))return false;
  return planetWall(world,a,{x:dx/length,y:dy/length,z:dz/length},length)!==null;
}

/**
 * The tangent waypoint that takes a ship round the planet when its straight line to `to` crosses the shell (plus `margin`), else null.
 * It is recomputed every tick, so the ship walks the shell's tangents; the waypoint sits slightly outside the test radius so it never stalls.
 */
export function planetDetour(from,to,margin=160,bodies=legacyList) {
  let best=null;
  for(const body of bodies) {
    const found=detourAround(body,from,to,margin);
    if(found && (!best || found.t<best.t))best=found;
  }
  return best?.point??null;
}

/** Where a pilot steers first when a planet stands between `from` and `to`: the tangent waypoint, or null when the way is clear. A place on the planet
 * itself (a surface port) is flown to directly. The mission marker (flight-marks.mjs) and the player model use it. */
export function wayRound(from,to,bodies) {
  if(!bodies || ![from?.x,from?.y,from?.z,to?.x,to?.y,to?.z].every(Number.isFinite))return null;
  if(bodies.some(body=>Math.hypot(to.x-body.x,to.y-body.y,to.z-body.z)<shellOf(body)+600))return null;
  return planetDetour(from,to,160,bodies);
}

/** Metres of the way a ship flies from `from` to `to` ({x,y,z}) when it goes round the bodies with planetDetour. */
export function detourLength(from,to,bodies=legacyList,margin=160) {
  let at=from,metres=0;
  for(let leg=0;leg<40;leg++) {
    const next=planetDetour(at,to,margin,bodies);
    if(!next)break;
    metres+=Math.hypot(next.x-at.x,next.y-at.y,next.z-at.z);at=next;
  }
  return metres+Math.hypot(to.x-at.x,to.y-at.y,to.z-at.z);
}

function detourAround(planetBody,from,to,margin) {
  const test=shellOf(planetBody)+margin,wayRadius=test*1.05;
  const px=from.x-planetBody.x,py=from.y-planetBody.y,pz=from.z-planetBody.z;
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,span=dx*dx+dy*dy+dz*dz;
  if(!(span>0))return null;
  if(planetBody.field && Math.hypot(to.x-planetBody.x,to.y-planetBody.y,to.z-planetBody.z)<wayRadius)return null; // a place in the debris is flown to directly
  const t=-(px*dx+py*dy+pz*dz)/span;
  if(t<=0)return null; // already moving away from the closest approach
  const k=Math.min(1,t),cx=px+dx*k,cy=py+dy*k,cz=pz+dz*k;
  if(cx*cx+cy*cy+cz*cz>=test*test)return null;
  const d=Math.hypot(px,py,pz);
  if(!(d>0))return null;
  const ux=px/d,uy=py/d,uz=pz/d;
  // The side to pass on: toward where the target lies off the radial line from the planet.
  const wx=to.x-planetBody.x,wy=to.y-planetBody.y,wz=to.z-planetBody.z,along=wx*ux+wy*uy+wz*uz;
  let vx=wx-along*ux,vy=wy-along*uy,vz=wz-along*uz,v=Math.hypot(vx,vy,vz);
  if(v<1e-6*Math.hypot(wx,wy,wz)+1e-9) { // head-on: a fixed, deterministic side
    vx=uy*1-uz*0;vy=uz*0-ux*1;vz=0;v=Math.hypot(vx,vy,vz);
    if(v<1e-6){vx=0;vy=-uz;vz=uy;v=Math.hypot(vx,vy,vz)||1;}
  }
  vx/=v;vy/=v;vz/=v;
  const alpha=Math.max(Math.acos(Math.min(1,wayRadius/Math.max(d,wayRadius))),.18),cos=Math.cos(alpha),sin=Math.sin(alpha);
  return {t,point:{x:planetBody.x+wayRadius*(ux*cos+vx*sin),y:planetBody.y+wayRadius*(uy*cos+vy*sin),z:planetBody.z+wayRadius*(uz*cos+vz*sin)}};
}

/** Keeps an NPC ship out of the planet after it has moved from `start` (the player's rule: protectOrbit). One failure stays local. */
export function keepOutOfPlanet(world,ship,start,dt) {
  const all=worldGlobes(world);
  if(!all || !start || !(dt>0) || ship.grounded)return;
  if(![ship.x,ship.y,ship.z,start.x,start.y,start.z].every(Number.isFinite))return;
  const travel=Math.hypot(ship.x-start.x,ship.y-start.y,ship.z-start.z);
  const near=all.filter(body=>Math.hypot(start.x-body.x,start.y-body.y,start.z-body.z)<=shellOf(body)+travel+1);
  if(!near.length)return;
  try {
    const own=[ship.vx,ship.vy,ship.vz].every(Number.isFinite);
    if(!own){ship.vx=(ship.x-start.x)/dt;ship.vy=(ship.y-start.y)/dt;ship.vz=(ship.z-start.z)/dt;}
    protectOrbit(ship,start,dt,near);
    if([ship.x,ship.y,ship.z,ship.vx,ship.vy,ship.vz].some(value=>!Number.isFinite(value))){ship.x=start.x;ship.y=start.y;ship.z=start.z;ship.vx=ship.vy=ship.vz=0;}
    if(Number.isFinite(ship.speed))ship.speed=Math.hypot(ship.vx,ship.vy,ship.vz);
  } catch(error) {ship.orbitHold=false;}
}
