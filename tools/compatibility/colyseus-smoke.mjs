// Isolated dependency spike. No authentication, gameplay, persistence or LAN server.
import { createServer } from 'node:http';
import { Server, Room } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client } from '@colyseus/sdk';
import assert from 'node:assert/strict';

class ProofRoom extends Room {
  onCreate() {
    this.onMessage('proof', (_client, message) => this.broadcast('proof', message));
  }
}

const http = createServer();
const server = new Server({ transport: new WebSocketTransport({ server: http }), greet: false, gracefullyShutdown: false });
server.define('proof', ProofRoom);
let first, second;
try {
  await server.listen(0, '127.0.0.1');
  const endpoint = `http://127.0.0.1:${http.address().port}`;
  first = await new Client(endpoint).joinOrCreate('proof');
  second = await new Client(endpoint).joinOrCreate('proof');
  assert.equal(first.roomId, second.roomId);
  assert.notEqual(first.sessionId, second.sessionId);
  first.onMessage('proof', () => {});
  const received = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for room message')), 5000);
    second.onMessage('proof', message => { clearTimeout(timer); resolve(message); });
  });
  first.send('proof', { value: 'two-client-proof' });
  assert.deepEqual(await received, { value: 'two-client-proof' });
  console.log('Colyseus smoke: two distinct sessions joined one room and exchanged a message.');
} finally {
  if (first) await first.leave();
  if (second) await second.leave();
  await server.gracefullyShutdown(false);
}
