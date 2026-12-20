// Candidate numerical input boundary, independent review only; not production policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { muzzleReference } from './transform-v1.mjs';

const EPS = 1e-6;
function normalizedCandidate(q) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every(Number.isFinite)) throw new TypeError('finite quaternion required');
  const n = Math.hypot(...q);
  if (!Number.isFinite(n) || Math.abs(n - 1) > EPS) throw new RangeError('quaternion norm outside candidate tolerance');
  return q.map(x => x / n);
}
const transform = (p,q) => ({translationM:p,rotationXyzw:q});
const identity = transform([0,0,0],[0,0,0,1]);
const near = (a,b,tol=1e-12) => a.forEach((x,i) => assert.ok(Math.abs(x-b[i]) <= tol, `${a} != ${b}`));

test('near-unit inputs normalize before use and antipodes yield the same output', () => {
  const h = Math.SQRT1_2, q = [0,h*(1+5e-7),0,h*(1+5e-7)];
  const normalized = normalizedCandidate(q), negated = normalizedCandidate(q.map(x => -x));
  const offset = transform([1,0,0],[0,0,0,1]);
  const a = muzzleReference(transform([0,0,0],normalized),offset,identity,identity);
  const b = muzzleReference(transform([0,0,0],negated),offset,identity,identity);
  near(a.positionM,[0,0,-1]); near(a.positionM,b.positionM); near(a.direction,b.direction);
  assert.ok(Math.abs(Math.hypot(...normalized)-1) < 1e-15);
});

test('reject nonfinite, zero, grossly unnormalized, and outside tolerance', () => {
  for (const q of [[0,0,0,0],[0,0,0,2],[0,0,0,1+2e-6],[0,0,0,1-2e-6],
    [1e308,1e308,1e308,1e308],[NaN,0,0,1],[Infinity,0,0,1],[0,0,1],null]) {
    assert.throws(() => normalizedCandidate(q));
  }
  for (const n of [1-5e-7,1,1+5e-7]) near(normalizedCandidate([0,0,0,n]),[0,0,0,1]);
});

test('numeric comparison fixture is explicitly bounded and absolute, not a world-scale guarantee', () => {
  const output = muzzleReference(transform([1000,-1000,250],[0,0,0,1]),
    transform([0.001,0,0],[0,0,0,1]),identity,identity);
  assert.ok(Math.abs(output.positionM[0] - 1000.001) < 1e-9);
  near(output.direction,[0,0,-1]);
});
