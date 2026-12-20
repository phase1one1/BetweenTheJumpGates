import {test,expect} from '@playwright/test';

test('staged scanner imports with candidate anchors and visual bounds',async({page},testInfo)=>{
  await page.goto('/scanner-diagnostic.html?renderer=webgl2');
  await expect(page.locator('#status')).toHaveText('WIP hull and staged scanner loaded (WebGL 2).',{timeout:20000});
  const data=JSON.parse(await page.locator('#metrics').getAttribute('data-scanner'));
  const near=(actual,expected)=>{expect(actual).toHaveLength(3);actual.forEach((n,i)=>expect(Math.abs(n-expected[i])).toBeLessThan(1e-5));};
  expect(data.staged).toBe(true);expect(data.meshCount).toBe(4);
  near(data.install,[12,4,0]);near(data.aperture,[12,4,-0.7]);near(data.visualForward,[0,0,-1]);
  near(data.minimum,[11.6,3.6,-0.7]);near(data.maximum,[12.4,4.4,0.5]);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('scanner-overview.png')});
  await page.locator('#view').selectOption('scanner');
  await page.locator('#scene').screenshot({path:testInfo.outputPath('scanner-closeup.png')});
});

test('compare scanner revisions from the same close-up without marker',async({page},testInfo)=>{
  const near=(actual,expected)=>actual.forEach((n,i)=>expect(Math.abs(n-expected[i])).toBeLessThan(1e-5));
  await page.goto('/scanner-diagnostic.html?renderer=webgl2');
  await expect(page.locator('#status')).toHaveText('WIP hull and staged scanner loaded (WebGL 2).',{timeout:20000});
  await page.locator('#view').selectOption('scanner');await page.locator('#marker').uncheck();
  const old=JSON.parse(await page.locator('#metrics').getAttribute('data-scanner'));
  expect(old.revision).toBe('v001');expect(old.meshCount).toBe(4);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('scanner-v001-no-marker.png')});
  await page.locator('#revision').selectOption('v002');
  await expect(page.locator('#status')).toHaveText('WIP hull and staged scanner v002 loaded (WebGL 2).',{timeout:20000});
  await page.locator('#view').selectOption('scanner');await page.locator('#marker').uncheck();
  const revised=JSON.parse(await page.locator('#metrics').getAttribute('data-scanner'));
  expect(revised.revision).toBe('v002');expect(revised.meshCount).toBe(5);
  near(revised.install,[12,4,0]);near(revised.aperture,[12,4,-0.7]);near(revised.visualForward,[0,0,-1]);
  near(revised.minimum,[11.6,3.6,-0.7]);near(revised.maximum,[12.4,4.4,0.5]);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('scanner-v002-no-marker.png')});
});
