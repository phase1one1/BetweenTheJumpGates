import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {snapshot} from '../../packages/sim/flight.mjs';
import {flightLoadouts, describeLoadout} from '../../packages/sim/flight-content.mjs';
import {shipBoxes} from '../../packages/sim/ship-boxes.mjs';
import {hullBound} from '../../packages/sim/compound-sweep.mjs';
import {previewPose, shotPose, hullSpan, cameraClear, SHIP_SCREEN} from './home-framing.mjs';

const region = createRegion();
const sitesOf = new Map([...region].map(([id, world]) => [id, snapshot(world).sites]));
const hulls = [...new Set(flightLoadouts.map(fit => (describeLoadout(fit.id) ?? describeLoadout(fit.id, {'mass-1': 5}))?.hullId).filter(Boolean))];
const halfFov = Math.tan(0.88 / 2);
const aspects = [16 / 9, 1.6];

test('every flyable hull is fully visible in the lower right, clear of the menu panel, whatever its size', () => {
  assert.ok(hulls.length > 20);
  for (const hullId of hulls) for (const aspect of aspects) {
    const pose = previewPose({hullId, systemId: 'epsilon', sites: sitesOf.get('epsilon'), aspect, halfFov});
    const bound = hullBound(shipBoxes({hullId}));
    const depth = pose.depth;
    // Screen half width the hull's bounding sphere covers, as a share of the half width / half height.
    const halfW = bound / (depth * halfFov * aspect), halfH = bound / (depth * halfFov);
    const x = SHIP_SCREEN.x, y = SHIP_SCREEN.y;
    // The menu panel ends at 5vw + 26rem, 480 px of 1280: a screen x of -0.25 of the half width. Keep the sphere right of -0.2.
    assert.ok(x - halfW > -0.2, `${hullId} reaches into the menu panel (${(x - halfW).toFixed(2)})`);
    assert.ok(x + halfW < 0.96, `${hullId} leaves the right edge`);
    assert.ok(y - halfH > -0.96 && y + halfH < 0.96, `${hullId} leaves the top or bottom`);
    assert.ok(hullSpan(hullId) / (2 * depth * halfFov * aspect) >= 0.1, hullId + ' is too small');
  }
});

test('a bigger hull stands further back, in proportion to its size', () => {
  const depth = hullId => previewPose({hullId, systemId: 'epsilon', sites: sitesOf.get('epsilon'), aspect: 16 / 9, halfFov}).depth;
  assert.ok(depth('vorchan') > depth('meridian') && depth('sharlin') > depth('vorchan') && depth('meridian') > depth('swift'));
});

test('the camera is never inside a station, planet or gate, in any system, for every hull', () => {
  for (const [systemId, sites] of sitesOf) for (const hullId of hulls) {
    const pose = previewPose({hullId, systemId, sites, aspect: 16 / 9, halfFov});
    assert.ok(cameraClear(pose.camera, systemId, sites), `${systemId} with ${hullId}: camera inside scenery`);
  }
});

test('the drift is small and moves the whole view sideways, never the ship against the camera', () => {
  const base = {hullId: 'meridian', systemId: 'epsilon', sites: sitesOf.get('epsilon'), aspect: 16 / 9, halfFov};
  const a = previewPose({...base, drift: 0}), b = previewPose({...base, drift: 1});
  assert.ok(Math.hypot(b.camera.x - a.camera.x, b.camera.y - a.camera.y, b.camera.z - a.camera.z) < 0.05 * a.distance);
  assert.ok(Math.abs((b.ship.x - b.camera.x) - (a.ship.x - a.camera.x)) < 1e-6);
});

test('in a moving shot the hull keeps its place and size on screen and nearly the same side to the camera', () => {
  const shot = {id: 1, centre: {x: 500, y: 200, z: 900}, radius: 400, azimuth: 1, elevation: 0.4, swing: 0.5, seconds: 25, travel: {x: 20, y: 0, z: -30}};
  for (const hullId of ['meridian', 'vorchan', 'sharlin']) {
    const at = age => {
      const pose = previewPose({hullId, aspect: 16 / 9, halfFov, view: {shot, age}}), {basis} = shotPose(shot, age, halfFov, 16 / 9);
      const d = [pose.ship.x - pose.camera.x, pose.ship.y - pose.camera.y, pose.ship.z - pose.camera.z], on = axis => d.reduce((sum, c, i) => sum + c * axis[i], 0);
      return {x: on(basis.right) / on(basis.forward), y: on(basis.up) / on(basis.forward), depth: on(basis.forward), yaw: pose.yaw};
    };
    const a = at(0), b = at(25);
    for (const key of ['x', 'y', 'depth', 'yaw']) assert.ok(Math.abs(a[key] - b[key]) < 1e-6 * Math.max(1, Math.abs(a[key])), hullId + ' ' + key);
  }
});
