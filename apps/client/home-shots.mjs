// The menu's camera work: a run of short shots, each chosen from where the ships are now. Pure maths, no Babylon, no DOM.
// createShotPlanner watches one system's ships. When a shot is needed it extrapolates every ship along its current turn for the length
// of the shot, scores a fixed set of cameras around the ship groups, and keeps the best (chooseShot). The camera then swings slowly
// around the shot's centre (shotPose, home-framing.mjs). One rule for every system; the same ships always give the same shot.
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullExtents} from '../../packages/sim/compound-sweep.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';
import {cameraClear, focusOf, hullSpan, shipDepth, shipPlace, shotPose, viewBasis, MENU_FOV, SHIP_SCREEN, SHIP_WIDTH_FRACTION, SHIP_YAW} from './home-framing.mjs';

/** A ship counts as readable at this width (pixels at 1280x720), and as moving at this on-screen speed. */
export const READABLE_PX = 24, MOVING_PX_PER_S = 8;
/** Shot length, the whole swing of the camera over it (radians), and the notice given before a change so the page can fade. */
export const SHOT_SECONDS = 25, SHOT_SWING = 0.4, FADE_SECONDS = 0.45;
const SAMPLE = 0.5; // seconds between looks at the ships
const THIN_SECONDS = 3, SHORTEST = 12; // a shot that has shown half of its best or less, or no ship in flight, for this long ends early, but not before SHORTEST
const HALF_W = 640, HALF_H = 360, HALF_FOV = Math.tan(MENU_FOV / 2), WIDE = 16 / 9, FOCAL = HALF_H / HALF_FOV;
const SHIP_PIXELS = SHIP_WIDTH_FRACTION * 2 * HALF_W;
const FREE_LEFT = -150, EDGE = 12; // the menu panel ends 160 px left of the screen centre
const RADII = [120, 180, 260, 380, 550, 800, 1200, 1800], AZIMUTHS = 24, ELEVATIONS = [-0.45, -0.2, 0.1, 0.4, 0.75], SHORTLIST = 160, MAX_CENTRES = 30;
const FOLLOW = [0, 0.5, 1]; // how much of a group's own movement the camera may take along
const CLUSTER = 450, JUMP_SPEED = 400; // ships closer than CLUSTER are one group; anything faster is in a gate jump, not flying
const RUNNING_ROOM = 0.6;
const PLANET_SHARE = 1 / 3;
const PORT_BEHIND = 4; // a port right behind the pilot's ship costs about as much as three ships in flight: the ship must stand out

const spans = new Map();
/** Longest side of a hull in metres (side-on width), 20 when unknown. */
export function shipSpan(hullId) {
  if (!spans.has(hullId)) {
    let span = 20;
    try { const ext = hullExtents(shipBoxes({hullId})); span = Math.max(2 * Math.max(ext.x, ext.z), 6); } catch { /* unknown hull */ }
    spans.set(hullId, span);
  }
  return spans.get(hullId);
}

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Room a ship needs from the camera, and from the player's hull. */
const cameraGap = span => Math.max(60, span * 0.9);

/** Where a ship will be in `t` seconds if it keeps its speed and rate of turn. */
export function extrapolate(ship, t) {
  const {x, y, z, vx = 0, vy = 0, vz = 0, turn = 0} = ship;
  if (Math.abs(turn) < 1e-4) return {x: x + vx * t, y: y + vy * t, z: z + vz * t};
  const s = Math.sin(turn * t) / turn, c = (1 - Math.cos(turn * t)) / turn;
  return {x: x + vx * s - vz * c, y: y + vy * t, z: z + vz * s + vx * c};
}

/** A point on the 1280x720 screen, from its centre: {x, y (up), z (distance ahead)}, or null behind the camera. */
function project(camera, basis, p) {
  const dx = p.x - camera.x, dy = p.y - camera.y, dz = p.z - camera.z, {forward: f, right: r, up: u} = basis;
  const z = dx * f[0] + dy * f[1] + dz * f[2];
  if (z <= 5) return null;
  return {z, x: (dx * r[0] + dy * r[1] + dz * r[2]) / z * FOCAL, y: (dx * u[0] + dy * u[1] + dz * u[2]) / z * FOCAL};
}

/** Share of the frame the planets cover, from a 12x7 grid of rays. */
function planetShare(camera, {forward: f, right: r, up: u}, planets) {
  let hit = 0;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) {
    const a = ((i + 0.5) / 6 - 1) * HALF_W / FOCAL, b = ((j + 0.5) / 3.5 - 1) * HALF_H / FOCAL, n = Math.sqrt(1 + a * a + b * b);
    const dx = (f[0] + r[0] * a + u[0] * b) / n, dy = (f[1] + r[1] * a + u[1] * b) / n, dz = (f[2] + r[2] * a + u[2] * b) / n;
    for (const body of planets) {
      const x = body.x - camera.x, y = body.y - camera.y, z = body.z - camera.z, along = x * dx + y * dy + z * dz;
      if (along > 0 && x * x + y * y + z * z - along * along < body.radius * body.radius) { hit++; break; }
    }
  }
  return hit / 84;
}

/** True when a body blocks the line from the camera to a point. */
function behindBody(camera, p, bodies) {
  const dx = p.x - camera.x, dy = p.y - camera.y, dz = p.z - camera.z, n = Math.hypot(dx, dy, dz) || 1;
  return bodies.some(body => {
    const x = body.x - camera.x, y = body.y - camera.y, z = body.z - camera.z, along = (x * dx + y * dy + z * dz) / n;
    return along > 0 && along < n && x * x + y * y + z * z - along * along < body.radius * body.radius;
  });
}

/** Everything about a system and the pilot's hull that does not change during a shot. */
function stage(systemId, sites, hullId) {
  const focus = focusOf(systemId, sites), depth = shipDepth(hullId, HALF_FOV, WIDE), cos = Math.cos(SHIP_YAW), sin = Math.sin(SHIP_YAW);
  const gate = (sites ?? []).find(site => site.kind === 'gate');
  // Port and gate as solid spheres: what a ship can hide behind, smaller than the room the camera keeps.
  const core = focus.port ? [{x: focus.x, y: focus.y, z: focus.z, radius: focus.radius * 0.4}] : [];
  return {
    systemId, sites, focus, gate, depth, bound: hullSpan(hullId) / 2,
    // The hull's boxes as the camera sees them, in pixels from the hull's centre (z: away from the camera).
    hull: shipBoxes({hullId}).map(box => ({
      x: (box.x * cos + box.z * sin) * FOCAL / depth, y: box.y * FOCAL / depth, z: (box.z * cos - box.x * sin) * FOCAL / depth,
      hx: (box.hx * Math.abs(cos) + box.hz * Math.abs(sin)) * FOCAL / depth, hy: box.hy * FOCAL / depth, hz: (box.hz * Math.abs(cos) + box.hx * Math.abs(sin)) * FOCAL / depth,
    })),
    planets: systemBodies(systemId), bodies: [...systemBodies(systemId), ...core],
  };
}
/** True when the player's hull covers a screen point. The camera's dip tilts the hull's outline. */
function behindPlayer(p, set, basis) {
  if (p.z <= set.depth) return false;
  const x = p.x - SHIP_SCREEN.x * HALF_W, y = p.y - SHIP_SCREEN.y * HALF_H, dip = -basis.forward[1], level = Math.sqrt(1 - dip * dip);
  if (Math.abs(x) > 260 || Math.abs(y) > 260) return false;
  return set.hull.some(box => Math.abs(x - box.x) < box.hx && Math.abs(y - box.y * level - box.z * dip) < box.hy * level + box.hz * Math.abs(dip));
}
/** How fast a ship on screen crosses it, in pixels a second: `pose` and `next` are the camera and the ship one second later. */
function screenSpeed(pose, seen, next) {
  const p = project(pose.camera, pose.basis, next);
  return p ? Math.hypot(p.x - seen.x, p.y - seen.y) : 0;
}
/** What a readable ship adds to a view: a little when it is parked, most when it flies across the screen. */
const shipValue = speed => 0.2 + 1.2 * Math.min(1, speed / (1.5 * MOVING_PX_PER_S));
const inFrame = p => p && p.x > FREE_LEFT && p.x < HALF_W - EDGE && Math.abs(p.y) < HALF_H - EDGE;

/** The ships a viewer can read right now: [{id, x, y, px}] on screen, for ship positions {id, x, y, z, span}. */
export function readableShips(pose, ships, set) {
  const seen = [];
  for (const ship of ships) {
    const p = project(pose.camera, pose.basis, ship);
    if (!inFrame(p)) continue;
    const px = ship.span / p.z * FOCAL;
    if (px < READABLE_PX || behindPlayer(p, set, pose.basis) || behindBody(pose.camera, ship, set.bodies)) continue;
    seen.push({id: ship.id, x: p.x, y: p.y, px, z: p.z});
  }
  return seen;
}

const hullPlace = (pose, set) => shipPlace(pose.camera, pose.basis, set.depth, HALF_FOV, WIDE);
/** True when a ship is in the lens or in the player's hull. A running shot allows less room (`share`) than a new one has to plan for. */
function crowded(pose, ships, set, share = 1) {
  const hull = hullPlace(pose, set);
  return ships.some(ship => gap(ship, pose.camera) < share * cameraGap(ship.span) || gap(ship, hull) < share * (set.bound + ship.span / 2 + 15));
}
/** What stops a new shot: scenery around the camera or the player's hull, or a ship too near either. */
function blocked(pose, ships, set) {
  return !cameraClear(pose.camera, set.systemId, set.sites) || !cameraClear(hullPlace(pose, set), set.systemId, set.sites, set.bound) || crowded(pose, ships, set);
}

/** How well the view shows the port or the gate: up to 1 when it is in the free part of the frame and big enough to make out, below 0
 * when the port crowds the player's hull. */
function landmark(pose, set) {
  const hull = SHIP_PIXELS * 0.5;
  const value = (site, radius) => {
    const p = project(pose.camera, pose.basis, site);
    if (!p) return 0;
    const size = radius / p.z * FOCAL, away = Math.hypot(p.x - SHIP_SCREEN.x * HALF_W, p.y - SHIP_SCREEN.y * HALF_H);
    const overlap = Math.max(0, Math.min(1, (hull + size - away) / (2 * Math.min(hull, size))));
    return (inFrame(p) && !behindBody(pose.camera, site, set.planets) ? Math.min(1, size / 35) * (1 - overlap) : 0) - PORT_BEHIND * overlap * Math.min(1, size / 70);
  };
  const port = set.focus.port ? value(set.focus, set.focus.radius) : 0;
  return port < 0 ? port : Math.max(port, set.gate ? 0.8 * value(set.gate, 110) : 0);
}

/** Score a shot at several moments of its life: `track[i]` holds the ships at `times[i]` and a second later. */
function score(shot, times, track, set) {
  let total = 0, worst = Infinity, marks = 0;
  for (let i = 0; i < times.length; i++) {
    const pose = shotPose(shot, times[i], HALF_FOV, WIDE), later = shotPose(shot, times[i] + 1, HALF_FOV, WIDE);
    let value = 0;
    for (const seen of readableShips(pose, track[i].now, set)) {
      value += shipValue(screenSpeed(later, seen, track[i].next.get(seen.id))) + 0.3 * Math.min(1, seen.px / 90);
    }
    marks += landmark(pose, set);
    if (planetShare(pose.camera, pose.basis, set.planets) > PLANET_SHARE) value -= 3;
    total += value; worst = Math.min(worst, value);
  }
  return 0.7 * total / times.length + 0.3 * worst + marks / times.length;
}

/** The worth of a camera standing still at one moment. */
const glance = (pose, {now, next}, set) => readableShips(pose, now, set).reduce((sum, seen) => sum + shipValue(screenSpeed(pose, seen, next.get(seen.id))), 0);

/** True when nothing gets in the way of the camera or the pilot's hull at any second of the shot. */
function clearThroughout(shot, ships, set) {
  for (let t = 0; t <= shot.seconds; t++) {
    const pose = shotPose(shot, t, HALF_FOV, WIDE);
    if (blocked(pose, ships.map(ship => ({...extrapolate(ship, t), span: ship.span})), set)) return false;
  }
  return true;
}

/** Points worth looking at: the groups of ships and the middle of each pair at mid-shot, best attended first, then the port and the lane to the gate. */
function centresOf(ships, set) {
  const middles = [];
  for (let i = 0; i < ships.length; i++) for (let j = i + 1; j < ships.length; j++) {
    const a = ships[i], b = ships[j];
    if (gap(a, b) < 2 * RADII.at(-1)) middles.push(Object.fromEntries(['x', 'y', 'z', 'tx', 'ty', 'tz'].map(key => [key, (a[key] + b[key]) / 2])));
  }
  const groups = [...ships, ...middles].map(ship => {
    const near = ships.filter(other => gap(other, ship) < CLUSTER), mean = key => near.reduce((sum, s) => sum + s[key], 0) / near.length;
    return {x: mean('x'), y: mean('y'), z: mean('z'), n: near.length, travel: {x: mean('tx'), y: mean('ty'), z: mean('tz')}};
  }).sort((a, b) => b.n - a.n);
  const {focus, gate} = set, still = {x: 0, y: 0, z: 0}, centres = [{x: focus.x, y: focus.y, z: focus.z, travel: still}];
  if (gate) for (const t of [0.5, 1]) centres.push({x: focus.x + (gate.x - focus.x) * t, y: focus.y + (gate.y - focus.y) * t, z: focus.z + (gate.z - focus.z) * t, travel: still});
  for (const group of groups) if (centres.length < MAX_CENTRES && centres.every(c => gap(c, group) > 120)) centres.push(group);
  return centres;
}

/**
 * The best shot for ships {id, x, y, z, vx, vy, vz, turn, span}: {centre, radius, azimuth, elevation, swing, seconds}, or null when every
 * camera is blocked. `last` is the shot before it: the new one must look clearly different.
 */
export function chooseShot({ships, set, seconds = SHOT_SECONDS, swing = SHOT_SWING, last}) {
  const times = [0, 1, 2, 3, 4].map(i => i / 4 * seconds);
  const track = times.map(t => ({now: ships.map(s => ({...extrapolate(s, t), id: s.id, span: s.span})), next: new Map(ships.map(s => [s.id, extrapolate(s, t + 1)]))}));
  const first = track[0].now, final = track.at(-1).now;
  const drift = track[2].now.map((s, i) => ({...s, tx: (final[i].x - first[i].x) / seconds, ty: (final[i].y - first[i].y) / seconds, tz: (final[i].z - first[i].z) / seconds}));
  // First pass: every camera, standing still, by the ships it shows a quarter and three quarters of the way through.
  const quick = [];
  for (const centre of centresOf(drift, set)) for (const radius of RADII) for (let a = 0; a < AZIMUTHS; a++) for (const elevation of ELEVATIONS) {
    const azimuth = a / AZIMUTHS * 2 * Math.PI;
    if (last && gap(centre, last.centre) < CLUSTER && Math.cos(azimuth - last.azimuth) > 0.7) continue;
    const shot = {centre, radius, azimuth, elevation, swing: 0, seconds, travel: centre.travel}, pose = shotPose(shot, times[1], HALF_FOV, WIDE), then = shotPose(shot, times[3], HALF_FOV, WIDE);
    const a1 = glance(pose, track[1], set), a2 = glance(then, track[3], set);
    quick.push({shot, value: a1 + a2 + Math.min(a1, a2) + landmark(pose, set)});
  }
  quick.sort((a, b) => b.value - a.value);
  const shortlist = [];
  for (const {shot} of quick) {
    if (shortlist.length >= SHORTLIST) break;
    if (!blocked(shotPose(shot, seconds / 2, HALF_FOV, WIDE), track[2].now, set)) shortlist.push(shot);
  }
  // Second pass: the best of them with the camera in motion, then the first that stays clear from start to end.
  const full = [];
  for (const shot of shortlist) for (const way of swing ? [swing, -swing] : [0]) for (const f of swing && Math.hypot(shot.travel.x, shot.travel.z) > 5 ? FOLLOW : [0]) {
    const moving = {...shot, swing: way, travel: {x: shot.travel.x * f, y: shot.travel.y * f, z: shot.travel.z * f}};
    full.push({shot: moving, value: score(moving, times, track, set)});
  }
  full.sort((a, b) => b.value - a.value);
  return full.find(({shot}) => clearThroughout(shot, ships, set))?.shot ?? null;
}

/**
 * Runs the shots of one system. Call observe(time, ships) when due(time) says so; view() gives {shot, age, ending} for the page, where
 * `shot.id` changes with every new shot and `ending` announces the change FADE_SECONDS ahead. view(time) is null until a shot exists,
 * which takes three looks at the ships (one second).
 */
export function createShotPlanner({systemId, sites, hullId = 'meridian', reduced = false}) {
  const set = stage(systemId, sites, hullId);
  let shot = null, began = 0, time = 0, ids = 0, endAt = Infinity, thinSince = null, most = 0, looks = 0, previous = null, before = null, showing = [];
  /** Ships with speed and rate of turn, from the last three looks. */
  function moving() {
    const out = [];
    for (const [id, ship] of previous?.ships ?? []) {
      const a = before?.ships.get(id), dt = a ? previous.time - before.time : 0;
      let motion = {vx: 0, vy: 0, vz: 0, turn: 0};
      if (dt > 0) {
        const vx = (ship.x - a.x) / dt, vy = (ship.y - a.y) / dt, vz = (ship.z - a.z) / dt;
        if (Math.hypot(vx, vy, vz) > JUMP_SPEED) continue;
        const w = Math.hypot(vx, vz) > 2 && a.vx !== undefined && Math.hypot(a.vx, a.vz) > 2 ? Math.atan2(a.vx * vz - a.vz * vx, a.vx * vx + a.vz * vz) / dt : 0;
        motion = {vx, vy, vz, turn: Math.max(-0.3, Math.min(0.3, w))};
      }
      out.push({...ship, ...motion, id});
    }
    return out;
  }
  function cut() {
    const seconds = SHOT_SECONDS, ships = moving(), swing = reduced ? 0 : SHOT_SWING;
    const next = chooseShot({ships, set, seconds, swing, last: shot}) ?? chooseShot({ships: [], set, seconds, swing, last: shot});
    began = time; thinSince = null; most = 0; endAt = time + seconds;
    if (next ?? shot) shot = {...(next ?? shot), id: ++ids}; // nowhere clear: run the same shot again
  }
  return {
    set,
    due: now => !previous || now - previous.time >= SAMPLE - 1e-6 || (!!shot && now >= endAt),
    observe(now, rows) {
      time = now;
      if (previous && now - previous.time < SAMPLE - 1e-6) { cut(); return; }
      const ships = new Map(), dt = previous ? now - previous.time : 0;
      for (const {id, hullId: hull, x, y, z} of rows) {
        const was = previous?.ships.get(id);
        ships.set(id, {x, y, z, span: shipSpan(hull), ...(was && dt > 0 && {vx: (x - was.x) / dt, vy: (y - was.y) / dt, vz: (z - was.z) / dt})});
      }
      before = previous; previous = {time: now, ships};
      if (!shot || time >= endAt) { if (++looks >= 3) cut(); return; }
      const pose = shotPose(shot, time - began, HALF_FOV, WIDE), list = [...ships].map(([id, ship]) => ({...ship, id}));
      showing = readableShips(pose, list, set);
      most = Math.max(most, showing.length);
      const inFlight = showing.some(seen => screenSpeed(pose, seen, extrapolate(ships.get(seen.id), 1)) >= MOVING_PX_PER_S);
      thinSince = showing.length > most / 2 && inFlight ? null : thinSince ?? time;
      const thin = thinSince !== null && time - began >= SHORTEST && time - thinSince >= THIN_SECONDS;
      if (thin || crowded(pose, list, set, RUNNING_ROOM)) endAt = Math.min(endAt, time + FADE_SECONDS);
    },
    view: (now = time) => shot && {shot, age: now - began, ending: now >= endAt - FADE_SECONDS},
    showing: () => showing,
  };
}
