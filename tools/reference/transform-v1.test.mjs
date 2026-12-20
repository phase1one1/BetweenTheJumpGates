import {test} from 'node:test';
import assert from 'node:assert/strict';
import {muzzleReference} from './transform-v1.mjs';

const q=Math.SQRT1_2;
const ship={translationM:[0,0,0],rotationXyzw:[0,0,0,1]};
const socket={translationM:[2,1,-3],rotationXyzw:[0,q,0,q]};
const adapter={translationM:[0,0,-0.5],rotationXyzw:[0,-q,0,q]};
const muzzle={translationM:[0,0,-1],rotationXyzw:[0,0,0,1]};
const expectVector=(actual,expected)=>actual.forEach((n,i)=>assert.ok(Math.abs(n-expected[i])<1e-9,`${actual} != ${expected}`));

test('identity ship composes rotated offset mount, adapter and muzzle',()=>{
  const actual=muzzleReference(ship,socket,adapter,muzzle);
  expectVector(actual.positionM,[1.5,1,-4]);expectVector(actual.direction,[0,0,-1]);
});
test('world rotation and translation apply to entire local chain',()=>{
  const actual=muzzleReference({translationM:[10,0,20],rotationXyzw:[0,1,0,0]},socket,adapter,muzzle);
  expectVector(actual.positionM,[8.5,1,24]);expectVector(actual.direction,[0,0,1]);
});
test('composition order matters and missing adapter rotation changes fire direction',()=>{
  const noCompensation={...adapter,rotationXyzw:[0,0,0,1]};
  const actual=muzzleReference(ship,socket,noCompensation,muzzle);
  expectVector(actual.positionM,[0.5,1,-3]);expectVector(actual.direction,[-1,0,0]);
  assert.notDeepEqual(muzzleReference(ship,adapter,socket,muzzle).positionM,muzzleReference(ship,socket,adapter,muzzle).positionM);
});
test('rejects nonfinite, nonunit or unsupported scale',()=>{
  assert.throws(()=>muzzleReference({...ship,translationM:[NaN,0,0]},socket,adapter,muzzle),/finite/);
  assert.throws(()=>muzzleReference({...ship,rotationXyzw:[0,0,0,2]},socket,adapter,muzzle),/unit/);
  assert.throws(()=>muzzleReference({...ship,scale:[2,1,1]},socket,adapter,muzzle),/not supported/);
  assert.throws(()=>muzzleReference({...ship,translationM:[1e308,0,0]},{...socket,translationM:[1e308,0,0]},adapter,muzzle),/Nonfinite composed/);
});
