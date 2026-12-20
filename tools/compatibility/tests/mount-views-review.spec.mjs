import {test,expect} from '@playwright/test';

test('capture matched front, side and underside candidate mount views', async ({page}, testInfo) => {
  for (const view of ['front','side','underside']) for (const support of [0,1]) {
    await page.goto(`/mount-views-review.html?renderer=webgl2&view=${view}&support=${support}`);
    await expect(page.locator('#status')).toHaveText(`WIP hull and cannon loaded${support?' with support':''} (WebGL 2).`,{timeout:20000});
    const data = JSON.parse(await page.locator('#metrics').getAttribute('data-mount'));
    expect(data.support).toBe(Boolean(support));
    for (const [i,n] of [0,-1,-18.6].entries()) expect(Math.abs(data.identity.muzzle[i]-n)).toBeLessThan(1e-5);
    await page.locator('#scene').screenshot({path:testInfo.outputPath(`${view}-${support?'supported':'unsupported'}.png`)});
  }
});
