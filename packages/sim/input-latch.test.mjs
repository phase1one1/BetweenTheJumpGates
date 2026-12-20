import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPilot, createWorld, latchedInput, setInput, tick } from './flight.mjs';

const dt = 1 / 30;
function room() {
  const world = createWorld();
  addPilot(world, 'a', 'A');
  addPilot(world, 'b', 'B');
  let seq = 0;
  return {world, pilot: id => world.pilots.get(id), send(id, input) { assert.equal(setInput(world, id, {...input, seq: seq++}), true); }};
}

test('a tap pressed and released between two ticks still moves the ship for one tick', () => {
  const r = room();
  r.send('a', {thrust: 1});
  r.send('a', {thrust: 0});
  r.send('b', {thrust: 1});
  tick(r.world, dt);
  const tapped = r.pilot('a'), held = r.pilot('b');
  assert.ok(Math.hypot(tapped.vx, tapped.vy, tapped.vz) > 0.1, 'tap produced no impulse');
  assert.ok(Math.abs(Math.hypot(tapped.vx, tapped.vy, tapped.vz) - Math.hypot(held.vx, held.vy, held.vz)) < 1e-9, 'tap equals one held tick');
  assert.equal(tapped.input.thrust, 0, 'live input is restored after the tick');
  // The latch is consumed: the next tick has no thrust.
  const speed = Math.hypot(tapped.vx, tapped.vy, tapped.vz);
  tick(r.world, dt);
  assert.ok(Math.hypot(tapped.vx, tapped.vy, tapped.vz) <= speed + 1e-9);
});

test('a tap shorter than a tick is deterministic and independent of message order within the tick', () => {
  const a = room(), b = room();
  a.send('a', {thrust: 1}); a.send('a', {thrust: 0});
  b.send('a', {thrust: 1}); b.send('a', {thrust: 0.4}); b.send('a', {thrust: 0});
  tick(a.world, dt); tick(b.world, dt);
  assert.ok(a.pilot('a').speed > 0);
  assert.equal(a.pilot('a').vz.toFixed(9), b.pilot('a').vz.toFixed(9));
});

test('a fire tap between ticks registers and a plain release does not add a tick', () => {
  const r = room();
  r.send('a', {fire: true});
  tick(r.world, dt);
  r.send('a', {fire: true}); r.send('a', {fire: false});
  tick(r.world, dt);
  assert.ok(r.world.shots.length > 0, 'tapped shot lost');
  const r2 = room();
  r2.send('a', {thrust: 1}); tick(r2.world, dt);
  const v = r2.pilot('a').speed;
  r2.send('a', {thrust: 0}); // released mid interval, no earlier press in this interval
  tick(r2.world, dt);
  assert.ok(r2.pilot('a').speed <= v + 1e-9);
});

test('latchedInput fills only released controls', () => {
  const idle = {thrust: 0, strafe: 0, fire: false, brake: false};
  assert.equal(latchedInput(idle, undefined), idle);
  assert.deepEqual(latchedInput({...idle, strafe: -1}, {thrust: 1, strafe: 1, fire: true}), {thrust: 1, strafe: -1, fire: true, brake: false});
});

for (const hz of [30, 60, 120]) {
  test(`held input at ${hz} Hz client steps is unchanged by latching`, () => {
    const r = room();
    r.send('a', {thrust: 1});
    for (let i = 0; i < 30; i++) { r.send('a', {thrust: 1}); tick(r.world, dt); }
    const baseline = r.pilot('a').vz;
    const q = room();
    q.send('a', {thrust: 1});
    for (let i = 0; i < 30; i++) {
      for (let k = 0; k < hz / 30; k++) q.send('a', {thrust: 1});
      tick(q.world, dt);
    }
    assert.equal(q.pilot('a').vz.toFixed(9), baseline.toFixed(9));
  });
}
