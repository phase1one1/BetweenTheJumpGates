import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {matchMaker} from '@colyseus/core';
import { startHost } from './main.mjs';

test('the same host serves the client and a shared flight room with recoverable seats', { timeout: 15_000 }, async (t) => {
  const portProbe = createServer().listen(0, '127.0.0.1');
  await once(portProbe, 'listening');
  const port = portProbe.address().port;
  await new Promise((resolve) => portProbe.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const invite = 'test-flight-invite';
  const root = await mkdtemp(join(tmpdir(), 'epsilon-host-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, 'index.html'), '<p>Flight fixture</p>');

  const requireFromSdk = createRequire(import.meta.resolve('@colyseus/sdk'));
  const originalWebSocket = globalThis.WebSocket;
  const WebSocket = requireFromSdk('ws');
  globalThis.WebSocket = WebSocket;
  t.after(() => { globalThis.WebSocket = originalWebSocket; });
  const { Client } = await import('@colyseus/sdk');
  const { server } = await startHost({ B5_PORT: String(port), B5_PUBLIC_ORIGIN: origin, B5_INVITE: invite }, root);
  t.after(() => server.gracefullyShutdown(false));

  assert.equal(await (await fetch(origin)).text(), '<p>Flight fixture</p>');
  assert.equal((await fetch(`${origin}/game/health`)).status, 200);
  const joinUrl = `${origin}/game/matchmake/joinOrCreate/epsilon`;
  const joinRequest = { method: 'POST', body: JSON.stringify({ invite }), headers: { 'Content-Type': 'application/json' } };
  assert.equal((await fetch(joinUrl, joinRequest)).status, 403);
  assert.equal((await fetch(joinUrl, { ...joinRequest, headers: { ...joinRequest.headers, Origin: 'http://wrong.test' } })).status, 403);

  const pending = await (await fetch(joinUrl, { ...joinRequest, headers: { ...joinRequest.headers, Origin: origin } })).json();
  const beforeJoin = new WebSocket(`${origin.replace('http:', 'ws:')}/game/${pending.processId}/${pending.roomId}?sessionId=${pending.sessionId}`, { origin });
  await once(beforeJoin, 'message');
  beforeJoin.terminate();
  await once(beforeJoin, 'close');

  const socketUrls = [];
  const connect = () => new Client(`${origin}/game`, { headers: { Origin: origin }, urlBuilder(url) {
    if (url.protocol === 'ws:') socketUrls.push(url);
    return url.href;
  } });
  await assert.rejects(connect().joinOrCreate('epsilon', { invite: 'incorrect-invite' }), /onAuth failed/);
  // The server sends the offer list on change only and the client keeps the last one (mission-engine.mjs project, client main.js).
  // Do the same here, before any other handler, so a packet that arrives late or after the first one still has its offers.
  const keepOffers = (room) => { let last; room.onMessage('state', (state) => { if (!state.missionSystem) return; if (state.missionSystem.offers) last = state.missionSystem.offers; else state.missionSystem.offers = last ?? []; }); };
  const hostPilot = await connect().joinOrCreate('epsilon', { name: 'Host', invite });
  keepOffers(hostPilot);
  const guestPilot = await connect().joinOrCreate('epsilon', { name: 'Guest', invite });
  keepOffers(guestPilot);
  const guestIntel=[];
  guestPilot.onMessage('state',state=>{if(state.portIntel)guestIntel.push(state.portIntel);});
  assert.equal(hostPilot.roomId, guestPilot.roomId);
  assert.notEqual(hostPilot.sessionId, guestPilot.sessionId);
  assert.equal(socketUrls.length, 2);
  for (const socket of socketUrls) {
    assert.equal(socket.host, new URL(origin).host);
    assert.match(socket.pathname, /^\/game\/[\w-]+\/[\w-]+$/);
  }
  const crossOrigin = new WebSocket(socketUrls[0], { origin: 'http://wrong.test' });
  const [denial] = await once(crossOrigin, 'error');
  assert.match(denial.message, /Unexpected server response: 403/);

  const next = (room, condition) => new Promise((resolve, reject) => {
    const unregister = room.onMessage('state', (state) => {
      if (condition(state)) {
        clearTimeout(timer);
        unregister();
        resolve(state);
      }
    });
    const timer = setTimeout(() => {
      unregister();
      reject(new Error('Timed out waiting for authoritative flight state'));
    }, 3000);
  });
  guestPilot.send('jumpRequest',{destination:'zhadum'});
  const rejected=await next(guestPilot,state=>state.jumpMessage?.includes('No authorised gate route'));
  assert.ok(rejected.missionSystem.offers.some(row=>row.id==='ch1-firing-line'&&row.kind==='campaign'));
  assert.equal(rejected.missionSystem.year,2258);
  assert.equal(rejected.year,2258);
  assert.equal(rejected.missionJournal,undefined);
  assert.equal(rejected.spine,undefined);
  assert.equal(rejected.systemId,'epsilon');
  assert.deepEqual(rejected.routes.map(route=>route.destination),['new_harbor','vesari_gate','copper_exchange']);
  assert.equal(rejected.jump,null);
  assert.equal(rejected.party.length,2);
  assert.equal(rejected.pilots.find(ship=>ship.id===hostPilot.sessionId).account,undefined);
  const guest = (state) => state.pilots.find((pilot) => pilot.id === guestPilot.sessionId);
  const initial = guest(await next(hostPilot, (state) => state.pilots.length === 2));
  let heldSeq=0;const hold=setInterval(()=>guestPilot.send('input',{seq:++heldSeq,thrust:1,kinetic:true}),100);hold.unref?.();
  // Release C (70a7926) raised the coilgun charge to 0.7 s, longer than the 0.4 s input timeout, so the trigger must be held by resending.
  guestPilot.send('input',{seq:++heldSeq,thrust:1,kinetic:true});
  try{await next(guestPilot,state=>guest(state)?.chargeProgress===1);}finally{clearInterval(hold);}
  guestPilot.send('input', { seq: heldSeq+1, thrust: 1, kinetic: false });
  const moved = guest(await next(hostPilot, (state) => guest(state)?.z > initial.z && guest(state)?.ammo < initial.ammo));
  assert.deepEqual(guestIntel,[[]]);
  const reconnected = new Promise((resolve) => guestPilot.onReconnect(resolve));
  guestPilot.reconnection.minUptime = 0;
  guestPilot.connection.transport.ws.terminate();
  await reconnected;
  const resumed = guest(await next(guestPilot, (state) => state.pilots.length === 2));
  assert.ok(resumed.z >= moved.z);
  assert.deepEqual(guestIntel,[[],[]]);
  assert.equal(resumed.ammo, moved.ammo);
  const world=matchMaker.getLocalRoomById(hostPilot.roomId).region.get('epsilon');
  const captain=world.pilots.get(hostPilot.sessionId);
  Object.assign(captain,{docked:true,portId:'station'});
  const board=await next(hostPilot,state=>state.missionSystem.offers.some(row=>row.id==='ch1-firing-line'));
  hostPilot.send('missionOrder',{action:'accept',missionId:'ch1-firing-line',offerRevision:board.missionSystem.worldRevision});
  const offered=await next(guestPilot,state=>state.missionSystem.activeRuns.some(row=>row.missionId==='ch1-firing-line'));
  const card=offered.missionSystem.activeRuns.find(row=>row.missionId==='ch1-firing-line'),runId=card.runId;
  assert.equal(card.joined,true,'every connected pilot auto-joins a shared mission');
  const joined=await next(guestPilot,state=>state.missionSystem.active?.joined===true);
  assert.equal(joined.missionSystem.active.members.length,2);
  guestPilot.send('missionOrder',{action:'choose',runId,choiceId:'carry',runRevision:joined.missionSystem.active.revision});
  const delivery=await next(guestPilot,state=>state.missionSystem.active?.siteId==='harbor');
  assert.equal(delivery.missionSystem.active.systemId,'new_harbor');
  assert.equal(captain.account.missionCargo.id,'berth-governor');
  assert.equal(delivery.missionSystem.active.members.length,2);
  await hostPilot.leave();
  await next(guestPilot,state=>state.missionSystem.active?.members.filter(member=>member.online).length===1);
  const solo=await next(guestPilot,state=>state.missionSystem.active?.members.filter(member=>member.online).length===1);
  guestPilot.send('missionOrder',{action:'abandon',runId,runRevision:solo.missionSystem.active.revision});
  const ended=await next(guestPilot,state=>state.missionSystem.active?.status==='failure'&&state.missionSystem.history.some(entry=>entry.id===runId));
  assert.equal(ended.missionSystem.history.find(entry=>entry.id===runId).status,'failure');
  await guestPilot.leave();

});
