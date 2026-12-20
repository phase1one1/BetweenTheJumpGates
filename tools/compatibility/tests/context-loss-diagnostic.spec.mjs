import { test, expect } from '@playwright/test';

test('isolated WebGL 2 scene renders again after an injected context loss', async ({ page }) => {
  await page.goto('/context-loss-diagnostic.html');
  await expect(page.locator('#status')).toHaveText('Ready', { timeout: 20000 });
  const sample = () => page.evaluate(() => window.contextDiagnostic.sample());
  await expect.poll(async () => (await sample())[0]).toBeGreaterThan(100);
  await page.evaluate(() => window.contextDiagnostic.lose());
  await expect.poll(() => page.evaluate(() => window.contextDiagnostic.isLost())).toBe(true);
  await expect.poll(() => page.evaluate(() => window.contextDiagnostic.events.includes('lost'))).toBe(true);
  await page.evaluate(() => window.contextDiagnostic.restore());
  await expect.poll(() => page.evaluate(() => window.contextDiagnostic.events.includes('restored')), { timeout: 15000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => window.contextDiagnostic.isLost())).toBe(false);
  await expect.poll(async () => (await sample())[0], { timeout: 15000 }).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.contextDiagnostic.events)).toEqual(['lost', 'restored']);
});
