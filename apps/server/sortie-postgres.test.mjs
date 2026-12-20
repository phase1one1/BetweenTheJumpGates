import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import pg from 'pg';
import { createRegion, locate } from '../../packages/sim/regional.mjs';
import { serviceOrder } from '../../packages/sim/port-services.mjs';
import { openPilotCampaign, openSortieSave, saveSeatKey } from './sortie-save.mjs';

const connectionString = process.env.DATABASE_URL;
const enabled = process.env.B5_RUN_PILOT_TESTS === '1';
const fit = 'meridian-courier';
const randomKey = () => randomBytes(32).toString('hex');

test('PostgreSQL preserves an explicitly claimed legacy campaign and isolated owner rosters', {skip:!enabled}, async t=>{
  assert.ok(connectionString,'Set DATABASE_URL to run the pilot integration test.');
  const db = new pg.Client({connectionString});
  await db.connect();
  const name = 'pilot-test-'+randomBytes(10).toString('hex');
  const directory = new URL('../../.toolchain/dev-sessions/',import.meta.url);
  const sqlite = new URL('sortie-'+name+'.sqlite',directory);
  const backups = async ()=>(await readdir(directory)).filter(file=>file.startsWith('sortie-'+name+'.sqlite.pre-postgres-'));
  let save = openSortieSave(name);
  t.after(async ()=>{
    await save.close();
    try { await db.query('DELETE FROM b5_lan_sortie WHERE campaign=$1',[name]); }
    finally { await db.end(); }
    await Promise.all([sqlite,...(await backups()).map(file=>new URL(file,directory))].map(file=>unlink(file)));
  });

  const legacyKey = randomKey();
  const originalSeat = saveSeatKey(legacyKey);
  const ownerKey = randomKey(), friendKey = randomKey();
  const owner = saveSeatKey(ownerKey);
  const friend = saveSeatKey(friendKey);
  let region = createRegion();
  save.restore(region);
  assert.ok(save.join(region,'legacy',originalSeat,'Legacy Pilot',fit));
  const previous = locate(region,'legacy').pilots.get('legacy');
  Object.assign(previous,{docked:true,portId:'station',hull:42});
  previous.account.credits = 800;
  serviceOrder(previous,{id:1,action:'buyFleetHull',hullId:'frontier'});
  previous.account.completedFixtureQuest = 'filed';
  region.get('epsilon').objective.choice = 'rescue';
  save.leave(region,'legacy');
  save.close();

  const sourceBytes = await readFile(sqlite);
  await assert.rejects(openPilotCampaign(name,connectionString,false),/explicit SQLite import/);
  save = await openPilotCampaign(name,connectionString,true);
  await assert.rejects(openPilotCampaign(name,connectionString,true),/already open/);
  region = createRegion();
  save.restore(region);
  assert.equal(region.get('epsilon').objective.choice,'rescue');
  assert.equal((await backups()).length,1);
  assert.deepEqual(await readFile(sqlite),sourceBytes);
  assert.deepEqual(save.roster.list(owner,legacyKey),{pilots:[],legacyAvailable:true});
  assert.equal(save.roster.claim(friend,randomKey()),null);
  const legacy = save.roster.claim(owner,legacyKey);
  assert.equal(legacy.name,'Legacy Pilot');
  assert.equal(legacy.portId,'station');
  assert.equal(save.roster.claim(owner,legacyKey).id,legacy.id);
  assert.equal(save.roster.claim(friend,legacyKey),null);
  assert.equal(save.roster.authorize(friend,legacy.id),null);
  const alternate = save.roster.create(owner,'Alternate',fit);
  const wingmate = save.roster.create(friend,'Alternate',fit);
  assert.equal(save.roster.create(owner,'alternate',fit),null);
  assert.equal(save.roster.list(owner).pilots.length,2);
  assert.deepEqual(save.roster.list(friend).pilots.map(pilot=>pilot.id),[wingmate.id]);

  const deviceKey = randomKey(), device = saveSeatKey(deviceKey);
  const admitted = Date.now();
  save.roster.updateMembership(device,'remember',admitted);
  assert.equal(save.roster.remembersHost(device,admitted),false);
  const hostDevice = saveSeatKey(randomKey());
  save.roster.updateMembership(hostDevice,'rememberHost',admitted);
  assert.equal(save.roster.remembersHost(hostDevice,admitted),true);
  assert.equal(save.roster.remembersHost(hostDevice,admitted+30*86400000),false);
  assert.equal(save.roster.remembers(device,admitted + 30*86400000),false);
  const resume = (id,rosterOwner,pilotId)=>{
    const {seatKey,name:pilotName,loadoutId} = save.roster.authorize(rosterOwner,pilotId);
    return save.join(region,id,seatKey,pilotName,loadoutId);
  };
  assert.ok(resume('owner-live',owner,legacy.id));
  assert.equal(resume('duplicate',owner,legacy.id),false);
  assert.ok(resume('friend-live',friend,wingmate.id));
  const imported = locate(region,'owner-live').pilots.get('owner-live');
  assert.equal(imported.account.credits,previous.account.credits);
  assert.deepEqual(imported.account.parkedShips,previous.account.parkedShips);
  assert.equal(imported.account.completedFixtureQuest,'filed');
  assert.equal(imported.hull,42);
  imported.account.credits += 17;
  save.leave(region,'owner-live');
  assert.ok(resume('alternate-live',owner,alternate.id));
  save.leave(region,'alternate-live');
  save.leave(region,'friend-live');
  await save.close();

  save = await openPilotCampaign(name,connectionString,true);
  region = createRegion();
  save.restore(region);
  assert.equal((await backups()).length,1);
  assert.deepEqual(await readFile(sqlite),sourceBytes);
  assert.ok(save.roster.remembers(device));
  assert.ok(save.roster.remembersHost(hostDevice));
  assert.ok(resume('owner-returned',owner,legacy.id));
  assert.ok(resume('friend-returned',friend,wingmate.id));
  assert.equal(locate(region,'owner-returned').pilots.get('owner-returned').account.credits,previous.account.credits+17);
  assert.equal(region.get('epsilon').objective.choice,'rescue');
  await save.close();

  const root = await mkdtemp(join(tmpdir(),'pilot-host-test-'));
  const index = join(root,'index.html');
  await writeFile(index,'<p>Flight fixture</p>');
  t.after(async()=>{await unlink(index);await rmdir(root);});
  const probe = createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port = probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const origin = 'http://127.0.0.1:'+port;
  const invite = 'pilot-roster-local-test';
  const { startHost } = await import('./main.mjs');
  const { server } = await startHost({
    B5_PILOT_DATABASE_URL:connectionString,B5_DEV_SAVE:name,B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_HOST_KEY:'local-test-private-host-key',
  },root);
  try {
    const roster = await (await fetch(origin+'/game/sortie')).json();
    assert.deepEqual(roster,{saved:true,pilotRoster:true});
    const request = (route,body,requestOrigin=origin)=>fetch(origin+'/game/pilots/'+route,{
      method:'POST',headers:{origin:requestOrigin,'content-type':'application/json'},
      body:JSON.stringify({invite,ownerKey,...body}),
    });
    assert.equal((await request('list',{},'http://wrong.test')).status,403);
    assert.equal((await request('list',{invite:'wrong'})).status,403);
    assert.equal((await request('list',{deviceKey,invite:''})).status,200);
    assert.equal((await request('list',{deviceKey:randomKey(),invite:''})).status,403);
    assert.equal((await request('clear-memberships',{deviceKey})).status,403);
    assert.equal((await (await request('list',{deviceKey,hostKey:'incorrect-private-host-key',rememberedHost:true})).json()).rememberedHost,undefined);
    assert.equal((await (await request('list',{deviceKey,hostKey:'local-test-private-host-key'})).json()).rememberedHost,true);
    const list = await (await request('list')).json();
    assert.deepEqual(list.pilots.map(pilot=>pilot.id).sort(),[legacy.id,alternate.id].sort());
    const created = await request('create',{name:'Via HTTP',loadoutId:fit});
    assert.equal(created.status,201);
    assert.equal((await created.json()).pilot.name,'Via HTTP');
    assert.equal((await request('claim',{ownerKey:friendKey,sortieKey:legacyKey})).status,403);

    const originalWebSocket = globalThis.WebSocket;
    globalThis.WebSocket = createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
    try {
      const { Client } = await import('@colyseus/sdk');
      const connect = () => new Client(origin+'/game',{headers:{Origin:origin}});
      await assert.rejects(connect().joinOrCreate('epsilon',{invite,ownerKey:friendKey,pilotId:legacy.id}),/Choose a pilot/);
      const room = await connect().joinOrCreate('epsilon',{deviceKey,ownerKey,pilotId:legacy.id});
      room.onMessage('state',()=>{});
      try {
        await assert.rejects(connect().joinOrCreate('epsilon',{invite,ownerKey,pilotId:legacy.id}),/already has an active seat/);
      } finally {
        await room.leave();
        assert.equal((await request('forget',{deviceKey,invite:''})).status,200);
        assert.equal((await request('list',{deviceKey,invite:''})).status,403);
        await assert.rejects(connect().joinOrCreate('epsilon',{deviceKey,ownerKey,pilotId:legacy.id}));
        assert.equal((await request('list',{deviceKey})).status,200);
        assert.equal((await request('clear-memberships',{deviceKey})).status,403);
        await request('list',{deviceKey,hostKey:'local-test-private-host-key'});
        assert.equal((await request('clear-memberships',{deviceKey})).status,200);
        assert.equal((await request('clear-memberships',{deviceKey})).status,403);
      }
    } finally {
      globalThis.WebSocket = originalWebSocket;
    }
  } finally {
    await server.gracefullyShutdown(false);
  }
});

test('PostgreSQL write-behind: progress is stored in the background and a commit is never overwritten by an older payload',{skip:!enabled},async()=>{
  assert.ok(connectionString,'Set DATABASE_URL to run the pilot integration test.');
  const db = new pg.Client({connectionString});
  await db.connect();
  const name = 'pilot-test-'+randomBytes(10).toString('hex');
  const storedCredits = async()=>{
    const {rows} = await db.query('SELECT payload FROM b5_lan_sortie WHERE campaign=$1',[name]);
    return Object.values(rows[0]?.payload.seats ?? {}).find(seat=>seat.name==='Behind')?.account.credits;
  };
  let save;
  try {
    save = await openPilotCampaign(name,connectionString,false);
    const region = createRegion();
    save.restore(region);
    assert.ok(save.join(region,'behind-pilot',saveSeatKey(randomKey()),'Behind',fit));
    const pilot = locate(region,'behind-pilot').pilots.get('behind-pilot');
    pilot.account.credits = 1111;
    save.tick(region,450);                                   // timer checkpoint, written behind
    for (let wait = 0; wait < 50 && await storedCredits() !== 1111; wait++) await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(await storedCredits(),1111,'the write-behind checkpoint reaches the database');
    pilot.account.credits = 2222;
    save.tick(region,900);                                   // write-behind of 2222 ...
    pilot.account.credits = 3333;
    save.commit(region);                                     // ... then a transactional commit of 3333; returns at once (async commit)
    assert.equal(save.commitPending,true,'the commit is pending until the database confirms it');
    await save.settled();                                    // confirmed once a stored generation reaches it
    assert.equal(save.commitPending,false);
    assert.equal(await storedCredits(),3333);
    await new Promise(resolve=>setTimeout(resolve,300));
    assert.equal(await storedCredits(),3333,'the older payload did not land afterwards');
    pilot.account.credits = 4444;
    save.tick(region,1350);
    await save.close();                                       // close drains the write-behind queue
    save = undefined;
    assert.equal(await storedCredits(),4444);
  } finally {
    await save?.close();
    try { await db.query('DELETE FROM b5_lan_sortie WHERE campaign=$1',[name]); await db.query('DELETE FROM b5_lan_sortie_backup WHERE campaign=$1',[name]); }
    finally { await db.end(); }
  }
});
