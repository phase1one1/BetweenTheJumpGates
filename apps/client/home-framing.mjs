// Camera and ship placement for the pilot-menu view (scene.js, the `preview` branch). Pure maths, no Babylon.
// The chosen hull sits in the lower right, clear of the menu panel, spanning about a quarter to a third of the screen width; the
// system's port sits behind it, up and to the right, with the lane traffic around both. Everything is in the system's own frame.
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullBound, hullExtents} from '../../packages/sim/compound-sweep.mjs';
import {babylonScale, orbitalPortScale, stationOrigin} from '../../packages/sim/station-bodies.mjs';
import {ENVELOPE_EXTENTS} from '../../packages/sim/station-envelopes.mjs';
import {LEGACY_PLANET, systemBodies} from '../../packages/sim/system-bodies.mjs';

/** Share of the screen width the hull's longest side takes. */
export const SHIP_WIDTH_FRACTION = 0.31;
/** Where the hull's centre sits on screen, as a share of the half width (right) and half height (up). */
export const SHIP_SCREEN = Object.freeze({x: 0.36, y: -0.16});
/** Where the port's centre sits on screen, same units: behind and above-right of the ship. */
export const PORT_SCREEN = Object.freeze({x: 0.46, y: 0.16});
/** The port fills this share of the half width: wide enough that the traffic around the port is in frame. */
const PORT_HALF_WIDTH_FRACTION = 0.11;
/** Where a shot's centre sits on screen, as a share of the half width. */
const CENTRE_SCREEN_X = 0.25;
/** Margin kept between the camera and any station, gate or planet. */
export const CAMERA_CLEARANCE = 150;
const BABYLON_RADIUS = 720; // metres, end to centre

/** The longest side of the hull's collision boxes, in metres (the side-on width); never less than 1.6 bounding radii, so a tall narrow hull still fits. */
export function hullSpan(hullId) {
  const boxes = shipBoxes({hullId}), ext = hullExtents(boxes);
  return Math.max(2 * Math.max(ext.x, ext.z), 1.6 * hullBound(boxes), 8);
}

/** The port the menu composes around: epsilon's station, else the system's first modelled port, else a gate, else the origin. */
export function focusOf(systemId, sites) {
  const list = Array.isArray(sites) ? sites : [];
  if ((systemId || 'epsilon') === 'epsilon') {
    const station = list.find(site => site.id === 'station');
    return {...(station ? stationOrigin(station, true) : {x: 0, y: 0, z: -110}), radius: BABYLON_RADIUS, babylon: true, port: !!station};
  }
  const port = list.find(site => site.kind === 'port' && !site.surface);
  if (port) {
    const extent = ENVELOPE_EXTENTS[port.id];
    return {...stationOrigin(port, false), radius: extent ? Math.max(...extent.map(Math.abs)) : 150 * orbitalPortScale / 2.6, babylon: false, port: true};
  }
  const gate = list.find(site => site.kind === 'gate');
  return {x: gate?.x ?? 0, y: gate?.y ?? 0, z: gate?.z ?? 0, radius: 300, babylon: false, port: false};
}

/**
 * The framing for one hull in one system. halfFov = tan(fov/2); aspect = width/height.
 * Returns {target, distance, depth}: the camera looks at `target` (before the screen shift) from `distance` metres back along the view
 * direction, and the hull stands `depth` metres in front of the camera.
 */
export function previewFraming({hullId, systemId, sites, aspect, halfFov}) {
  const wide = Math.max(1, aspect);
  const depth = hullSpan(hullId) / (2 * SHIP_WIDTH_FRACTION * halfFov * wide);
  const focus = focusOf(systemId, sites);
  const portDistance = focus.babylon ? Math.max(170, 225 / aspect) * babylonScale / halfFov : focus.radius / (PORT_HALF_WIDTH_FRACTION * halfFov * wide);
  const distance = Math.max(portDistance, depth * 1.8);
  return {focus, distance, depth};
}

const unit = v => { const n = Math.hypot(...v); return v.map(c => c / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The fixed view direction of the menu camera and its right and up axes (Babylon's handedness). */
export const ENTRY_FORWARD = unit([-0.89, -0.23, -0.39]);
export const ENTRY_RIGHT = unit(cross([0, 1, 0], ENTRY_FORWARD));
export const ENTRY_UP = unit(cross(ENTRY_FORWARD, ENTRY_RIGHT));
const along = (p, axis, amount) => ({x: p.x + axis[0] * amount, y: p.y + axis[1] * amount, z: p.z + axis[2] * amount});

/** Right and up axes for a view direction (Babylon's handedness, world up). */
export function viewBasis(forward) {
  const right = unit(cross([0, 1, 0], forward));
  return {forward, right, up: unit(cross(forward, right))};
}
/** Where the player's hull stands for a camera: `depth` ahead, in the lower right of the frame. */
export function shipPlace(camera, basis, depth, halfFov, aspect) {
  const wide = Math.max(1, aspect);
  return along(along(along(camera, basis.forward, depth), basis.right, SHIP_SCREEN.x * depth * halfFov * wide), basis.up, SHIP_SCREEN.y * depth * halfFov);
}
/** The distance from the camera at which a hull of this size spans SHIP_WIDTH_FRACTION of the screen width. */
export function shipDepth(hullId, halfFov, aspect) {
  return hullSpan(hullId) / (2 * SHIP_WIDTH_FRACTION * halfFov * Math.max(1, aspect));
}

/**
 * Camera, aim point and view axes of a shot (home-shots.mjs) `age` seconds in. The camera swings around the shot's centre, which stays at
 * one place on screen, right of the menu panel, while everything nearer or further shifts against it. `centre` is the middle of the shot;
 * `travel` (metres a second) carries it along with a group of ships, all zero when it stands still.
 */
export function shotPose(shot, age, halfFov, aspect) {
  const {radius, azimuth, elevation, swing, seconds, travel} = shot, off = age - seconds / 2;
  const centre = {x: shot.centre.x + travel.x * off, y: shot.centre.y + travel.y * off, z: shot.centre.z + travel.z * off};
  const angle = azimuth + swing * (age / seconds - 0.5), flat = radius * Math.cos(elevation);
  const camera = {x: centre.x + flat * Math.cos(angle), y: centre.y + radius * Math.sin(elevation), z: centre.z + flat * Math.sin(angle)};
  const side = viewBasis(unit([centre.x - camera.x, centre.y - camera.y, centre.z - camera.z])).right;
  const target = along(centre, side, -CENTRE_SCREEN_X * radius * halfFov * Math.max(1, aspect));
  return {camera, target, basis: viewBasis(unit([target.x - camera.x, target.y - camera.y, target.z - camera.z]))};
}

const heading = forward => Math.atan2(forward[0], forward[2]);
/** The hull's heading against the camera's: three-quarter view, broad side on. */
export const SHIP_YAW = 1.75 - heading(ENTRY_FORWARD);

/**
 * Where the camera, its aim point and the hull go this frame, as plain {x,y,z}, and the hull's heading. `view` ({shot, age}) is the running
 * shot; without it the fixed still view is used, with `drift`, a slow sideways sway in [-1, 1] (0 with reduced motion).
 */
export function previewPose({hullId, systemId, sites, aspect, halfFov, drift = 0, view}) {
  const wide = Math.max(1, aspect);
  if (view?.shot) {
    const {camera, target, basis} = shotPose(view.shot, view.age, halfFov, aspect), depth = shipDepth(hullId, halfFov, aspect);
    // The heading is fixed for the shot, so the hull turns a little against the camera as it swings.
    const yaw = heading(shotPose(view.shot, view.shot.seconds / 2, halfFov, aspect).basis.forward) + SHIP_YAW;
    return {camera, target, ship: shipPlace(camera, basis, depth, halfFov, aspect), depth, distance: view.shot.radius, yaw};
  }
  const {focus, distance, depth} = previewFraming({hullId, systemId, sites, aspect, halfFov});
  const halfWidth = distance * halfFov * wide, halfHeight = distance * halfFov;
  let target = along(focus, ENTRY_RIGHT, -PORT_SCREEN.x * halfWidth);
  target = along(along(target, ENTRY_UP, -PORT_SCREEN.y * halfHeight), ENTRY_RIGHT, drift * 0.03 * halfWidth);
  const camera = along(target, ENTRY_FORWARD, -distance);
  return {camera, target, ship: shipPlace(camera, {forward: ENTRY_FORWARD, right: ENTRY_RIGHT, up: ENTRY_UP}, depth, halfFov, aspect), depth, distance, yaw: 1.75};
}

/** True when a sphere of `radius` at `point` is outside every station, gate and planet of the system by CAMERA_CLEARANCE. */
export function cameraClear(point, systemId, sites, radius = 0) {
  const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - radius;
  for (const body of [LEGACY_PLANET, ...systemBodies(systemId)]) if (gap(point, body) < body.radius + CAMERA_CLEARANCE) return false;
  for (const site of sites ?? []) {
    if (site.kind === 'gate' && gap(point, site) < 400) return false;
    if (site.kind === 'port' && !site.surface) {
      const origin = stationOrigin(site, site.id === 'station');
      const extent = ENVELOPE_EXTENTS[site.id];
      const size = site.id === 'station' ? BABYLON_RADIUS : extent ? Math.max(...extent.map(Math.abs)) : 150;
      if (gap(point, origin) < size + CAMERA_CLEARANCE) return false;
    }
  }
  return true;
}

export const MENU_FOV = 0.88; // the flight camera's vertical field of view (scene.js)
