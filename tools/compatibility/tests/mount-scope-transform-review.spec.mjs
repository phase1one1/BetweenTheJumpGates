import {test,expect} from '@playwright/test';
test('scoped real GLBs compose an offset, rotated adapter under a rotated hull',async({page})=>{
  await page.goto('/mount-scope-transform-review.html');
  await expect(page.locator('#status')).toHaveText('Ready',{timeout:20000});
  const data=JSON.parse(await page.locator('#metrics').getAttribute('data-transforms'));
  expect(data.wrongScopeRejected).toBe(true);
  const near=(actual,expected)=>actual.forEach((n,i)=>expect(Math.abs(n-expected[i])).toBeLessThan(1e-5));
  near(data.identity.socket,[0,-1,-15]);near(data.identity.mount,[0.5,-1,-14.75]);near(data.identity.muzzle,[-3.1,-1,-14.75]);near(data.identity.direction,[-1,0,0]);
  near(data.rotated.socket,[10,-1,35]);near(data.rotated.mount,[9.5,-1,34.75]);near(data.rotated.muzzle,[13.1,-1,34.75]);near(data.rotated.direction,[1,0,0]);
});
