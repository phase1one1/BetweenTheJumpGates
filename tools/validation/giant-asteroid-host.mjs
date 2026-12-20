// Staging host for giant-asteroid-edge.mjs (runs under the pinned Linux Node in WSL, started by startStagingHost).
// Args: <port> <staticRoot> <address> <controlDir>. Commands place the joined pilot beside the first giant asteroid of Epsilon:
//   scale   {}  pilot 700 m from the giant's near surface, a Starfury pinned against the surface for scale
//   cover   {}  as scale, plus a hostile Nial pinned behind the giant that fires at the pilot (its shots meet the rock)
//   shatter {}  breaks the giant with real sim damage (damageAsteroid), the same path a cutter or beam takes
//   state   {}  giant integrity and the small rocks around it
import {serveStaging} from './lib/host.mjs';
import {fleetFits} from '../../packages/sim/faction-fleet.mjs';
import {giantAsteroids,nearbyAsteroids} from '../../packages/sim/outer-asteroids.mjs';
import {asteroidAssay,damageAsteroid} from '../../packages/sim/asteroid-fracture.mjs';

const keep = [];
let serial = 0;
const pin = setInterval(() => { for (const k of keep) { const s = k.ship; s.x = k.x; s.y = k.y; s.z = k.z; s.vx = s.vy = s.vz = 0; s.speed = 0; s.yaw = k.yaw; s.pitch = 0; } }, 30);
pin.unref?.();

function spawn(world, pilot, hullId, role, at, yaw) {
  const fit = fleetFits[hullId] ?? {hull: 120, armor: 30, shield: 40, name: hullId};
  const id = 'giant-' + (++serial);
  const ship = {id, name: fit.name ?? hullId, kind: role, hullId, ...at, yaw, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0, speed: 0,
    hull: fit.hull * 50, maxHull: fit.hull * 50, armor: fit.armor, maxArmor: fit.armor, shield: fit.shield, maxShield: fit.shield,
    from: {...at}, to: {...at}, progress: 0, arrivalStatus: 'Holding', responseDelay: 0, alertSeconds: 3600, motivation: 'Giant asteroid check', status: 'Holding', boardable: false,
    legalRole: role === 'raider' ? 'pirate' : 'civilian', faction: role === 'raider' ? 'outlaw' : 'earth', stock: 2, cargoStock: 2, creditStock: 0,
    ...(role === 'raider' && {aggressor: pilot.id})};
  world.traffic.push(ship);
  keep.push({ship, ...at, yaw});
}

// Giants are generated belt rocks that ride their rings: take the slowest one (it barely drifts while the check runs).
const slowest = (world) => giantAsteroids(world).sort((a, b) => Math.hypot(a.vx, a.vy, a.vz) - Math.hypot(b.vx, b.vy, b.vz))[0];
let chosen;

function stage(h, withRaider) {
  const pilot = h.pilotOf();
  const giant = chosen = slowest(h.worldOf(pilot)), R = giant.radius;
  h.place(pilot, 'epsilon', [giant.x, giant.y, giant.z - R - 700], {yaw: 0});
  pilot.hull = pilot.maxHull = 1e7; pilot.shield = pilot.maxShield = 1e7;
  const world = h.worldOf(pilot);
  world.traffic = []; world.ambientTraffic = []; world.raiders = []; keep.length = 0;
  spawn(world, pilot, 'starfury', 'escort', {x: giant.x + 90, y: giant.y + 15, z: giant.z - R - 120}, 0);
  if (withRaider) spawn(world, pilot, 'nial', 'raider', {x: giant.x, y: giant.y, z: giant.z + R + 260}, Math.PI);
  return giant;
}

await serveStaging({
  commands: {
    scale(cmd, h) { const g = stage(h, false); return {giant: g.id, at: [g.x, g.y, g.z].map(Math.round)}; },
    // Same spot, nose turned away: the giant is behind the camera (frame-cost comparison).
    away(cmd, h) { const g = stage(h, false); const p = h.pilotOf(); p.yaw = Math.PI; return {giant: g.id}; },
    // The same giant seen from 4 km out (belt flight distance), nose towards it.
    far(cmd, h) { const g = stage(h, false); const p = h.pilotOf(); h.place(p, 'epsilon', [g.x, g.y, g.z - g.radius - 4000], {yaw: 0}); return {giant: g.id}; },
    cover(cmd, h) { const g = stage(h, true); return {giant: g.id}; },
    shatter(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot), giant = giantAsteroids(world).find((g) => g.id === chosen.id);
      return {layer: damageAsteroid(world, giant, asteroidAssay(giant).maxIntegrity, pilot)};
    },
    state(cmd, h) {
      const pilot = h.pilotOf(), world = h.worldOf(pilot), giant = giantAsteroids(world).find((g) => g.id === chosen.id);
      const rocks = nearbyAsteroids(world, giant, giant.radius + 100);
      return {integrity: world.mining?.fractures?.[giant.id]?.integrity ?? null, max: asteroidAssay(giant).maxIntegrity, rocks: rocks.map((r) => r.id + ':' + r.radius.toFixed(0))};
    },
  },
  view: (h) => { const p = h.pilotOf(); return p && {x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z)}; },
});
