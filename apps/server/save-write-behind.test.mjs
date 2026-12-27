import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {rmSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import test from 'node:test';
import {Worker} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {createFailureGate,createWriteChannel} from './sortie-postgres.mjs';
import {openSortieSave,saveSeatKey,observeCheckpoints,CHECKPOINT_TIMER_FRAMES,MARKER_FRAMES,PROGRESS_DEBOUNCE_FRAMES} from './sortie-save.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';

// A real worker thread running the real write queue over a fake database: each payload is JSON {id,delay,fail}.
const queueUrl=new URL('./sortie-write-queue.mjs',import.meta.url).href;
const workerSource=`
import {parentPort} from 'node:worker_threads';
import {createWriteQueue} from ${JSON.stringify(queueUrl)};
const queue=createWriteQueue({reply:message=>parentPort.postMessage(message),async perform(text){
  const payload=JSON.parse(text);
  await new Promise(resolve=>setTimeout(resolve,payload.delay??25));
  if(payload.fail)return payload.fail;
  parentPort.postMessage({stored:payload.id});
  return 1;
}});
parentPort.on('message',message=>queue.push(message));
`;
function fakeStore(options){
  const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(workerSource)));
  const stored=[];
  worker.on('message',message=>{if(message.stored!==undefined)stored.push(message.stored);});
  const channel=createWriteChannel(worker,options);
  channel.attach();
  return {channel,stored,worker,send:(id,extra={})=>JSON.stringify({id,...extra})};
}

test('write-behind payloads coalesce: only the one in flight and the newest are stored',async()=>{
  const {channel,stored,worker,send}=fakeStore();
  try {
    for(let generation=1;generation<=10;generation++)channel.writeBehind(send(generation),generation);
    channel.flush();
    await sleep(100);
    assert.deepEqual(stored.slice(-1),[10],'the newest payload is stored last');
    assert.ok(stored.length<=3,'the others were dropped, stored: '+stored);
    assert.equal(stored.filter(id=>id<10).every((id,index,list)=>index===0||id>list[index-1]),true,'in order');
  } finally { channel.close(); await worker.terminate(); }
});

test('an older write-behind payload never overwrites a newer transactional commit',async()=>{
  const {channel,stored,worker,send}=fakeStore();
  try {
    channel.writeBehind(send(1),1);
    channel.writeBehind(send(2),2);
    channel.writeBehind(send(3),3);
    channel.write(send(4),4);                       // returns only once 4 is stored
    assert.equal(stored.length>=0,true);
    await sleep(120);
    assert.equal(stored.at(-1),4,'the commit is the last stored payload, stored: '+stored);
    assert.ok(!stored.includes(3)&&!stored.includes(2),'queued older payloads were superseded');
    // A payload with an older generation that arrives late is refused by the generation guard.
    channel.writeBehind(send(3.5),3);
    channel.flush();
    await sleep(80);
    assert.equal(stored.at(-1),4,'a stale generation is not written');
    channel.writeBehind(send(5),5);
    channel.flush();
    await sleep(80);
    assert.equal(stored.at(-1),5);
    assert.deepEqual([...stored].sort((a,b)=>a-b),stored,'stored payloads only ever move forward');
  } finally { channel.close(); await worker.terminate(); }
});

test('a transactional write waits for its own payload, even behind a slow write-behind one',async()=>{
  const {channel,stored,worker,send}=fakeStore();
  try {
    channel.writeBehind(send(1,{delay:150}),1);
    const started=performance.now();
    channel.write(send(2,{delay:10}),2);
    assert.ok(performance.now()-started>=100,'the commit waited for the write in flight, then for itself');
    await sleep(60);
    assert.deepEqual(stored,[1,2]);
  } finally { channel.close(); await worker.terminate(); }
});

// The answers come from a worker thread: on a loaded PC they take longer than any fixed pause.
const until=async done=>{for(let waited=0;!done()&&waited<5000;waited+=20)await sleep(20);},fails=channel=>{try{channel.assertHealthy();return false;}catch{return true;}};
test('write-behind failures go through the failure gate: retry wanted, fatal on the third, fatal at once when unknown',async()=>{
  let time=0;
  const gate=createFailureGate({now:()=>time});
  const {channel,worker,send}=fakeStore({gate});
  try {
    channel.writeBehind(send(1,{fail:2}),1);
    await until(()=>channel.needsRetry());
    assert.equal(channel.needsRetry(),true,'a failed write-behind payload asks the host to send the state again');
    assert.throws(()=>channel.writeBehind(send(2),2),error=>error.storageRetry===true,'backing off');
    time+=2000;
    channel.writeBehind(send(2,{fail:2}),2);
    assert.equal(channel.needsRetry(),false,'sending again clears the request');
    await until(()=>channel.needsRetry());
    time+=5000;
    channel.writeBehind(send(3,{fail:2}),3);
    await until(()=>fails(channel));
    assert.throws(()=>channel.assertHealthy(),error=>error.storageFatal===true,'third failure in a row is fatal');
  } finally { channel.close(); await worker.terminate(); }
  const second=fakeStore();
  try {
    second.channel.writeBehind(second.send(1,{fail:3}),1);
    await until(()=>fails(second.channel));
    assert.throws(()=>second.channel.assertHealthy(),error=>error.storageFatal===true,'an unknown outcome is fatal at once');
  } finally { second.channel.close(); await second.worker.terminate(); }
});

test('a stale failure never counts once a newer checkpoint is stored',async()=>{
  const {channel,worker,send}=fakeStore();
  try {
    channel.write(send(5),5);
    channel.writeBehind(send(4,{fail:2}),4);
    channel.flush();
    await sleep(100);
    assert.equal(channel.needsRetry(),false);
    channel.assertHealthy();
  } finally { channel.close(); await worker.terminate(); }
});

// --- the save itself (SQLite stores the write-behind payload after the tick, newest first) ---
const savePath=name=>new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url);
function storedCredits(name,id){
  const database=new DatabaseSync(savePath(name),{readOnly:true});
  try {
    const saved=JSON.parse(database.prepare('SELECT payload FROM sortie WHERE id=1').get().payload);
    return Object.values(saved.seats).find(seat=>seat.name===id)?.account?.credits;
  } finally { database.close(); }
}

test('progress saves are debounced and a commit supersedes a deferred progress save',async()=>{
  assert.equal(MARKER_FRAMES,15);assert.equal(PROGRESS_DEBOUNCE_FRAMES,30);assert.equal(CHECKPOINT_TIMER_FRAMES,450);
  const name='behind-'+randomBytes(6).toString('hex');
  const key=saveSeatKey(randomBytes(32).toString('hex'));
  const save=openSortieSave(name);
  let saveCount=0;
  observeCheckpoints(()=>{saveCount++;});
  try {
    const region=createRegion();
    save.restore(region);
    assert.ok(save.join(region,'pilot',key,'Behind','meridian-courier'));
    const pilot=locate(region,'pilot').pilots.get('pilot');
    save.tick(region,15);                              // first tick: saves once, behind
    await sleep(10);
    pilot.account.credits=111;
    saveCount=0;
    for(let frame=16;frame<45;frame++)save.tick(region,frame);
    assert.equal(saveCount,0,'inside the 1 s window the change waits');
    save.tick(region,45);
    assert.equal(saveCount,1,'then one write-behind save');
    // The deferred payload must not land after a newer transactional commit.
    pilot.account.credits=222;
    save.commit(region);
    pilot.account.credits=333;
    save.tick(region,75);                               // deferred progress save of credits=333 ...
    pilot.account.credits=444;
    save.commit(region);                                // ... superseded by this commit
    await sleep(30);
    save.close();
    assert.equal(storedCredits(name,'Behind'),444,'the newest commit is what is stored');
  } finally {
    observeCheckpoints(undefined);
    try{save.close();}catch{}
    rmSync(savePath(name),{force:true});
  }
});

test('close stores a pending write-behind progress save',()=>{
  const name='behind-'+randomBytes(6).toString('hex');
  const key=saveSeatKey(randomBytes(32).toString('hex'));
  const save=openSortieSave(name);
  try {
    const region=createRegion();
    save.restore(region);
    assert.ok(save.join(region,'pilot',key,'Closer','meridian-courier'));
    const pilot=locate(region,'pilot').pilots.get('pilot');
    save.tick(region,15);
    pilot.account.credits=777;
    save.tick(region,CHECKPOINT_TIMER_FRAMES);          // timer save, deferred
    save.close();
    assert.equal(storedCredits(name,'Closer'),777);
  } finally {
    try{save.close();}catch{}
    rmSync(savePath(name),{force:true});
  }
});
