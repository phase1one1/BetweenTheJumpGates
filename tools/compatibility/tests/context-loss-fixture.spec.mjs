import { test, expect } from '@playwright/test';

test('imported orientation GLB renders and keeps sockets after injected WebGL 2 loss', async ({ page }) => {
  await page.goto('/context-loss-fixture.html');
  await expect(page.locator('#status')).toHaveText('Ready', { timeout: 20000 });
  const pixels = () => page.evaluate(() => window.fixtureRecovery.visiblePixels());
  await expect.poll(pixels).toBeGreaterThan(100);
  const before = await pixels();
  const sockets = () => page.evaluate(() => window.fixtureRecovery.sockets());
  const expected = { mount_weapon_01: [0.3, 0, -0.2], engine_01: [0, 0, 0.35], cockpit_view: [0, 0.2, -0.15] };
  const checkSockets = actual => {
    for (const [name, position] of Object.entries(expected)) position.forEach((n, i) => expect(Math.abs(actual[name][i] - n)).toBeLessThan(1e-5));
  };
  checkSockets(await sockets());
  await page.evaluate(() => window.fixtureRecovery.lose());
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.isLost())).toBe(true);
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.events.includes('lost'))).toBe(true);
  await page.evaluate(() => window.fixtureRecovery.restore());
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.events.includes('restored')), { timeout: 15000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.isLost())).toBe(false);
  await expect.poll(pixels, { timeout: 15000 }).toBeGreaterThan(100);
  const after = await pixels();
  expect(Math.abs(after - before)).toBeLessThan(10);
  checkSockets(await sockets());
  expect(await page.evaluate(() => window.fixtureRecovery.events)).toEqual(['lost', 'restored']);
});

test('Meridian v005 GLB renders and retains its sockets after injected WebGL 2 loss', async ({ page }) => {
  await page.goto('/context-loss-fixture.html?fixture=meridian-v005');
  await expect(page.locator('#status')).toHaveText('Ready', { timeout: 20000 });
  const pixels = () => page.evaluate(() => window.fixtureRecovery.visiblePixels());
  await expect.poll(pixels).toBeGreaterThan(100);
  const before = await pixels();
  const expected = { mount_nose_a: [0, -1, -15], mount_rack_a: [4.5, -1, -4], cockpit_view: [0, 2, -14], engine_01: [-3.2, 0, 14], engine_02: [3.2, 0, 14] };
  const checkSockets = async () => {
    const actual = await page.evaluate(() => window.fixtureRecovery.sockets());
    for (const [name, position] of Object.entries(expected)) position.forEach((n, i) => expect(Math.abs(actual[name][i] - n)).toBeLessThan(1e-5));
  };
  await checkSockets();
  await page.evaluate(() => window.fixtureRecovery.lose());
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.isLost())).toBe(true);
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.events.includes('lost'))).toBe(true);
  await page.evaluate(() => window.fixtureRecovery.restore());
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.events.includes('restored')), { timeout: 15000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.fixtureRecovery.isLost())).toBe(false);
  await expect.poll(pixels, { timeout: 15000 }).toBeGreaterThan(100);
  expect(Math.abs((await pixels()) - before)).toBeLessThan(10);
  await checkSockets();
  expect(await page.evaluate(() => window.fixtureRecovery.events)).toEqual(['lost', 'restored']);
});
