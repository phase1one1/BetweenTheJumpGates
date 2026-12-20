import { test, expect } from '@playwright/test';

// This proves a fresh join after a browser reload, not preservation of an
// authenticated session, reconnect token, campaign state or game ownership.
test('one browser disconnects and makes a fresh join to the surviving proof room', async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  try {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    await pageB.addInitScript(() => {
      const NativeWebSocket = window.WebSocket;
      window.WebSocket = class extends NativeWebSocket {
        constructor(url, protocols) {
          super(url, protocols);
          if (new URL(url, window.location.href).pathname.startsWith('/game/')) window.__spikeSocket = this;
        }
      };
    });
    let closedGameSockets = 0;
    const gameSockets = [];
    pageB.on('websocket', (socket) => {
      if (new URL(socket.url()).pathname.startsWith('/game/')) {
        gameSockets.push(socket.url());
        socket.on('close', () => { closedGameSockets += 1; });
      }
    });
    // Invalid renderer avoids relying on browser GPU support for the network test.
    await Promise.all([pageA.goto('/?renderer=invalid'), pageB.goto('/?renderer=invalid')]);
    await pageA.getByRole('button', { name: 'Join test room' }).click();
    await expect(pageA.locator('#status')).toContainText('received: connection works');
    await pageB.getByRole('button', { name: 'Join test room' }).click();
    await expect(pageB.locator('#status')).toContainText('received: connection works');
    const readStatus = async (page) => {
      const value = await page.locator('#status').innerText();
      const match = /^Room ([^;]+); received: connection works (\S+)$/.exec(value);
      expect(match, `Unexpected status: ${value}`).toBeTruthy();
      return { room: match[1], sender: match[2] };
    };
    const before = await readStatus(pageB);
    await expect(pageA.locator('#status')).toHaveText(await pageB.locator('#status').innerText());
    expect(gameSockets).toHaveLength(1);

    await pageB.evaluate(() => window.__spikeSocket.close(1000, 'compatibility test disconnect'));
    await expect.poll(() => closedGameSockets).toBe(1);
    await pageB.reload();
    await pageB.getByRole('button', { name: 'Join test room' }).click();
    await expect(pageB.locator('#status')).toContainText('received: connection works');
    const after = await readStatus(pageB);
    expect(after.room).toBe(before.room);
    expect(after.sender).not.toBe(before.sender);
    await expect(pageA.locator('#status')).toHaveText(await pageB.locator('#status').innerText());
    expect(gameSockets).toHaveLength(2);
    for (const url of gameSockets) {
      const parsed = new URL(url);
      expect(parsed.host).toBe(new URL(pageB.url()).host);
      expect(parsed.pathname.startsWith('/game/')).toBe(true);
    }
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
