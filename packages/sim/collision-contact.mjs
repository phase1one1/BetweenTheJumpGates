import {shipBoxes} from './ship-boxes.mjs';
import {crustSweep} from './broken-planet.mjs';
import {asteroidSweep,compoundSweep} from './compound-sweep.mjs';

// The one hull-to-hull test of the collision step (flight-collisions.mjs) and of the collision warning
// (collision-warning.mjs): a ship's real hit boxes swept from pose a0 to a against a body from b0 to b.
// An ore rock and a stone of a broken planet are spheres (asteroidSweep), its crust is a shell (crustSweep); everything else is a compound of boxes (its own `boxes`, or its hull's).
// The result is {time (fraction of the step), normal (points from b toward a), depth} or null.
export const isSphere=body=>!!(body.oreRock||body.sphere);
/** Solid scenery that nothing moves: a ship that meets it takes the whole push. */
export const isRock=body=>!!(body.oreRock||body.debris);
export function contact(a0,a,b0,b) {
  if(b.crust)return crustSweep(a0,a,b0,b);
  return isSphere(b) ? asteroidSweep(a0,a,shipBoxes(a),b0,b) :
    compoundSweep(a0,a,shipBoxes(a),b0,b,b.boxes ?? shipBoxes(b));
}

// Closing speeds up to this (m/s) never hurt anyone: the impact curve below starts here.
export const HARMLESS_CLOSING=12;

// Impact strength of one contact at a closing speed (m/s). A ship hitting a ship counts double.
// resolvePair applies it; the collision warning asks it whether a bump would do any harm.
export function collisionStrength(closing,shipImpact) {
  return Math.min(65,Math.max(0,closing-HARMLESS_CLOSING)*.28)*(shipImpact?2:1);
}
