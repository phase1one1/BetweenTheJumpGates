// Offline SDK compatibility observation and test-only endpoint predicate.
// This predicate is NOT connected to the client, proxy, server, or LAN hosting.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@colyseus/sdk';

function referenceAllowsRoomUrl(pageUrl, roomUrl) {
  let page;
  let socket;
  try { page = new URL(pageUrl); socket = new URL(roomUrl); } catch { return false; }
  if (!['http:', 'https:'].includes(page.protocol) || page.username || page.password) return false;
  const protocol = page.protocol === 'https:' ? 'wss:' : 'ws:';
  if (socket.protocol !== protocol || socket.host !== page.host || socket.username || socket.password || socket.hash) return false;
  return /^\/game\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(socket.pathname);
}

function referenceAllowsHttpUrl(pageUrl, endpoint) {
  let page;
  let url;
  try { page = new URL(pageUrl); url = new URL(endpoint); } catch { return false; }
  return ['http:', 'https:'].includes(page.protocol) && url.origin === page.origin && !url.username && !url.password && !url.hash &&
    (url.pathname === '/game' || url.pathname.startsWith('/game/'));
}

test('pinned SDK constructs same-origin /game room URL without publicAddress', () => {
  for (const page of ['http://game.test:5173/', 'https://game.test/']) {
    const client = new Client(`${new URL(page).origin}/game`);
    // buildEndpoint is a protected SDK method: this is a pinned-version spike,
    // not a supported public integration API and not a production adapter.
    const url = client.buildEndpoint({ processId: 'processA', roomId: 'roomA' });
    assert.equal(referenceAllowsRoomUrl(page, url), true);
    assert.equal(new URL(url).pathname, '/game/processA/roomA');
  }
});

test('a returned publicAddress can bypass the intended proxy path', () => {
  const page = 'http://game.test:5173/';
  const client = new Client(`${new URL(page).origin}/game`);
  const foreign = client.buildEndpoint({ processId: 'processA', roomId: 'roomA', publicAddress: '127.0.0.1:9999' });
  const sameHostWithoutProxy = client.buildEndpoint({ processId: 'processA', roomId: 'roomA', publicAddress: 'game.test:5173' });
  assert.equal(new URL(foreign).host, '127.0.0.1:9999');
  assert.equal(referenceAllowsRoomUrl(page, foreign), false);
  assert.equal(referenceAllowsRoomUrl(page, sameHostWithoutProxy), false);
  // Merely checking this reference predicate does not prevent SDK connections.
});

test('reference predicate rejects protocol, host, credentials and path escapes', () => {
  const page = 'https://game.test/';
  const bad = [
    'ws://game.test/game/process/room',
    'wss://other.test/game/process/room',
    'wss://game.test:444/game/process/room',
    'wss://name:secret@game.test/game/process/room',
    'wss://game.test/game/../outside/room',
    'wss://game.test/game/process%2Foutside/room',
    'wss://game.test/game/process/room#fragment',
    'not a URL',
  ];
  for (const url of bad) assert.equal(referenceAllowsRoomUrl(page, url), false, url);
  assert.equal(referenceAllowsRoomUrl(page, 'wss://game.test/game/process/room?sessionId=test'), true);
});

test('SDK retains ordinary default and other non-default ports but currently drops cross-scheme 80/443', () => {
  const controls = ['http://game.test:80/', 'https://game.test:443/', 'http://game.test:5173/', 'https://game.test:8443/'];
  const hazards = ['http://game.test:443/', 'https://game.test:80/'];
  for (const page of controls) {
    const client = new Client(`${new URL(page).origin}/game`);
    assert.equal(referenceAllowsHttpUrl(page, client.getHttpEndpoint('/health')), true, page);
    assert.equal(referenceAllowsRoomUrl(page, client.buildEndpoint({ processId: 'p', roomId: 'r' })), true, page);
  }
  for (const page of hazards) {
    const client = new Client(`${new URL(page).origin}/game`);
    assert.equal(referenceAllowsHttpUrl(page, client.getHttpEndpoint('/health')), false, page);
    assert.equal(referenceAllowsRoomUrl(page, client.buildEndpoint({ processId: 'p', roomId: 'r' })), false, page);
  }
  // These assertions describe the pinned SDK's observed behavior, not desired
  // deployment policy. Reassess them if the SDK version fixes port handling.
});

test('pinned SDK invokes a supplied urlBuilder for HTTP and room URLs before room.connect', async () => {
  const page = 'https://game.test:8443/';
  const observations = [];
  const urlBuilder = (candidate) => {
    observations.push({ protocol: candidate.protocol, pathname: candidate.pathname });
    const allowed = ['http:', 'https:'].includes(candidate.protocol)
      ? referenceAllowsHttpUrl(page, candidate.href)
      : referenceAllowsRoomUrl(page, candidate.href);
    if (!allowed) throw new Error('INVALID_GAME_ENDPOINT');
    return candidate.href;
  };
  const client = new Client(`${new URL(page).origin}/game`, { urlBuilder });
  assert.equal(new URL(client.getHttpEndpoint('/health')).pathname, '/game/health');
  assert.equal(new URL(client.buildEndpoint({ processId: 'p', roomId: 'r' })).pathname, '/game/p/r');
  let connected = false;
  client.createRoom = () => ({ connect() { connected = true; } });
  await assert.rejects(client.consumeSeatReservation({ name: 'proof', sessionId: 's', processId: 'p', roomId: 'r', publicAddress: '127.0.0.1:9999' }), /INVALID_GAME_ENDPOINT/);
  assert.equal(connected, false);
  assert.deepEqual(observations.map(({ protocol }) => protocol), ['https:', 'wss:', 'wss:']);

  const hazardPage = 'http://game.test:443/';
  const hazard = new Client(`${new URL(hazardPage).origin}/game`, { urlBuilder: (url) => {
    if (!referenceAllowsHttpUrl(hazardPage, url.href)) throw new Error('INVALID_GAME_ENDPOINT');
    return url.href;
  } });
  assert.throws(() => hazard.getHttpEndpoint('/health'), /INVALID_GAME_ENDPOINT/);
  // Offline calls to protected construction methods and a stubbed room do not
  // prove fetch redirects, actual network interception, or complete SDK coverage.
});
