// How fast a ship on a mission route flies (owner 2026-12-19: "NPCs should fly at the normal speed their ships are capable of unless damaged").
// A route without a `speed` flies at the hull's own speed limit, and a group at the limit of its slowest ship, so it stays together. An authored
// `speed` is for a ship that has a reason to be slow (damaged, or staged): m/s before the ship speed scale, as it always was.
import {shipSpeedScale} from './ship-speed.mjs';
import {hullPerformance} from './npc-performance.mjs';

/** The m/s that ships ({hullId}) can all keep up. */
export const groupPace=ships=>Math.min(...ships.map(ship=>hullPerformance(ship.hullId).speedLimit));
/** The acceleration (m/s2) they can all match, for a group at its hulls' own speed: without it a quick hull runs into a slow one while they set out. */
export const routeAccel=(route,ships)=>Number.isFinite(route?.speed)?Infinity:Math.min(...ships.map(ship=>hullPerformance(ship.hullId).ratedAcceleration));
/** The m/s a route asks for. `ships` are the ones that travel together and can still fly. */
export const routePace=(route,ships)=>Number.isFinite(route.speed)?route.speed*shipSpeedScale:groupPace(ships);
