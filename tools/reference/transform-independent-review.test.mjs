// Independent axis-permutation oracle: no quaternion/matrix multiplication.
import test from 'node:test';
import assert from 'node:assert/strict';
import { muzzleReference } from './transform-v1.mjs';

const h = Math.SQRT1_2;
const t = (translationM, rotationXyzw) => ({translationM, rotationXyzw});
const rx = ([x,y,z]) => [x,-z,y];
const ry = ([x,y,z]) => [z,y,-x];
const rz = ([x,y,z]) => [-y,x,z];
const add = (a,b) => a.map((v,i) => v+b[i]);
const close = (a,b) => a.forEach((v,i) => assert.ok(Math.abs(v-b[i]) < 1e-12, `${a} != ${b}`));

test('four noncommuting rotations, offsets and forward agree with axis permutations', () => {
  const transforms = [t([2,-3,4],[h,0,0,h]), t([-1,2,3],[0,h,0,h]),
    t([3,1,-2],[0,0,h,h]), t([1,-4,2],[h,0,0,h])];
  const axes = [rx,ry,rz,rx];
  let point = [0,0,0], direction = [0,0,-1];
  for (let i=3; i>=0; i--) {
    point = add(axes[i](point), transforms[i].translationM);
    direction = axes[i](direction);
  }
  const result = muzzleReference(...transforms);
  close(result.positionM, point); close(result.direction, direction);
  const qFlipped = transforms.map(({translationM,rotationXyzw}) => t(translationM, rotationXyzw.map(n => -n)));
  close(muzzleReference(...qFlipped).positionM, point);
  close(muzzleReference(...qFlipped).direction, direction);
});

test('prototype tolerance permits slightly nonunit quaternion and is not exact rigid algebra', () => {
  const almost = t([0,0,0], [0,0,h*(1+5e-10),h*(1+5e-10)]);
  const id = t([0,0,0],[0,0,0,1]);
  const offset = t([1,0,0],[0,0,0,1]);
  const result = muzzleReference(almost,offset,id,id);
  assert.ok(Math.abs(Math.hypot(...result.positionM)-1) > 1e-10);
});

test('finite doubles do not preserve arbitrarily small offset at large positions', () => {
  const id = [0,0,0,1];
  const result = muzzleReference(t([1e16,0,0],id),t([1,0,0],id),t([0,0,0],id),t([0,0,0],id));
  assert.equal(result.positionM[0],1e16);
});
