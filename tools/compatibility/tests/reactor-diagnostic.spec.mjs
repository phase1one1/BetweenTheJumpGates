import {test,expect} from '@playwright/test';

test('staged reactor imports with its candidate anchors and visual bounds',async({page},testInfo)=>{
  await page.goto('/reactor-diagnostic.html?renderer=webgl2');
  await expect(page.locator('#status')).toHaveText('WIP hull and staged reactor loaded (WebGL 2).',{timeout:20000});
  const data=JSON.parse(await page.locator('#metrics').getAttribute('data-reactor'));
  const near=(actual,expected)=>{expect(actual).toHaveLength(3);actual.forEach((n,i)=>expect(Math.abs(n-expected[i])).toBeLessThan(1e-5));};
  expect(data.staged).toBe(true);expect(data.meshCount).toBe(4);
  near(data.install,[12,4,0]);near(data.bus,[12,4.9,0]);near(data.minimum,[11,3.3,-1.1]);near(data.maximum,[13,4.9,1.1]);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('reactor-overview.png')});
  await page.locator('#view').selectOption('reactor');
  await page.locator('#scene').screenshot({path:testInfo.outputPath('reactor-closeup.png')});
});
