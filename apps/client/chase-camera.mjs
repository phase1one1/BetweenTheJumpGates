// Third-person chase camera framing per hull (owner decision 2026-11-27). The old fixed offset (70 m behind, 11 m up) was tuned on
// the Meridian and sat too close to the White Star, whose hull is about twice as long and wide, so the camera clipped into it.
// The distance now follows the hull's bounding radius from the flight collision boxes, never below the old value, so small hulls
// keep the established view and large or wide hulls get a camera that always stays well outside the hull, also while the camera
// lags behind a turning ship. Height and look-ahead scale with the distance so the framing stays the same.
import {hullBound, hullDistance, hullExtents} from '../../packages/sim/compound-sweep.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';

export const chaseBaseDistance = 70;
export const chaseClearance = 2.8; // camera distance as a multiple of the hull bounding radius
const cache = new Map();
// Per-hull framing tweaks on top of the bound-based distance (owner 2026-11-28: the Sun-Hawk's wide stern filled the view).
// back scales the distance; up and aimUp scale the height, so a bulky stern sits lower in the frame and the view ahead stays open.
// sightMargin replaces sightMarginPx for a hull (owner 2026-12-19: the Vorchan sits a little higher in the view, its fin still clear of the reticle).
export const hullFraming = Object.freeze({'sun-hawk': Object.freeze({back: 1.15, up: 2.2, aimUp: 1.8}), vorchan: Object.freeze({sightMargin: 5})});

export function chaseDistance(boxes) {
  return Math.max(chaseBaseDistance, chaseClearance * hullBound(boxes));
}

// Line of sight (owner 2026-12-18): the reticle sits at the boresight, a point R ahead of the ship centre, so the sight line runs from
// the camera to (0, 0, R) in ship space. On a tall hull (the Vorchan's dorsal fin) the hull itself crosses that line and hides the
// target. The camera is raised, per hull, to the smallest height at which the line clears every collision box by a margin, over the
// sight depths a pilot aims at. Height is capped: a hull still blocked at the cap keeps the capped height (sightClearance reports it).
export const sightMarginPx = 30; // clearance wanted between the sight line and the hull, in pixels at sightScreenHeight
export const sightScreenHeight = 720;
export const sightFov = 0.88; // vertical camera field of view (scene.js)
export const sightDepths = Object.freeze([400, 700, 1000, 2000, 4000]); // metres from the ship centre to the aim point
// The camera never rises above this multiple of its base height. Every hull but the Sharlin clears the line within it (the Nova
// needs about 3.2); beyond it the camera would look down on the ship at over 30 degrees and the horizon would leave the view.
export const sightMaxRaise = 3.5;
const sightStep = 0.1;
const sightFocal = sightScreenHeight / 2 / Math.tan(sightFov / 2);
const sightOrigin = Object.freeze({x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0});

/** Smallest clearance in pixels between the sight line (camera at height `up`, `back` behind, aim point `depth` ahead) and the boxes. */
export function sightClearancePx(boxes, back, up, depth) {
  const zMax = hullExtents(boxes).z + 5;
  let best = Infinity;
  for (let i = 0; i <= 400; i++) {
    const z = -back + (back + zMax) * i / 400, along = z + back;
    if (along <= 2) continue;
    const y = up * (1 - along / (depth + back));
    best = Math.min(best, hullDistance(sightOrigin, {x: 0, y, z}, boxes) / along * sightFocal);
  }
  return best;
}

export function sightClearance(boxes, back, up) {
  return Math.min(...sightDepths.map(depth => sightClearancePx(boxes, back, up, depth)));
}

// Height multiplier (1 = today's framing) that clears the line, or sightMaxRaise when no height does.
function sightRaise(boxes, back, up, margin = sightMarginPx) {
  let scale = 1;
  while (scale < sightMaxRaise - 1e-9 && sightClearance(boxes, back, up * scale) < margin) scale = Math.min(sightMaxRaise, scale + sightStep);
  return Math.round(scale * 1e6) / 1e6;
}

/** {back, up, aimForward, aimUp} in metres for a pilot or hull record ({hullId}). */
export function chaseOffsets(ship) {
  const key = ship?.hullId ?? '';
  let offsets = cache.get(key);
  if (!offsets) {
    const boxes = shipBoxes({hullId: ship?.hullId}), base = chaseDistance(boxes), k = base / chaseBaseDistance, f = hullFraming[key] ?? {};
    const back = base * (f.back ?? 1), up = 11 * k * (f.up ?? 1), raise = sightRaise(boxes, back, up, f.sightMargin);
    // The aim point stays where it was: a higher camera then looks further down, so the ship stays in the lower part of the view
    // (it keeps its place better than if the aim point rose with the camera) and the reticle rises clear of the hull.
    offsets = Object.freeze({back, up: up * raise, aimForward: 15 * k, aimUp: 6.5 * k * (f.aimUp ?? 1)});
    cache.set(key, offsets);
  }
  return offsets;
}
