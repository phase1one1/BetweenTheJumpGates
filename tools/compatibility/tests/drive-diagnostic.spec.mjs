import {test,expect} from '@playwright/test';

test('staged drive and hull import expose independent aligned aft axes',async({page},testInfo)=>{
  await page.goto('/drive-diagnostic.html?renderer=webgl2');
  await expect(page.locator('#status')).toHaveText('WIP hull and staged drive loaded (WebGL 2).',{timeout:20000});
  const data=JSON.parse(await page.locator('#metrics').getAttribute('data-axes'));
  const near=(actual,expected)=>{expect(actual).toHaveLength(3);actual.forEach((n,i)=>expect(Math.abs(n-expected[i])).toBeLessThan(1e-5));};
  expect(data.staged).toBe(true);near(data.shipOutlet,[-3.2,0,14]);near(data.shipAft,[0,0,1]);
  near(data.driveOrigin,[12,4,0]);near(data.driveOutlet,[12,4,1.6]);near(data.driveAft,[0,0,1]);expect(data.axisDot).toBeGreaterThan(0.99999);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('drive-overview.png')});
  await page.locator('#view').selectOption('drive');
  await page.locator('#scene').screenshot({path:testInfo.outputPath('drive-closeup.png')});
});
