import {test,expect} from '@playwright/test';

test('candidate identity mount follows hull socket and muzzle in Babylon',async({page},testInfo)=>{
  await page.goto('/mount-diagnostic.html?renderer=webgl2');
  await expect(page.locator('#status')).toHaveText('WIP hull and cannon loaded (WebGL 2).',{timeout:20000});
  const data=JSON.parse(await page.locator('#metrics').getAttribute('data-mount'));
  const near=(actual,expected)=>{expect(actual).toHaveLength(3);actual.forEach((n,i)=>expect(Math.abs(n-expected[i])).toBeLessThan(1e-5));};
  near(data.identity.socket,[0,-1,-15]);near(data.identity.attachment,[0,-1,-15]);near(data.identity.muzzle,[0,-1,-18.6]);near(data.identity.direction,[0,0,-1]);
  near(data.rotatedWorld.socket,[10,-1,35]);near(data.rotatedWorld.attachment,[10,-1,35]);near(data.rotatedWorld.muzzle,[10,-1,38.6]);near(data.rotatedWorld.direction,[0,0,1]);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('mount-identity-three-quarter.png')});
});

test('optional WIP support preserves mount and muzzle positions',async({page},testInfo)=>{
  await page.goto('/mount-diagnostic.html?renderer=webgl2&support=1');
  await expect(page.locator('#status')).toHaveText('WIP hull and cannon loaded with support (WebGL 2).',{timeout:20000});
  const data=JSON.parse(await page.locator('#metrics').getAttribute('data-mount'));
  expect(data.support).toBe(true);
  const near=(actual,expected)=>actual.forEach((n,i)=>expect(Math.abs(n-expected[i])).toBeLessThan(1e-5));
  near(data.identity.socket,[0,-1,-15]);near(data.identity.attachment,[0,-1,-15]);near(data.identity.muzzle,[0,-1,-18.6]);near(data.identity.hullContact,[0,0,-15]);near(data.identity.direction,[0,0,-1]);
  near(data.rotatedWorld.socket,[10,-1,35]);near(data.rotatedWorld.attachment,[10,-1,35]);near(data.rotatedWorld.muzzle,[10,-1,38.6]);near(data.rotatedWorld.hullContact,[10,0,35]);near(data.rotatedWorld.direction,[0,0,1]);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('mount-with-support-three-quarter.png')});
});
