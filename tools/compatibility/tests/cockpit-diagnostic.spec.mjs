import {test,expect} from '@playwright/test';

test('v005 cockpit diagnostic exposes both field-of-view and eye configurations',async({page},testInfo)=>{
  await page.goto('/cockpit-diagnostic.html?renderer=webgl2');
  await expect(page.locator('#status')).toHaveText('v005 diagnostic loaded (WebGL 2).',{timeout:20000});
  const state=async()=>JSON.parse(await page.locator('#metrics').getAttribute('data-camera'));
  let camera=await state();
  expect(camera.fov).toBe(0.8);expect(camera.eye).toEqual([0,2,-14]);expect(camera.near).toBe(1);expect(camera.targets).toBe(25);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('v005-baseline-0.8.png')});
  await page.locator('#fov').selectOption('wide');
  await page.locator('#eye').selectOption('shifted');
  camera=await state();
  expect(camera.fov).toBe(Math.PI/2);expect(camera.eye).toEqual([0,2.15,-13.8]);expect(camera.backend).toBe('WebGL 2');
  await page.locator('#scene').screenshot({path:testInfo.outputPath('v005-shifted-90.png')});
  await page.locator('#eye').selectOption('baseline');expect((await state()).eye).toEqual([0,2,-14]);
  await page.locator('#fov').selectOption('0.8');expect((await state()).fov).toBe(0.8);
});

test('combined v005 hull and WIP cockpit interior import with diagnostic views',async({page},testInfo)=>{
  await page.goto('/cockpit-diagnostic.html?renderer=webgl2&interior=1');
  await expect(page.locator('#status')).toHaveText('v005 diagnostic loaded with interior (WebGL 2).',{timeout:20000});
  const state=async()=>JSON.parse(await page.locator('#metrics').getAttribute('data-camera'));
  expect((await state()).interior).toBe(true);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('combined-baseline-0.8.png')});
  await page.locator('#fov').selectOption('wide');
  await page.locator('#eye').selectOption('shifted');
  const camera=await state();
  expect(camera.fov).toBe(Math.PI/2);expect(camera.eye).toEqual([0,2.15,-13.8]);expect(camera.interior).toBe(true);
  await page.locator('#scene').screenshot({path:testInfo.outputPath('combined-shifted-90.png')});
});
