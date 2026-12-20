import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {matchMaker} from '@colyseus/core';
import {startHost,createRateLimiter} from './main.mjs';
import {openSortieSave,openMemoryPilotCampaign,observeCheckpoints,saveSeatKey,sanitizeSeat,MAX_PILOTS_PER_OWNER,MAX_PILOTS_PER_CAMPAIGN,MAX_SANE_COUNTER} from './sortie-save.mjs';
import {createFailureGate,FATAL_AFTER_FAILURES} from './sortie-postgres.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';

const savePath=name=>new URL('../../.toolchain/dev-sessions/sortie-'+name+'.sqlite',import.meta.url);
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('SRV-2: failed writes retry with backoff and become fatal on the third in a row',()=>{
  let time=1000;
  const gate=createFailureGate({now:()=>time});
  gate.check();
  assert.throws(()=>gate.failed(),error=>error.storageRetry===true&&!error.storageFatal);
  assert.throws(()=>gate.check(),{storageRetry:true},'refused while backing off, without touching the database');
  time+=1000;gate.check();
  assert.throws(()=>gate.failed(),error=>error.storageRetry===true);
  time+=1999;assert.throws(()=>gate.check(),{storageRetry:true});
  time+=1;gate.check();
  gate.saved();
  assert.equal(gate.failures,0);
  for(let n=1;n<FATAL_AFTER_FAILURES;n++){assert.throws(()=>gate.failed(),{storageRetry:true});time+=20000;}
  assert.throws(()=>gate.failed(),{storageFatal:true});
});

test('SRV-3: non-finite stored numbers fall back to defaults and absurd counters reset',()=>{
  const seat={name:'A',x:null,y:5,z:6,yaw:1,hull:null,shield:40,armor:Number.NaN,capacitor:null,docked:true,portId:'station',
    ammo:{rail:null,missile:4},mountAmmo:null,account:{credits:null,ore:Number.POSITIVE_INFINITY,crates:Number.NaN,lastOrder:1e15,tradeSeq:7}};
  sanitizeSeat(seat);
  for(const field of ['x','y','z','yaw','docked','portId'])assert.equal(Object.hasOwn(seat,field),false,field+' dropped with a bad position');
  for(const field of ['hull','armor','capacitor','mountAmmo'])assert.equal(Object.hasOwn(seat,field),false,field);
  assert.equal(seat.shield,40);
  assert.deepEqual(seat.ammo,{missile:4});
  assert.deepEqual(seat.account,{credits:0,ore:0,crates:0,lastOrder:0,tradeSeq:7});
  assert.ok(MAX_SANE_COUNTER>=1e6);
});

test('SRV-3/SRV-6: a stored seat with null numbers loads with default ship values; SQLite keeps 6 rotating backups',()=>{
  const name='stability-'+randomBytes(6).toString('hex');
  const key=saveSeatKey(randomBytes(32).toString('hex'));
  let save=openSortieSave(name);
  try {
    const region=createRegion();
    assert.ok(save.join(region,'p1',key,'Pilot','meridian-courier'));
    save.leave(region,'p1');
    save.close();
    // Corrupt the stored checkpoint the way JSON.stringify does for NaN, and add an absurd order id.
    let db=new DatabaseSync(savePath(name));
    const payload=JSON.parse(db.prepare('SELECT payload FROM sortie WHERE id=1').get().payload);
    Object.assign(payload.seats[key],{hull:null,shield:null,x:null,capacitor:null});
    payload.seats[key].account.lastOrder=9e15;
    db.prepare('UPDATE sortie SET payload=? WHERE id=1').run(JSON.stringify(payload));
    db.close();
    for(let n=0;n<8;n++){save=openSortieSave(name);save.close();}
    save=openSortieSave(name);
    const region2=createRegion();save.restore(region2);
    assert.ok(save.join(region2,'p2',key,'Pilot','meridian-courier'));
    const pilot=locate(region2,'p2').pilots.get('p2');
    for(const field of ['hull','shield','capacitor','x'])assert.ok(Number.isFinite(pilot[field]),field+' is finite');
    assert.ok(pilot.hull>0);
    assert.equal(pilot.account.lastOrder,0);
    save.close();
    db=new DatabaseSync(savePath(name),{readOnly:true});
    // Each open copies the stored checkpoint at most once per 10 minutes per host run; here 10 opens made 10 copies, 6 are kept.
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sortie_backup').get().n,6);
    assert.ok(JSON.parse(db.prepare('SELECT payload FROM sortie_backup ORDER BY id DESC LIMIT 1').get().payload).seats[key]);
    db.close();
  } finally {
    try{save.close();}catch{}
    rmSync(savePath(name),{force:true});
  }
});

test('SRV-7: pilot caps, no full checkpoint for a plain remember, and a failed tick save is retried slowly',()=>{
  let writes=0;
  const save=openMemoryPilotCampaign('caps',undefined,()=>{writes++;});
  const region=createRegion();save.restore(region);
  const owner=saveSeatKey(randomBytes(32).toString('hex'));
  for(let n=0;n<MAX_PILOTS_PER_OWNER;n++)assert.ok(save.roster.create(owner,'Pilot '+n,'meridian-courier').id);
  assert.deepEqual(save.roster.create(owner,'One too many','meridian-courier'),{limit:'owner'});
  assert.equal(save.roster.list(owner).pilots.length,MAX_PILOTS_PER_OWNER);
  for(let n=MAX_PILOTS_PER_OWNER;n<MAX_PILOTS_PER_CAMPAIGN;n+=MAX_PILOTS_PER_OWNER){
    const other=saveSeatKey(randomBytes(32).toString('hex'));
    for(let k=0;k<MAX_PILOTS_PER_OWNER&&n+k<MAX_PILOTS_PER_CAMPAIGN;k++)assert.ok(save.roster.create(other,'Other '+n+'-'+k,'meridian-courier').id);
  }
  const late=saveSeatKey(randomBytes(32).toString('hex'));
  assert.deepEqual(save.roster.create(late,'Late','meridian-courier'),{limit:'campaign'});
  // A plain remember writes nothing at once; the write follows within a couple of seconds, and forget still writes at once.
  const before=writes;
  save.roster.updateMembership('seat:device','remember');
  assert.equal(writes,before,'no full checkpoint for a plain remember');
  assert.equal(save.roster.remembers('seat:device'),true);
  save.close();
  assert.equal(writes,before+1,'closing the save flushes the remembered device');
  assert.equal(MAX_PILOTS_PER_OWNER,12);
  assert.equal(MAX_PILOTS_PER_CAMPAIGN,64);
});

test('SRV-2: a failing checkpoint from the tick is retried every 5 seconds, not every tick',()=>{
  const name='stability-'+randomBytes(6).toString('hex');
  const key=saveSeatKey(randomBytes(32).toString('hex'));
  const save=openSortieSave(name);
  let count=0;
  observeCheckpoints(()=>{count++;});
  try {
    const region=createRegion();
    assert.ok(save.join(region,'p',key,'Pilot','meridian-courier'));
    region.missionGraph={...region.missionGraph,poison:1n};// JSON.stringify throws on a BigInt
    count=0;
    assert.throws(()=>save.tick(region,1000));
    assert.equal(count,1);
    for(let frame=1001;frame<1150;frame++)save.tick(region,frame);
    assert.equal(count,1,'no further attempt during the 5 second backoff');
    assert.throws(()=>save.tick(region,1150));
    assert.equal(count,2);
  } finally {
    observeCheckpoints(undefined);
    try{save.close();}catch{}
    rmSync(savePath(name),{force:true});
  }
});

test('SRV-7: the request limiter allows N per window and then refuses until the window passes',()=>{
  let time=0;
  const allow=createRateLimiter(3,1000,()=>time);
  assert.deepEqual([allow('a'),allow('a'),allow('a'),allow('a')],[true,true,true,false]);
  assert.equal(allow('b'),true,'other keys are independent');
  time=1000;
  assert.equal(allow('a'),true);
});

test('SRV-1/SRV-4: a throwing tick step does not stop the room, and a failed save on leave does not leave a ghost ship',{timeout:30_000},async t=>{
  const probe=createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin='http://127.0.0.1:'+port,invite='test-flight-invite-1234';
  const root=mkdtempSync(join(tmpdir(),'b5-stability-')),diagDir=mkdtempSync(join(tmpdir(),'b5-stability-diag-'));
  const saveName='stability-'+randomBytes(6).toString('hex');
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
  const pilot=await client.joinOrCreate('epsilon',{name:'Stable',invite,loadoutId:'meridian-courier',sortieKey:randomBytes(32).toString('hex')});
  pilot.onMessage('state',()=>{});
  const room=matchMaker.getLocalRoomById(pilot.roomId);
  const world=room.region.get('epsilon');
  // Every unguarded tick step throws on every tick; the save also fails (a BigInt cannot be serialised).
  room.exchange.tick=()=>{throw new Error('exchange.tick boom');};
  room.tradeRequests.tick=()=>{throw new Error('tradeRequests.tick boom');};
  room.exchange.expire=()=>{throw new Error('exchange.expire boom');};
  room.region.missionGraph={...room.region.missionGraph,poison:1n};
  world.pilots.get(pilot.sessionId).account.credits+=1;// a progress change makes the save tick checkpoint at once
  const before=world.tick;
  await sleep(1500);// expire runs once a second
  assert.ok(world.tick>before+3,'the region keeps ticking');
  await room.diagLog.flush();
  const log=readFileSync(room.diagLog.file,'utf8');
  for(const where of ['exchange.tick','tradeRequests.tick','exchange.expire','save.tick'])assert.ok(log.includes('"where":"'+where+'"'),where+' was logged');
  assert.ok(world.pilots.has(pilot.sessionId));
  const id=pilot.sessionId;
  await pilot.leave();
  await sleep(300);
  assert.equal(world.pilots.has(id),false,'the pilot is removed even though the leave checkpoint threw');
  assert.equal(existsSync(room.diagLog.file),true);
});
