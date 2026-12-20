// Test-only reference policy. This does not configure or secure the Vite proxy,
// Colyseus server, authentication, or a LAN deployment.
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { once } from 'node:events';
import test from 'node:test';

function headerValues(request, name) {
  const values = [];
  for (let i = 0; i < request.rawHeaders.length; i += 2) {
    if (request.rawHeaders[i].toLowerCase() === name) values.push(request.rawHeaders[i + 1]);
  }
  return values;
}

function acceptTestUpgrade(request, socket, expectedHost, expectedOrigin) {
  const hosts = headerValues(request, 'host');
  const origins = headerValues(request, 'origin');
  const keys = headerValues(request, 'sec-websocket-key');
  const valid = request.method === 'GET' && /^\/game\/[a-z0-9_-]+\/[a-z0-9_-]+$/.test(request.url) &&
    hosts.length === 1 && hosts[0] === expectedHost && origins.length === 1 && origins[0] === expectedOrigin &&
    keys.length === 1 && /^[A-Za-z0-9+/]{22}==$/.test(keys[0]);
  if (!valid) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
  const accept = createHash('sha1').update(`${keys[0]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.end(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
}

async function probe(port, { hosts, origins, path = '/game/process/room' }) {
  const socket = connect({ host: '127.0.0.1', port });
  socket.setTimeout(3000);
  socket.once('timeout', () => socket.destroy(new Error('Loopback upgrade probe timed out')));
  await once(socket, 'connect');
  const headers = [
    `GET ${path} HTTP/1.1`, ...hosts.map((value) => `Host: ${value}`),
    ...origins.map((value) => `Origin: ${value}`), 'Connection: Upgrade', 'Upgrade: websocket',
    `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}`, 'Sec-WebSocket-Version: 13', '', '',
  ];
  socket.write(headers.join('\r\n'));
  let response = '';
  for await (const chunk of socket) {
    response += chunk.toString('ascii');
    if (response.length > 4096) throw new Error('Unexpected response size');
  }
  return Number(/^HTTP\/1\.1 (\d{3}) /.exec(response)?.[1]);
}

test('reference Host and Origin policy rejects cross-origin upgrade attempts on loopback', async (t) => {
  const server = createServer((_request, response) => { response.writeHead(404); response.end(); });
  server.on('upgrade', (request, socket) => {
    const port = server.address().port;
    acceptTestUpgrade(request, socket, `game.test:${port}`, `http://game.test:${port}`);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port, address } = server.address();
  assert.equal(address, '127.0.0.1');
  const allowedHost = `game.test:${port}`;
  const allowedOrigin = `http://${allowedHost}`;
  try {
    const cases = [
      ['exact host and origin', { hosts: [allowedHost], origins: [allowedOrigin] }, 101],
      ['wrong host', { hosts: [`evil.test:${port}`], origins: [allowedOrigin] }, 403],
      ['IP host is not implicitly permitted', { hosts: [`127.0.0.1:${port}`], origins: [allowedOrigin] }, 403],
      ['duplicate host headers', { hosts: [allowedHost, `evil.test:${port}`], origins: [allowedOrigin] }, 403],
      ['unapproved origin', { hosts: [allowedHost], origins: [`http://evil.test:${port}`] }, 403],
      ['absent origin', { hosts: [allowedHost], origins: [] }, 403],
      ['null origin', { hosts: [allowedHost], origins: ['null'] }, 403],
      ['duplicate origins', { hosts: [allowedHost], origins: [allowedOrigin, `http://evil.test:${port}`] }, 403],
      ['wrong scheme', { hosts: [allowedHost], origins: [`https://${allowedHost}`] }, 403],
      ['wrong route', { hosts: [allowedHost], origins: [allowedOrigin], path: '/game/../outside' }, 403],
    ];
    for (const [name, options, expected] of cases) {
      await t.test(name, async () => assert.equal(await probe(port, options), expected));
    }
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
