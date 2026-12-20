import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {matchMaker} from '@colyseus/core';
import {startHost} from './main.mjs';

test('a backward wall-clock jump preserves flight ticks, snapshots and Colyseus timers',{timeout:10_000},async t=>{
  const probe=createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const {port}=probe.address();
  await new Promise(resolve=>probe.close(resolve));
  const root=await mkdtemp(join(tmpdir(),'b5-room-clock-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await writeFile(join(root,'index.html'),'<p>fixture</p>');

  const origin='http://127.0.0.1:'+port;
  const originalWebSocket=globalThis.WebSocket;
  globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
  t.after(()=>{globalThis.WebSocket=originalWebSocket;});
  const {Client}=await import('@colyseus/sdk');

  // The default Colyseus clock captures Date.now when each Room is constructed.
  const originalNow=Date.now;
  let offset=0;
  t.mock.method(Date,'now',()=>originalNow()+offset);
  const {server}=await startHost({B5_PORT:String(port),B5_DIAG_LOG:'0',B5_PLAYTEST_LOG:'0'},root);
  let pilot,room,replay;
  try{
    const sdk=new Client(origin+'/game',{headers:{Origin:origin}});
    pilot=await sdk.joinOrCreate('epsilon',{name:'Cadence',loadoutId:'meridian-courier'});
    room=matchMaker.getLocalRoomById(pilot.roomId);
    // A replay has a room clock before its first seat joins and initializes the fixed step.
    const listing=await matchMaker.createRoom('campaign-replay',{});
    replay=matchMaker.getLocalRoomById(listing.roomId);

    const snapshotTicks=[];
    await new Promise(resolve=>pilot.onMessage('state',state=>{
      snapshotTicks.push(state.tick);
      resolve();
    }));
    const beforeJump=snapshotTicks.at(-1);
    let flightTimer=0,replayTimer=0;
    room.clock.setTimeout(()=>flightTimer++,120);
    replay.clock.setTimeout(()=>replayTimer++,120);
    offset=-1000;
    await delay(500);
    assert.ok(snapshotTicks.length>=3 && snapshotTicks.at(-1)>beforeJump+2,
      'the room must advance and deliver multiple new snapshots');
    assert.equal(flightTimer,1,'the active flight room timer must fire during the wall-clock offset');
    assert.equal(replayTimer,1,'the waiting replay room timer must fire during the wall-clock offset');
  }finally{
    offset=0;
    try{await pilot?.leave();}
    finally{await server.gracefullyShutdown(false);}
  }
  assert.equal(room.clock.running,false);
  assert.equal(replay.clock.running,false);
});
