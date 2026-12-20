// Independent negative observations against the compatibility guard, not a
// production security test. The sole network test binds loopback only.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { Client } from '@colyseus/sdk';
import { constrainSpikeEndpoint } from '../web/endpoint-guard.mjs';

test('parsed URL loses evidence of dot-segment input before the spike guard sees it', () => {
  const raw = 'https://game.test/game/temporary/../p/r';
  const parsed = new URL(raw);
  assert.equal(parsed.pathname, '/game/p/r');
  assert.equal(constrainSpikeEndpoint('https://game.test', parsed), 'https://game.test/game/p/r');
  // The effective URL remains under /game; this demonstrates lack of raw-input
  // validation, not an observed route escape or foreign-origin connection.
});

test('same-origin publicAddress and duplicate query fields are not distinguished', () => {
  const client = new Client('https://game.test/game', { urlBuilder: url => constrainSpikeEndpoint('https://game.test', url) });
  const built = client.buildEndpoint({ processId: 'p', roomId: 'r', publicAddress: 'game.test/game' });
  assert.equal(new URL(built).pathname, '/game/p/r');
  const duplicate = new URL('wss://game.test/game/p/r?sessionId=one&sessionId=two');
  assert.equal(constrainSpikeEndpoint('https://game.test', duplicate), duplicate.href);
  // No claim that this test-only, unauthenticated spike interprets either query.
});

test('default SDK fetch can follow a same-origin guarded request to another local origin', async () => {
  let canaryHits = 0;
  const canary = createServer((_request, response) => {
    canaryHits += 1;
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end('{"ok":true}');
  });
  canary.listen(0, '127.0.0.1');
  await once(canary, 'listening');
  const upstream = createServer((_request, response) => {
    response.writeHead(302, { location: `http://127.0.0.1:${canary.address().port}/canary` });
    response.end();
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  try {
    const origin = `http://127.0.0.1:${upstream.address().port}`;
    const client = new Client(`${origin}/game`, { urlBuilder: url => constrainSpikeEndpoint(origin, url) });
    await client.http.get('/redirect', { signal: AbortSignal.timeout(3000) });
    assert.equal(canaryHits, 1, 'the default Node fetch followed the redirect after the initial URL passed the guard');
  } finally {
    for (const server of [upstream, canary]) {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
  // This establishes behavior in Node fetch only. It does not prove browser
  // credential forwarding, browser CORS outcomes, or a production attack.
});

test('SDK fetch wrapper rejects a redirect before contacting the loopback canary', async () => {
  let canaryHits = 0;
  let upstreamHits = 0;
  const canary = createServer((_request, response) => {
    canaryHits += 1;
    response.end('unexpected');
  });
  canary.listen(0, '127.0.0.1');
  await once(canary, 'listening');
  const upstream = createServer((_request, response) => {
    upstreamHits += 1;
    response.writeHead(302, { location: `http://127.0.0.1:${canary.address().port}/canary` });
    response.end();
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  try {
    const origin = `http://127.0.0.1:${upstream.address().port}`;
    const client = new Client(`${origin}/game`, {
      urlBuilder: url => constrainSpikeEndpoint(origin, url),
      fetchFn: (url, options) => fetch(url, { ...options, redirect: 'error' }),
    });
    await assert.rejects(client.http.get('/redirect', { signal: AbortSignal.timeout(3000) }));
    assert.equal(upstreamHits, 1, 'the guarded initial request reached the redirecting server');
    assert.equal(canaryHits, 0, 'the redirect target was never contacted');
  } finally {
    for (const server of [upstream, canary]) {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
  // Node fetch only; this does not verify browser behavior or WebSocket redirects.
});
