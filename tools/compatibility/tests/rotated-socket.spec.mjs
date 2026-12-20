import {test,expect} from '@playwright/test';
import {muzzleReference} from '../../reference/transform-v1.mjs';

test('Babylon import composes offset rotated mount and muzzle transforms',async({page})=>{
  await page.goto('/?renderer=webgl2&fixture=rotated');
  await expect(page.locator('#status')).toHaveText('Fixture loaded (WebGL 2).',{timeout:20000});
  await expect(page.locator('#sockets')).toHaveText('Rotated socket/muzzle transforms sampled');
  const sample=JSON.parse(await page.locator('#sockets').getAttribute('data-rotated-transforms'));
  const assertNear=(actual,expected)=>{
    expect(actual).toHaveLength(3);
    actual.forEach((value,index)=>expect(Math.abs(value-expected[index])).toBeLessThan(1e-5));
  };
  assertNear(sample.identity.point,[1.5,1,-4]);
  assertNear(sample.identity.direction,[0,0,-1]);
  assertNear(sample.rotatedWorld.point,[8.5,1,24]);
  assertNear(sample.rotatedWorld.direction,[0,0,1]);
  // Independent matrix oracle: this is fixture parity evidence, not a server implementation.
  const q=Math.SQRT1_2;
  const socket={translationM:[2,1,-3],rotationXyzw:[0,q,0,q]};
  const adapter={translationM:[0,0,-0.5],rotationXyzw:[0,-q,0,q]};
  const muzzle={translationM:[0,0,-1],rotationXyzw:[0,0,0,1]};
  for (const [observed,ship] of [
    [sample.identity,{translationM:[0,0,0],rotationXyzw:[0,0,0,1]}],
    [sample.rotatedWorld,{translationM:[10,0,20],rotationXyzw:[0,1,0,0]}],
  ]) {
    const reference=muzzleReference(ship,socket,adapter,muzzle);
    assertNear(observed.point,reference.positionM);
    assertNear(observed.direction,reference.direction);
  }
});
