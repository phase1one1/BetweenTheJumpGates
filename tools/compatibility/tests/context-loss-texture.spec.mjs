import { test, expect } from '@playwright/test';

test('synthetic two-color texture returns after injected WebGL 2 context loss', async ({ page }) => {
  await page.goto('/context-loss-texture.html');
  await expect(page.locator('#status')).toHaveText('Ready', { timeout: 20000 });
  const samples = () => page.evaluate(() => window.textureRecovery.sample());
  const hasBothColors = pixels => pixels.some(([r,g,b]) => r > 200 && g < 30 && b < 30) && pixels.some(([r,g,b]) => g > 200 && r < 30 && b < 30);
  await page.waitForTimeout(1000);
  await expect.poll(async () => hasBothColors(await samples())).toBe(true);
  const before = await samples();
  await page.evaluate(() => window.textureRecovery.lose());
  await expect.poll(() => page.evaluate(() => window.textureRecovery.isLost())).toBe(true);
  await expect.poll(() => page.evaluate(() => window.textureRecovery.events.includes('lost'))).toBe(true);
  await page.evaluate(() => window.textureRecovery.restore());
  await expect.poll(() => page.evaluate(() => window.textureRecovery.events.includes('restored')), { timeout: 15000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.textureRecovery.isLost())).toBe(false);
  await expect.poll(async () => hasBothColors(await samples()), { timeout: 15000 }).toBe(true);
  expect(await samples()).toEqual(before);
  expect(await page.evaluate(() => window.textureRecovery.events)).toEqual(['lost', 'restored']);
});
