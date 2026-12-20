import test from 'node:test';
import assert from 'node:assert/strict';
import {createShotPlanner, extrapolate, readableShips, shipSpan, READABLE_PX, SHOT_SECONDS} from './home-shots.mjs';
import {cameraClear, focusOf, shotPose, MENU_FOV, SHIP_SCREEN} from './home-framing.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';

const halfFov = Math.tan(MENU_FOV / 2), wide = 16 / 9;
const sites = createRegion().get('epsilon').sites;
/** A convoy on a straight run with two escorts, past the station. */
const convoy = t => [['a', 'cargo', 0], ['b', 'starfury', 60], ['c', 'starfury', -60], ['d', 'bulk-freighter', 250]].map(([id, hullId, off]) => ({id, hullId, x: 900 + off, y: 300 + off / 4, z: -1500 + 45 * t}));
function run({seconds = 70, ships = convoy, step = 0.1, ...options} = {}) {
  const planner = createShotPlanner({systemId: 'epsilon', sites, hullId: 'vorchan', ...options}), views = [];
  for (let i = 0; i * step <= seconds; i++) {
    const t = i * step;
    if (planner.due(t)) planner.observe(t, ships(t));
    const view = planner.view(t);
    if (view) views.push({...view, t});
  }
  return {planner, views, shots: [...new Map(views.map(view => [view.shot.id, view.shot])).values()]};
}

test('the first shot comes within a second and shows readable ships', () => {
  const {planner, views, shots} = run({seconds: 5});
  assert.ok(views[0].t <= 1.1, 'first shot at ' + views[0].t);
  const seen = readableShips(shotPose(shots[0], 2.5, halfFov, wide), convoy(3.5).map(ship => ({...ship, span: shipSpan(ship.hullId)})), planner.set);
  assert.ok(seen.length >= 2, 'readable: ' + seen.length);
  assert.ok(seen.every(ship => ship.px >= READABLE_PX && ship.x > -160), 'big enough and clear of the menu panel');
});

test('the same ships give the same shots', () => assert.deepEqual(run().shots, run().shots));

test('a change of shot is announced, gets a new id and a clearly different view', () => {
  const {views, shots} = run();
  assert.ok(shots.length >= 2);
  const change = views.findIndex((view, i) => i && view.shot.id !== views[i - 1].shot.id);
  assert.equal(views[change - 1].ending, true);
  assert.equal(views[change].ending, false);
  const eye = shot => { const {camera, target} = shotPose(shot, 0, halfFov, wide), d = ['x', 'y', 'z'].map(k => target[k] - camera[k]), n = Math.hypot(...d); return {camera, dir: d.map(c => c / n)}; };
  const a = eye(shots[0]), b = eye(shots[1]);
  assert.ok(Math.hypot(a.camera.x - b.camera.x, a.camera.z - b.camera.z) > 100 || a.dir.reduce((sum, c, i) => sum + c * b.dir[i], 0) < 0.9);
});

test('during a shot the camera swings; with reduced motion it stands still', () => {
  const moved = shot => { const a = shotPose(shot, 0, halfFov, wide).camera, b = shotPose(shot, shot.seconds, halfFov, wide).camera; return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); };
  for (const shot of run().shots) assert.ok(moved(shot) > 10);
  const calm = run({reduced: true});
  for (const shot of calm.shots) assert.equal(moved(shot), 0);
});

test('the camera is clear of scenery for the whole of every shot, for a small and a large hull', () => {
  for (const hullId of ['meridian', 'sharlin']) for (const shot of run({hullId}).shots) for (let t = 0; t <= shot.seconds; t += 0.5) {
    assert.ok(cameraClear(shotPose(shot, t, halfFov, wide).camera, 'epsilon', sites), `${hullId} shot ${shot.id} at ${t} s`);
  }
});

test('a ship that turns into the lens, or ships that all leave, end the shot early', () => {
  const {shots: [shot]} = run({seconds: 5});
  const cut = change => run({seconds: 25, ships: t => (t < 6 ? convoy(t) : change(t))}).views.find(view => view.ending && view.t > 6)?.t;
  const lens = cut(t => [...convoy(t).slice(1), {...convoy(t)[0], ...shotPose(shot, t - 1, halfFov, wide).camera}]);
  assert.ok(lens < 8, 'lens: ' + lens);
  const gone = cut(() => []);
  assert.ok(gone < SHOT_SECONDS - 2, 'gone: ' + gone);
});

test('a still camera picks ships in flight over a larger group that is parked', () => {
  const parked = [0, 1, 2, 3, 4].map(i => ({id: 'parked' + i, hullId: 'cargo', x: -2600 + 70 * i, y: 900, z: 2600}));
  const {planner, shots: [shot]} = run({seconds: 5, reduced: true, ships: t => [...convoy(t), ...parked]});
  const seen = readableShips(shotPose(shot, 5, halfFov, wide), convoy(6).map(ship => ({...ship, span: shipSpan(ship.hullId)})), planner.set);
  assert.ok(seen.length >= 2, 'ships in flight on screen: ' + seen.length);
});

test('the port never stands right behind the pilot\'s ship when there is another good view', () => {
  for (const reduced of [false, true]) for (const shot of run({seconds: 120, reduced}).shots) {
    const {camera, basis} = shotPose(shot, shot.seconds / 2, halfFov, wide), port = focusOf('epsilon', sites);
    const d = ['x', 'y', 'z'].map(k => port[k] - camera[k]), dot = axis => d.reduce((sum, c, i) => sum + c * axis[i], 0), z = dot(basis.forward), focal = 360 / halfFov;
    if (z <= 5) continue;
    const away = Math.hypot(dot(basis.right) / z * focal - SHIP_SCREEN.x * 640, dot(basis.up) / z * focal - SHIP_SCREEN.y * 360);
    assert.ok(away > 0.5 * Math.min(port.radius / z * focal, 200), `shot ${shot.id}: port ${away.toFixed(0)} px from the ship`);
  }
});

test('a still camera moves on once every ship in view has parked', () => {
  const stopped = run({seconds: 25, reduced: true, ships: t => convoy(Math.min(t, 6))}).views.find(view => view.ending)?.t;
  assert.ok(stopped < SHOT_SECONDS - 2, 'ended at ' + stopped);
});

test('an empty system still gets a shot of its port', () => {
  const {views} = run({seconds: 3, ships: () => []});
  assert.ok(views.length > 0);
});

test('extrapolation follows a steady turn', () => {
  const turn = 0.05, speed = 40, r = speed / turn, at = t => ({x: r * Math.sin(turn * t), y: 0, z: -r * Math.cos(turn * t)});
  const p = extrapolate({...at(0), vx: speed, vy: 0, vz: 0, turn}, 25), q = at(25);
  assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-6);
});
