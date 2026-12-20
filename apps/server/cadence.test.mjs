import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import {randomBytes} from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import test from 'node:test';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import { startHost } from './main.mjs';

function percentile(numbers, fraction) {
  const sorted = [...numbers].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(1));
}

test('flight time tracks wall time with four active pilots and 15 Hz snapshots', {timeout: 16000, skip: existsSync(fileURLToPath(new URL('../client/dist/index.html', import.meta.url))) ? false : 'needs a client build (apps/client/dist/index.html); run node scripts/play.mjs --build first'}, async t => {
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const db=process.env.B5_CADENCE_DATABASE_URL;
  if(db)assert.match(new URL(db).pathname,/^\/b5_test_/,'Use an isolated cadence test database.');
  const save=db?{B5_DEV_SAVE:'cadence-'+randomBytes(8).toString('hex'),B5_PILOT_DATABASE_URL:db}:{};
  const {server} = await startHost({B5_PORT:String(port),...save});
  const origin = `http://127.0.0.1:${port}`;
  const requireFromSdk = createRequire(import.meta.resolve('@colyseus/sdk'));
  const oldSocket = globalThis.WebSocket;
  globalThis.WebSocket = requireFromSdk('ws');
  const clients = [];
  const intervals = [];
  let pending;
  t.after(async () => {
    clearTimeout(pending);
    for (const id of intervals) clearInterval(id);
    for (const client of clients) await client.leave();
    await server.gracefullyShutdown(false);
    globalThis.WebSocket = oldSocket;
  });
  const {Client} = await import('@colyseus/sdk');
  for (let i = 0; i < 4; i++) {
    const sdk = new Client(origin+'/game', {headers:{Origin:origin}});
    let options={name:'Cadence '+i};
    if(db) {
      const ownerKey=randomBytes(32).toString('hex');
      const response=await fetch(origin+'/game/pilots/create',{method:'POST',
        headers:{Origin:origin,'Content-Type':'application/json'},
        body:JSON.stringify({...options,ownerKey,loadoutId:'meridian-courier'})});
      assert.equal(response.status,201);
      options={ownerKey,pilotId:(await response.json()).pilot.id};
    }
    const room = await sdk.joinOrCreate('epsilon',options);
    clients.push(room);
    room.onMessage('state', () => {});
    if (i > 0) {
      let seq = 0;
      intervals.push(setInterval(() => room.send('input',{
        seq:++seq, thrust:1, turn:0.5, kinetic:true, fire:true,
      }), 65));
    }
  }
  const observer = clients[0];
  const snapshotGaps = [], latency = [];
  let seq = 0, requested, sent, previous, first, last;
  let integratedMeters = 0;
  await new Promise(resolve => {
    observer.onMessage('state', state => {
      const pilot = state.pilots.find(p => p.id === observer.sessionId);
      if (!pilot) return;
      const now = performance.now();
      if (previous) {
        const elapsed = now - previous.time;
        snapshotGaps.push(elapsed);
        integratedMeters += elapsed / 1000 * (pilot.speed + previous.speed) / 2;
      } else first = pilot;
      previous = {time:now, speed:pilot.speed};
      last = pilot;
      if (sent !== undefined && pilot.power === requested) {
        latency.push(now - sent);
        sent = undefined;
      }
      if (latency.length >= 36) { resolve(); return; }
      if (sent === undefined && pending === undefined) {
        // Sample commands throughout the snapshot interval.
        pending = setTimeout(() => {
          pending = undefined;
          requested = requested === 'engines' ? 'weapons' : 'engines';
          sent = performance.now();
          observer.send('input', {seq:++seq, thrust:1, power:requested});
        }, seq * 11 % 65);
      }
    });
  });
  const worldTimeRatio = (last.z - first.z) / integratedMeters;
  t.diagnostic(JSON.stringify({
    persistence:db?'postgres':'memory',snapshotCount:snapshotGaps.length, snapshotP50Ms:percentile(snapshotGaps,.5),
    snapshotP95Ms:percentile(snapshotGaps,.95), commandP50Ms:percentile(latency,.5),
    commandP95Ms:percentile(latency,.95), distanceToRealTimeIntegral:Number(worldTimeRatio.toFixed(3)),
  }));
  // Allow scheduler jitter but catch the independent clock stealing most of each tick.
  assert.ok(worldTimeRatio > .78 && worldTimeRatio < 1.22, 'simulated flight diverged from elapsed time');
  assert.ok(percentile(snapshotGaps,.5) < 110, 'snapshot cadence fell below the flight target');
});
