// Temporary compatibility server; not a game server or an authenticated LAN deployment.
import { createServer } from 'node:http';
import { Server, Room } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';

class ProofRoom extends Room {
  onCreate() {
    this.onMessage('proof', (_client, message) => this.broadcast('proof', message));
  }
}
const http = createServer();
const server = new Server({
  transport: new WebSocketTransport({ server: http }),
  express: app => app.get('/health', (_request, response) => response.status(200).send('ready')),
  greet: false,
});
server.define('proof', ProofRoom);
await server.listen(2567, '127.0.0.1');
console.log('Compatibility room listening on 127.0.0.1:2567');
