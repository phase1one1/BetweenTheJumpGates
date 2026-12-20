import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { centerM: center, halfExtentsM: half, status } = JSON.parse(await readFile(new URL('./broadphase-v005.draft.json', import.meta.url)));
// Review math only; not a runtime collision implementation or rounding policy.
const apply = (matrix, p, t) => matrix.map((row, i) => row.reduce((s, v, j) => s + v * p[j], t[i]));
const corners = (c, h) => [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [x,y,z].map((sign,i) => c[i] + sign * h[i]))));
const envelope = (matrix, t) => ({
  center: apply(matrix, center, t),
  half: matrix.map(row => row.reduce((sum, value, i) => sum + Math.abs(value) * half[i], 0)),
});
const contains = (box, p) => p.every((v, i) => v >= box.center[i] - box.half[i] - 1e-12 && v <= box.center[i] + box.half[i] + 1e-12);
const near = (a, b) => a.forEach((v,i) => assert.ok(Math.abs(v-b[i]) < 1e-12, `${v} != ${b[i]}`));

test('transformed corner enumeration agrees with computed affine envelope', () => {
  assert.equal(status, 'review_only_not_runtime_not_accepted');
  const c = Math.cos(Math.PI/4), s = Math.sin(Math.PI/4);
  const cases = [
    { a:[[1,0,0],[0,1,0],[0,0,1]], t:[2,-3,4] },
    { a:[[0,0,1],[0,1,0],[-1,0,0]], t:[10,0,-5] },
    { a:[[c,0,s],[0,1,0],[-s,0,c]], t:[-15,3,8] },
    { a:[[-2,0,0],[0,0.5,0],[0,0,1.5]], t:[3,2,-4] },
  ];
  for (const {a,t} of cases) {
    const worldCorners = corners(center, half).map(p => apply(a,p,t));
    const box = envelope(a,t);
    assert.ok(worldCorners.every(p => contains(box,p)));
    const minimum = [0,1,2].map(i => Math.min(...worldCorners.map(p => p[i])));
    const maximum = [0,1,2].map(i => Math.max(...worldCorners.map(p => p[i])));
    near(minimum, box.center.map((v,i) => v-box.half[i]));
    near(maximum, box.center.map((v,i) => v+box.half[i]));
  }
});

test('ninety-degree yaw makes an unchanged local box non-conservative', () => {
  const yaw = [[0,0,1],[0,1,0],[-1,0,0]], position = [10,0,-5];
  const transformed = corners(center, half).map(p => apply(yaw,p,position));
  const wrong = { center: apply(yaw, center, position), half };
  assert.ok(transformed.some(p => !contains(wrong,p)));
  const correct = envelope(yaw, position);
  near(correct.half, [14.85, 2.5, 6.1]);
  assert.ok(transformed.every(p => contains(correct,p)));
});
