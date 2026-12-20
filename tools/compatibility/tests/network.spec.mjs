import { test, expect } from '@playwright/test';

test('two isolated browser contexts join one room through the game proxy', async ({ browser }) => {
  const a = await browser.newContext();
  const b = await browser.newContext();
  try {
    const pageA = await a.newPage();
    const pageB = await b.newPage();
    const sockets = [];
    for (const page of [pageA, pageB]) page.on('websocket', ws => sockets.push(ws.url()));
    await Promise.all([pageA.goto('/?renderer=webgl2'), pageB.goto('/?renderer=webgl2')]);
    await expect(pageA.locator('#status')).toContainText('Fixture loaded', { timeout: 20000 });
    await expect(pageB.locator('#status')).toContainText('Fixture loaded', { timeout: 20000 });
    await expect(pageA.locator('#sockets')).toContainText('mount_weapon_01, engine_01, cockpit_view');
    await pageA.getByRole('button', { name: 'Join test room' }).click();
    await expect(pageA.locator('#status')).toContainText('received: connection works');
    await pageB.getByRole('button', { name: 'Join test room' }).click();
    await expect(pageB.locator('#status')).toContainText('received: connection works');
    const roomA = (await pageA.locator('#status').innerText()).match(/^Room ([^;]+);/)?.[1];
    const roomB = (await pageB.locator('#status').innerText()).match(/^Room ([^;]+);/)?.[1];
    expect(roomA).toBeTruthy();
    expect(roomA).toBe(roomB);
    await expect(pageA.locator('#status')).toHaveText(await pageB.locator('#status').innerText());
    expect(sockets.filter(url => new URL(url).pathname.startsWith('/game/')).length).toBeGreaterThanOrEqual(2);
  } finally { await a.close(); await b.close(); }
});

test('spike declines a foreign room address before opening its WebSocket', async ({ page }) => {
  await page.route('**/game/matchmake/**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({name:'proof',sessionId:'example',processId:'p',roomId:'r',publicAddress:'127.0.0.1:9999'}),
  }));
  await page.goto('/?renderer=webgl2');
  await expect(page.locator('#status')).toContainText('Fixture loaded', {timeout:20000});
  const sockets=[];
  page.on('websocket', socket => sockets.push(socket.url()));
  await page.getByRole('button', {name:'Join test room'}).click();
  await expect(page.locator('#status')).toHaveText('Connection failed: Invalid spike endpoint');
  expect(sockets).toEqual([]);
});

test('spike also declines a same-origin advertised room address', async ({ page }) => {
  await page.route('**/game/matchmake/**', route => route.fulfill({
    status:200, contentType:'application/json',
    body:JSON.stringify({name:'proof',sessionId:'example',processId:'p',roomId:'r',publicAddress:new URL(page.url()).host + '/game'}),
  }));
  await page.goto('/?renderer=webgl2');
  await expect(page.locator('#status')).toContainText('Fixture loaded', {timeout:20000});
  const sockets=[];
  page.on('websocket', socket=>sockets.push(socket.url()));
  await page.getByRole('button', {name:'Join test room'}).click();
  await expect(page.locator('#status')).toHaveText('Connection failed: Invalid spike endpoint');
  expect(sockets).toEqual([]);
});

test('spike matchmaking refuses an HTTP redirect', async ({ page }) => {
  await page.route('**/game/matchmake/**', route => route.fulfill({
    status:302, headers:{location:'http://127.0.0.1:9999/canary'}, body:'',
  }));
  await page.goto('/?renderer=webgl2');
  await expect(page.locator('#status')).toContainText('Fixture loaded', {timeout:20000});
  const requests=[];
  page.on('request', request=>requests.push(request.url()));
  await page.getByRole('button', {name:'Join test room'}).click();
  await expect(page.locator('#status')).toContainText('Connection failed:');
  expect(requests.some(url=>new URL(url).port==='9999')).toBe(false);
});

test('auto renderer falls back to WebGL 2 when WebGPU is unavailable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined }));
  await page.goto('/?renderer=auto');
  await expect(page.locator('#status')).toHaveText('Fixture loaded (WebGL 2).', { timeout: 20000 });
  await expect(page.locator('#sockets')).toContainText('mount_weapon_01, engine_01, cockpit_view');
});

test('imports the original Meridian blockout and expected sockets', async ({ page }) => {
  await page.goto('/?renderer=webgl2&fixture=meridian');
  await expect(page.locator('#status')).toHaveText('Fixture loaded (WebGL 2).', { timeout: 20000 });
  await expect(page.locator('#sockets')).toContainText('mount_nose_a, mount_rack_a, cockpit_view, engine_01, engine_02');
});

test('imports the revised Meridian v004 blockout and expected sockets', async ({ page }) => {
  await page.goto('/?renderer=webgl2&fixture=meridian-v004');
  await expect(page.locator('#status')).toHaveText('Fixture loaded (WebGL 2).', { timeout: 20000 });
  await expect(page.locator('#sockets')).toContainText('mount_nose_a, mount_rack_a, cockpit_view, engine_01, engine_02');
});

test('imports the revised Meridian v005 blockout and expected sockets', async ({ page }) => {
  await page.goto('/?renderer=webgl2&fixture=meridian-v005');
  await expect(page.locator('#status')).toHaveText('Fixture loaded (WebGL 2).', { timeout: 20000 });
  await expect(page.locator('#sockets')).toContainText('mount_nose_a, mount_rack_a, cockpit_view, engine_01, engine_02');
});

test('invalid renderer reports an error without attempting to create a GPU context', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined });
    HTMLCanvasElement.prototype.getContext = () => { throw new Error('Unexpected context request'); };
  });
  await page.goto('/?renderer=not-a-renderer');
  await expect(page.locator('#status')).toHaveText('Renderer failed: Unknown renderer');
});

test('explicit WebGPU reports unavailable rather than silently falling back', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'gpu', { configurable: true, value: undefined });
    HTMLCanvasElement.prototype.getContext = () => { throw new Error('Unexpected context request'); };
  });
  await page.goto('/?renderer=webgpu');
  await expect(page.locator('#status')).toHaveText('Renderer failed: WebGPU unavailable');
});
