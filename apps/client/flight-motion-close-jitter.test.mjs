// Close-range "two positions at once" (owner 2026-12-02). Measured in a real build: dogfighting raiders fly at about 327 m/s,
// above the old raider branch's 250 m/s cut, so they were drawn at the raw latest snapshot (a 22 m step every 67 ms); and one
// late snapshot after a reset put the tick clock seconds in the future, so every remote ship stepped at the oldest snapshot.
// One rule now draws every remote ship: interpolated on the timeline, advanced to the present by the render lag.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createFlightMotion} from './flight-motion.mjs';
import {alreadyProjected} from './target-projection.mjs';
import {addPilot, createWorld} from '../../packages/sim/flight.mjs';

const tickMs = 1000 / 30, snapshotMs = 2 * tickMs;
const world = createWorld(); addPilot(world, 'me', 'Me');
const own = {...world.pilots.get('me'), ackSeq: 0};
// A ship flying straight along +x at `speed` m/s; its position at server time t (ms).
const at = (id, kind, speed, t) => ({id, kind, x: speed * t / 1000, y: 0, z: 400, yaw: Math.PI / 2, pitch: 0, hull: 100, maxHull: 100});
const snapshot = (n, rows) => ({tick: 2 * n, pilots: [own], traffic: rows, targets: [], shots: []});

// Feed a 15 Hz stream (arrival = server time + `latency` + jitter) and render at 60 fps; returns per-frame poses.
function fly({rows, seconds = 2, latency = 30, firstLate = 0, jitter = () => 0}) {
  const motion = createFlightMotion(), out = [];
  let n = 0;
  const arrival = (k) => k * snapshotMs + latency + (k === 0 ? firstLate : jitter(k));
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    while (arrival(n) <= now) {
      motion.ingest(snapshot(n, rows(n * snapshotMs)), 'me', now);
      n++;
    }
    if (!n) continue;
    const frame = motion.frame(now);
    out.push({now, frame, poses: Object.fromEntries(rows(0).map((row) => [row.id, frame.remote('traffic', row.id)]))});
  }
  return out;
}

// Largest deviation of a frame from the straight line through its neighbours, and frames that stand still.
function steadiness(frames, id, speed) {
  let worst = 0, still = 0;
  for (let i = 1; i < frames.length - 1; i++) {
    const [a, b, c] = [frames[i - 1], frames[i], frames[i + 1]].map((f) => f.poses[id]);
    if (!a || !b || !c) continue;
    worst = Math.max(worst, Math.abs(b.x - (a.x + c.x) / 2));
    if (Math.abs(b.x - a.x) < speed * (1000 / 60) / 1000 * 0.2) still++;
  }
  return {worst, still};
}

test('a dogfighting raider at 327 m/s moves at an even pace, on the same rule as traffic', () => {
  const speed = 327;
  const frames = fly({rows: (t) => [at('raider', 'raider', speed, t), {...at('freighter', 'freighter', speed, t), id: 'freighter'}]});
  const settled = frames.slice(30);
  const raider = steadiness(settled, 'raider', speed);
  assert.ok(raider.worst < 0.5, 'raider frame-to-frame deviation ' + raider.worst.toFixed(2) + ' m');
  assert.equal(raider.still, 0, 'raider frames that stand still while it flies at ' + speed + ' m/s');
  for (const {poses} of settled) assert.ok(Math.abs(poses.raider.x - poses.freighter.x) < 1e-6, 'raider and traffic share one timeline');
});

test('every remote ship is drawn at the present, so aim needs no second projection', () => {
  const speed = 300;
  const frames = fly({rows: (t) => [at('raider', 'raider', speed, t)], latency: 30}).slice(30);
  for (const {now, poses} of frames) {
    // Present = arrival clock minus the fastest one-way latency (the clock tracks the earliest arrival); 2 m = 6 ms of
    // the 60 fps arrival rounding.
    const truth = speed * (now - 30) / 1000;
    assert.ok(Math.abs(poses.raider.x - truth) < 2, `drawn ${poses.raider.x.toFixed(1)} vs present ${truth.toFixed(1)}`);
    assert.equal(alreadyProjected(poses.raider), true);
  }
});

test('a late first snapshot after a reset does not leave remote ships stepping on a clock in the future', () => {
  const speed = 250;
  // The first snapshot is processed 2.5 s late (a load hitch); the rest arrive on time.
  const frames = fly({rows: (t) => [at('raider', 'raider', speed, t)], firstLate: 2500, seconds: 5});
  const late = frames.filter((f) => f.now > 2500 + 600);
  const lag = Math.max(...late.map((f) => f.frame.renderLagMs));
  assert.ok(lag <= 350, 'render lag ' + lag);
  const {worst, still} = steadiness(late, 'raider', speed);
  assert.ok(worst < 0.5, 'deviation ' + worst.toFixed(2) + ' m');
  assert.equal(still, 0);
  for (const {now, poses} of late) assert.ok(Math.abs(poses.raider.x - speed * (now - 30) / 1000) < 2, 'drawn at the present');
});

test('jittered arrivals keep the drawn ship moving forward at every frame', () => {
  const speed = 320, jitter = (k) => [0, 25, 5, 40, 10, 0, 30][k % 7];
  const frames = fly({rows: (t) => [at('raider', 'raider', speed, t)], jitter, seconds: 3}).slice(30);
  let reversals = 0;
  for (let i = 1; i < frames.length; i++) if (frames[i].poses.raider.x <= frames[i - 1].poses.raider.x) reversals++;
  assert.equal(reversals, 0);
  assert.ok(steadiness(frames, 'raider', speed).worst < 3);
});

test('a disabled or docked ship is not advanced, and shots stay on the interpolation timeline', () => {
  const motion = createFlightMotion();
  for (let n = 0; n < 8; n++) {
    const disabled = n >= 4;
    motion.ingest({tick: 2 * n, pilots: [own], traffic: [{...at('r', 'raider', 200, disabled ? 4 * snapshotMs : n * snapshotMs), disabled}],
      targets: [], shots: [{id: 's', x: n * 30, y: 0, z: 0}]}, 'me', n * snapshotMs);
  }
  const frame = motion.frame(7 * snapshotMs + 20);
  assert.equal(frame.remote('traffic', 'r').present, undefined);
  assert.ok(Math.abs(frame.remote('traffic', 'r').x - 200 * 4 * snapshotMs / 1000) < 1e-6);
  assert.equal(frame.remote('shots', 's').present, undefined);
});

test('disabled traffic can coast without rendering drive or steering exhaust', () => {
  const frames=fly({rows:t=>[
    at('powered','escort',60,t),{...at('disabled','escort',60,t),disabled:true},
  ]}).slice(30);
  assert.ok(frames.at(-1).poses.disabled.x>frames[0].poses.disabled.x);
  assert.ok(frames.some(({frame,poses})=>frame.npcPropulsion('traffic','powered',poses.powered)[0]>0));
  for(const {frame,poses} of frames){
    assert.deepEqual(frame.npcPropulsion('traffic','disabled',poses.disabled),[0,[0,0,0,0,0]]);
  }
});
