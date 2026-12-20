// Server tick stalls from save checkpoints (diag 2026-12-02): on the real host, a timer or progress checkpoint runs after that tick's
// snapshot has been sent, only on a snapshot frame, and never in a tick that already committed, so a tick serializes the campaign once.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {matchMaker} from '@colyseus/core';
import {startHost} from './main.mjs';
import {observeCheckpoints} from './sortie-save.mjs';
import {locate} from '../../packages/sim/regional.mjs';

const savePath=name=>new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('a write-behind checkpoint follows the snapshot send, on a snapshot frame, and never shares a tick with a commit',{timeout:30_000},async t=>{
  const probe=createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port,invite='test-flight-invite-5678';
  const root=mkdtempSync(join(tmpdir(),'b5-placement-')),diagDir=mkdtempSync(join(tmpdir(),'b5-placement-diag-'));
  const saveName='placement-'+randomBytes(6).toString('hex');
  t.after(()=>{rmSync(root,{recursive:true,force:true});rmSync(diagDir,{recursive:true,force:true});rmSync(savePath(saveName),{force:true});});
  writeFileSync(join(root,'index.html'),'<p>fixture</p>');
  const requireFromSdk=createRequire(import.meta.resolve('@colyseus/sdk'));
  const originalWebSocket=globalThis.WebSocket;
  globalThis.WebSocket=requireFromSdk('ws');
  t.after(()=>{globalThis.WebSocket=originalWebSocket;});
  const {Client}=await import('@colyseus/sdk');
  const {server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DEV_SAVE:saveName,B5_DIAG_DIR:diagDir},root);
  t.after(()=>server.gracefullyShutdown(false));
  const client=new Client(origin+'/game',{headers:{Origin:origin}});
  const pilot=await client.joinOrCreate('epsilon',{name:'Placed',invite,loadoutId:'meridian-courier',sortieKey:randomBytes(32).toString('hex')});
  pilot.onMessage('state',()=>{});
  t.after(()=>pilot.leave().catch(()=>{}));
  const room=matchMaker.getLocalRoomById(pilot.roomId);
  for(let wait=0;wait<50&&!locate(room.region,pilot.sessionId);wait++)await sleep(50);
  const world=locate(room.region,pilot.sessionId);
  assert.ok(world,'the pilot is in the region');
  const account=()=>world.pilots.get(pilot.sessionId)?.account ?? {};
  // Event order on the tick thread, keyed by the world's tick: snapshot sends and checkpoints (with their path).
  const events=[];
  const seat=room.clients[0],send=seat.send.bind(seat);
  seat.send=(type,...rest)=>{if(type==='state')events.push({kind:'send',tick:world.tick});return send(type,...rest);};
  observeCheckpoints((ms,phases)=>events.push({kind:phases?.path??'?',tick:world.tick,ms}));
  t.after(()=>observeCheckpoints(undefined));
  // Phase 1: the mission step commits in every tick while progress keeps changing. A write-behind checkpoint would be a second
  // serialization in the same tick, so none may run.
  const missionTick=room.missions.tick.bind(room.missions);
  let commitEveryTick=true;
  room.missions.tick=dt=>{missionTick(dt);if(commitEveryTick)room.replayCheckpoint();};
  const bump=setInterval(()=>{account().credits=(account().credits??0)+1;},50);
  t.after(()=>clearInterval(bump));
  await sleep(1500);
  const phase1=events.splice(0);
  assert.ok(phase1.filter(event=>event.kind==='commit').length>=20,'the commits ran');
  assert.equal(phase1.filter(event=>event.kind==='behind').length,0,'no write-behind checkpoint in a tick that committed');
  // Phase 2: no commits. Progress saves resume, each right after a snapshot send in the same tick.
  commitEveryTick=false;
  await sleep(2600);
  const phase2=events.splice(0);
  const behind=phase2.map((event,index)=>({event,index})).filter(({event})=>event.kind==='behind');
  assert.ok(behind.length>=2,'progress saves ran: '+behind.length);
  for(const {event,index} of behind){
    const sameTick=phase2.slice(0,index).filter(other=>other.tick===event.tick);
    assert.ok(sameTick.some(other=>other.kind==='send'),'the snapshot of tick '+event.tick+' was sent before its checkpoint');
    assert.equal(sameTick.filter(other=>other.kind!=='send').length,0,'one checkpoint in tick '+event.tick);
  }
});
