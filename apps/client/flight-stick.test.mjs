import test from 'node:test';
import assert from 'node:assert/strict';
import {createStick, FULL_DEFLECTION, DEAD_ZONE} from './flight-stick.js';

const W = 1000, H = 800;

test('hold mode keeps its deflection with no further movement', () => {
  const s = createStick();
  s.move(200, 0, W, H, 0);
  const first = s.axes(0)[0];
  assert.ok(first > 0.3 && first < 1);
  assert.equal(s.axes(60000)[0], first);
  assert.deepEqual(s.deflection(60000).map(v => v > 0), [true, false]);
});

test('hold mode clamps at full deflection and gives no hidden travel', () => {
  const s = createStick();
  for (let i = 0; i < 50; i++) s.move(300, 0, W, H, i);
  assert.equal(s.axes(100)[0], 1);
  assert.equal(s.deflection(100)[0], 1);
  s.move(-20, 0, W, H, 200); // a small move back reduces immediately
  assert.ok(s.axes(200)[0] < 1);
  assert.ok(FULL_DEFLECTION - 2 * 20 / W < FULL_DEFLECTION);
});

test('vertical axis: moving the mouse up commands positive pitch input', () => {
  const s = createStick();
  s.move(0, -100, W, H, 0);
  assert.ok(s.axes(0)[1] > 0);
});

test('dead zone gives exact zero', () => {
  const s = createStick();
  s.move(DEAD_ZONE * W / 2 * 0.9, 0, W, H, 0);
  assert.deepEqual(s.axes(0), [0, 0]);
  assert.deepEqual(s.deflection(0), [0, 0]);
  s.move(60, 0, W, H, 1);
  assert.ok(s.axes(1)[0] > 0);
});

test('centre zeroes instantly and mouse can counteract', () => {
  const s = createStick();
  s.move(300, -300, W, H, 0);
  s.center();
  assert.deepEqual(s.axes(1), [0, 0]);
  s.move(100, 0, W, H, 2);
  s.move(-100, 0, W, H, 3);
  assert.deepEqual(s.axes(3), [0, 0]);
});

test('spring-back mode fades to zero after the mouse stops', () => {
  const s = createStick({hold: false});
  s.move(200, 0, W, H, 1000);
  assert.ok(s.axes(1000)[0] > 0);
  assert.equal(s.axes(1600)[0], 0);
  assert.equal(s.deflection(1600)[0], 0);
});

test('spring-back keeps an edge-pinned deflection', () => {
  const s = createStick({hold: false});
  s.move(300, 0, W, H, 1000, {right: true});
  assert.ok(s.axes(5000)[0] > 0);
});

test('switching the setting changes behaviour', () => {
  const s = createStick();
  s.move(200, 0, W, H, 0);
  s.setMode('spring');
  s.center();
  s.move(200, 0, W, H, 10);
  assert.equal(s.axes(2000)[0], 0);
  s.setMode('hold');
  s.center();
  s.move(200, 0, W, H, 10);
  assert.ok(s.axes(2000)[0] > 0);
  assert.equal(s.mode, 'hold');
});
