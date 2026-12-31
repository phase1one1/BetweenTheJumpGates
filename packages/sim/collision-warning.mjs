import {shipBoxes} from './ship-boxes.mjs';
import {asteroidSweep,compoundSweep,hullBound,pointsAt} from './compound-sweep.mjs';
import {contact,collisionStrength,isRock,isSphere} from './collision-contact.mjs';
import {stationBodies} from './station-bodies.mjs';
import {combatAsteroids,MAX_ASTEROID_SPEED} from './outer-asteroids.mjs';
import {debrisBodies} from './broken-planet.mjs';
import {rockBroken} from './asteroid-fracture.mjs';
import {sweptContact} from './swept-contact.mjs';
import {inThroat} from './gate-lane.mjs';

// Collision warning: where would the pilot's real hit boxes first touch another body if both kept their velocity?
// It runs the collision step's own sweep (collision-contact.mjs) over a short look-ahead, so a wing that clips a station while the
// crosshair is clear is found the same way the step finds it. Pure and deterministic: it reads `view` (a world on the server, or
// the client's snapshot, which carries the same sites, tick, belt clock, mining fractures and system profile) and changes nothing.
//
// Covered, as in resolveShipCollisions: other ships (targets, traffic, peers, wrecks), station, port and gate hulls, belt and ore
// asteroids, the crust and stones of a broken planet. Skipped, as there: docked, jumping, destroyed ships; an NPC inside the open gate throat; broken rocks.
// Not covered, because the step does not collide with them either: whole planets.

export const LOOK_AHEAD=6;       // seconds
export const REACTION=1;         // seconds a pilot needs to notice and press brake, added to the stopping time
export const MIN_WINDOW=2.5;     // a pilot at rest still gets this much notice of a hull that is closing
export const RED_SECONDS=1.5;    // the last stretch before contact
const MIN_HARM=1;                // impact strength (hit points) below which a bump to the pilot is a scrape
const axes=['x','y','z'];
const finite=value=>Number.isFinite(value) ? value : 0;
const grounded=ship=>!ship || ship.docked || ship.jump || ship.inTransit || ship.destroyed || ship.trainingRecoverySeconds>0 || ship.hp===0 || ship.hull===0;
const pose=ship=>({x:ship.x,y:ship.y,z:ship.z,yaw:ship.yaw??0,pitch:ship.pitch??0,roll:ship.roll??0});
const later=(body,velocity,seconds)=>({...body,x:body.x+velocity[0]*seconds,y:body.y+velocity[1]*seconds,z:body.z+velocity[2]*seconds});
const velocityOf=body=>[finite(body.vx),finite(body.vy),finite(body.vz)];

// How far ahead a pilot at this speed needs notice: the time to stop, plus a second to react, never more than the look-ahead.
export function warningWindow(pilot) {
  const speed=finite(pilot.speed ?? Math.hypot(finite(pilot.vx),finite(pilot.vy),finite(pilot.vz)));
  const brake=pilot.ratedAcceleration>0 ? pilot.ratedAcceleration : Infinity;
  return Math.min(LOOK_AHEAD,Math.max(MIN_WINDOW,speed/brake+REACTION));
}

// The crust is one shell for the whole hull: the side is the one it lies on.
function crustSide(pose,hit,boxes) {
  if (!hit) return 'ahead';
  const [x,y,z]=pointsAt([[1,0,0],[0,1,0],[0,0,1]],pose).map(axis=>-axes.reduce((sum,_,i)=>sum+axis[i]*hit.normal[i],0));
  if (Math.abs(z)>=Math.abs(x) && Math.abs(z)>=Math.abs(y)) return z>=0 ? 'ahead' : 'behind';
  return Math.abs(x)>=Math.abs(y) ? x>0 ? 'right' : 'left' : y>0 ? 'up' : 'down';
}

// Which part of the pilot's own ship meets the body first, as a side. The ship's boxes are swept one by one, so a wing tip
// that touches first reads "left" or "right" even when the nose is clear of the same hull.
function sideOf(a0,a1,b0,b1,body,pilot) {
  const boxes=shipBoxes(pilot);
  if (body.crust) return crustSide(a0,contact(a0,a1,b0,b1),boxes);
  let best,first=Infinity;
  for (const box of boxes) {
    const hit=isSphere(body) ? asteroidSweep(a0,a1,[box],b0,b1) : compoundSweep(a0,a1,[box],b0,b1,body.boxes ?? shipBoxes(body));
    if (hit && hit.time<first) {first=hit.time;best=box;}
  }
  if (!best) return 'ahead';
  const across=.2*hullBound(boxes);
  const {x,y,z}=best;
  if (Math.abs(x)>=across && Math.abs(x)>=Math.abs(y)) return x>0 ? 'right' : 'left';
  if (Math.abs(y)>=across) return y>0 ? 'up' : 'down';
  return z>=0 ? 'ahead' : 'behind';
}

// Every ship-sized body the step could touch the pilot with, as {body, kind, ship}.
function candidates(view,pilot,ships,a0,a1,reach) {
  const found=[];
  const gateId=view.gate?.id;
  for (const ship of ships ?? []) {
    if (!ship || ship===pilot || ship.id===pilot.id || grounded(ship) || !Number.isFinite(ship.x)) continue;
    if (view.gate && inThroat(view,ship)) continue; // an NPC in the throat never touches a pilot
    found.push({body:ship,ship:true});
  }
  const piloted=!!(view.gate && inThroat(view,pilot));
  for (const body of stationBodies(view)) {
    if (piloted && body.id===gateId) continue;
    found.push({body,ship:false});
  }
  for (const body of debrisBodies(view,pilot.id,{x:(a0.x+a1.x)/2,y:(a0.y+a1.y)/2,z:(a0.z+a1.z)/2},reach))found.push({body,ship:false});
  for (const rock of combatAsteroids(view,{x:(a0.x+a1.x)/2,y:(a0.y+a1.y)/2,z:(a0.z+a1.z)/2},reach,view.tick)) {
    if (rockBroken(view,rock)) continue;
    found.push({body:rock,ship:false});
  }
  return found;
}

// The contacts the pilot would make within `horizon` seconds at current velocity, soonest first:
// {id, name, seconds, closing (m/s), gap (m of relative travel to contact), strength, disabled, ship, body}.
// A body that is moving away, or whose hull the pilot's path clears, is not listed.
export function predictContacts(view,pilot,ships,{horizon=LOOK_AHEAD}={}) {
  if (grounded(pilot) || !Number.isFinite(pilot.x)) return [];
  const velocity=velocityOf(pilot),a0=pose(pilot),a1=later(pilot,velocity,horizon);
  const pilotReach=hullBound(shipBoxes(pilot));
  const reach=Math.hypot(...velocity)*horizon/2+pilotReach+MAX_ASTEROID_SPEED*horizon;
  const found=[];
  for (const {body,ship} of candidates(view,pilot,ships,a0,a1,reach)) {
    const b0=pose(body),b1=later(body,velocityOf(body),horizon);
    const bound=isRock(body) ? body.radius : hullBound(body.boxes ?? shipBoxes(body));
    if (!Number.isFinite(sweptContact(a0,a1,b0,b1,pilotReach+bound))) continue;
    const hit=contact(a0,a1,b0,b1);
    if (!hit) continue;
    const closing=-axes.reduce((sum,k,i)=>sum+(finite(pilot['v'+k])-finite(body['v'+k]))*hit.normal[i],0);
    if (!(closing>0)) continue;
    const seconds=hit.time*horizon;
    const own=-axes.reduce((sum,k,i)=>sum+finite(pilot['v'+k])*hit.normal[i],0);// his own part of the closing speed: braking takes away no more than that
    const relative=Math.hypot(...axes.map(k=>finite(pilot['v'+k])-finite(body['v'+k])));
    found.push({id:body.id,name:body.name??(body.oreRock?'Asteroid':'Obstacle'),seconds,closing,own,gap:relative*seconds,
      strength:collisionStrength(closing,ship),disabled:!!body.disabled,ship,body});
  }
  return found.sort((a,b)=>a.seconds-b.seconds);
}

// Which side of the pilot's ship meets the contact first (ahead, left, right, up, down, behind). It sweeps the ship's boxes one
// by one, so it costs more than the prediction: ask it only for the contact that is being shown.
export function contactSide(pilot,hit,{horizon=LOOK_AHEAD}={}) {
  const velocity=velocityOf(pilot),a0=pose(pilot),a1=later(pilot,velocity,horizon);
  return sideOf(a0,a1,pose(hit.body),later(hit.body,velocityOf(hit.body),horizon),hit.body,pilot);
}

// Would this contact do harm worth a warning? The step's own impact curve decides: a scrape below the harmless speed is silent,
// and a disabled ship takes harm from any impact the curve counts at all.
export function harmful(contactInfo) {
  return contactInfo.disabled ? contactInfo.strength>0 : contactInfo.strength>=MIN_HARM;
}

// The contact that needs the pilot's attention now, or null: harmful, closing, and inside the notice window.
// `beside(hit)`: a ship he has to stay close to (the one on his tow line). Flying near her is his order, so she is only reported when braking now would
// just miss her: within the distance the closing speed takes to kill, plus a second to react.
export const unavoidable=(pilot,hit,stretch=1)=>hit.gap<=stretch*(hit.closing**2/(2*(pilot.ratedAcceleration>0 ? pilot.ratedAcceleration : Infinity))+hit.closing*REACTION);
export function collisionAlert(pilot,contacts,{window=warningWindow(pilot),beside=()=>false}={}) {
  return contacts.find(hit=>harmful(hit) && (beside(hit) ? unavoidable(pilot,hit) : hit.seconds<=window)) ?? null;
}

// Convenience for tests and server-side checks: predict and decide in one call.
export function collisionWarning(view,pilot,ships) {
  return collisionAlert(pilot,predictContacts(view,pilot,ships));
}
