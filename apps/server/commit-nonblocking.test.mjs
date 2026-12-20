// Async commit (owner 2026-12-02): on the real host, a commit never makes the tick wait for the database. A stub database worker takes
// 500 ms per write; commits inside the tick must still return in a few ms, ticks keep their cadence, and the commits are confirmed later.
// A write that fails for certain is sent again and confirmed, without a rollback and without storage fatal.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {Worker} from 'node:worker_threads';
import {matchMaker} from '@colyseus/core';
import {startHost} from './main.mjs';
import {createWriteChannel} from './sortie-postgres.mjs';
import {locate} from '../../packages/sim/regional.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const queueUrl=new URL('./sortie-write-queue.mjs',import.meta.url).href;
// The real write queue over a fake database: every write takes `delay` ms; `failNext` makes the next writes fail for certain.
const workerSource=`
import {parentPort} from 'node:worker_threads';
import {createWriteQueue} from ${JSON.stringify(queueUrl)};
let delay=500,failNext=0;
const queue=createWriteQueue({reply:message=>parentPort.postMessage(message),async perform(){
  const fail=failNext>0;if(fail)failNext--;
  await new Promise(resolve=>setTimeout(resolve,delay));
  if(fail)return 2;
  parentPort.postMessage({stored:true});
  return 1;
}});
parentPort.on('message',message=>{if(message.kind==='mode'){delay=message.delay??delay;failNext=message.failNext??failNext;return;}queue.push(message);});
`;

export async function startStubHost(t,{delay=500}={}){
  const probe=createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port,invite='test-flight-invite-async';
  const root=mkdtempSync(join(tmpdir(),'b5-async-')),diagDir=mkdtempSync(join(tmpdir(),'b5-async-diag-'));
  t.after(()=>{rmSync(root,{recursive:true,force:true});rmSync(diagDir,{recursive:true,force:true});});
  writeFileSync(join(root,'index.html'),'<p>fixture</p>');
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(workerSource)));
  worker.postMessage({kind:'mode',delay});
  let stored=0;worker.on('message',message=>{if(message.stored)stored++;});
  const channel=createWriteChannel(worker);channel.attach();
  let save;
  const {server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DEV_SAVE:'async-'+randomBytes(4).toString('hex'),B5_DIAG_DIR:diagDir},root,{
    testStorage:saves=>(save=saves.openStorageCampaign('async',{write:channel.write,behind:channel,close:()=>{channel.flush();return channel.close();}})),
  });
  t.after(async()=>{await server.gracefullyShutdown(false).catch(()=>{});await worker.terminate();});
  const requireFromSdk=createRequire(import.meta.resolve('@colyseus/sdk'));
  const originalWebSocket=globalThis.WebSocket;
  globalThis.WebSocket=requireFromSdk('ws');
  t.after(()=>{globalThis.WebSocket=originalWebSocket;});
  const {Client}=await import('@colyseus/sdk');
  const join_=async(name,sortieKey=randomBytes(32).toString('hex'))=>{
    const client=new Client(origin+'/game',{headers:{Origin:origin}});
    const pilot=await client.joinOrCreate('epsilon',{name,invite,loadoutId:'meridian-courier',sortieKey});
    const states=[];pilot.onMessage('state',state=>states.push(state));
    const room=matchMaker.getLocalRoomById(pilot.roomId);
    for(let wait=0;wait<50&&!locate(room.region,pilot.sessionId);wait++)await sleep(20);
    return {pilot,room,states,sortieKey};
  };
  return {save:()=>save,channel,worker,stored:()=>stored,join:join_,mode:options=>worker.postMessage({kind:'mode',...options})};
}

test('a commit inside the tick returns at once while the database takes 500 ms, and is confirmed later',{timeout:30_000},async t=>{
  const host=await startStubHost(t);
  const {pilot,room}=await host.join('Async');
  t.after(()=>pilot.leave().catch(()=>{}));
  const save=host.save();
  // Commit in every tick for 1.5 s; time each commit call and the spacing of the ticks.
  const missionTick=room.missions.tick.bind(room.missions);
  const calls=[],ticks=[];let committing=true;
  room.missions.tick=dt=>{
    missionTick(dt);ticks.push(performance.now());
    if(!committing)return;
    const start=performance.now();room.replayCheckpoint();calls.push(performance.now()-start);
  };
  await sleep(1500);
  committing=false;
  const sawPending=save.commitPending;
  const worstCall=Math.max(...calls);
  const gaps=ticks.slice(1).map((at,index)=>at-ticks[index]);
  assert.ok(calls.length>=30,'commits ran in the tick: '+calls.length);
  assert.ok(worstCall<40,'a commit returns without waiting for the database (worst '+worstCall.toFixed(1)+' ms)');
  assert.ok(Math.max(...gaps)<200,'ticks keep their cadence (worst gap '+Math.max(...gaps).toFixed(0)+' ms; a blocking commit would be 500+)');
  assert.equal(sawPending,true,'the commits were still pending while the database worked');
  for(let wait=0;wait<60&&save.commitPending;wait++)await sleep(50);
  assert.equal(save.commitPending,false,'every commit is confirmed once the database catches up');
  assert.equal(room.region.storageFatal,undefined);
  await save.settled();
});

test('a commit whose write fails for certain is sent again and confirmed: no rollback, no storage fatal',{timeout:30_000},async t=>{
  const host=await startStubHost(t,{delay:30});
  const {pilot,room}=await host.join('Retry');
  t.after(()=>pilot.leave().catch(()=>{}));
  const save=host.save();
  await save.settled();
  const world=locate(room.region,pilot.sessionId),account=world.pilots.get(pilot.sessionId).account;
  await sleep(100);// nothing in flight
  host.mode({failNext:2});// two failures in a row (backoff 1 s, then 2 s); the third write succeeds
  account.credits=(account.credits??0)+250;
  const credits=account.credits;
  room.replayCheckpoint();
  const generation=save.committedGeneration;
  let settled=false;save.settled(generation).then(()=>{settled=true;});
  await sleep(300);
  assert.equal(settled,false,'the failed write did not confirm the commit');
  assert.equal(save.commitPending,true);
  for(let wait=0;wait<160&&!settled;wait++)await sleep(50);
  assert.equal(settled,true,'the commit is confirmed by the write sent after the backoff');
  assert.equal(account.credits,credits,'the action was never rewound');
  assert.equal(room.region.storageFatal,undefined);
});

test('a pilot who leaves while an action is pending: the leave carries it, and the rejoin shows it applied with no stale saving badge',{timeout:30_000},async t=>{
  const host=await startStubHost(t,{delay:30});
  const first=await host.join('Leaver');
  const save=host.save();
  await save.settled();
  const world=locate(first.room.region,first.pilot.sessionId),account=world.pilots.get(first.pilot.sessionId).account;
  host.mode({delay:1500});
  await sleep(100);// the slow database takes effect for the next write
  account.credits=(account.credits??0)+375;
  const credits=account.credits;
  first.room.replayCheckpoint();// a committed action, pending while the database works
  for(let wait=0;wait<40&&!first.states.some(state=>state.saving===true);wait++)await sleep(50);
  assert.ok(first.states.some(state=>state.saving===true),'the player saw the action as saving while it waited past 500 ms');
  await first.pilot.leave();
  assert.equal(save.commitPending,true,'left before the confirmation');
  await save.settled();// the leave checkpoint holds the action; it is confirmed like any commit
  host.mode({delay:30});
  const back=await host.join('Leaver',first.sortieKey);
  t.after(()=>back.pilot.leave().catch(()=>{}));
  for(let wait=0;wait<40&&back.states.length<3;wait++)await sleep(50);
  assert.ok(back.states.length>=3,'snapshots arrive after the rejoin');
  const own=back.states.at(-1).pilots?.find(pilot=>pilot.account);
  assert.equal(own?.account.credits,credits,'the rejoined pilot has the action applied');
  assert.equal(back.states.some(state=>state.saving===true),false,'no stale saving badge after the rejoin');
  assert.equal(back.room.region.storageFatal,undefined);
});
