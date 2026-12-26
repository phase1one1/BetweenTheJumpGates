// The playtest saves (playtest-save.mjs) as the owner uses them: made as a file, opened by the real server, taken over by one player through the
// real roster requests, and the mission on offer at the berth where that pilot stands.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {matchMaker} from '@colyseus/core';
import {startHost} from '../../apps/server/main.mjs';
import {migrations} from '../../apps/server/save-migrations.mjs';
import {openMemoryPilotCampaign,saveFormatVersion,saveSeatKey} from '../../apps/server/sortie-save.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {offerOf} from '../../packages/sim/mission-offers.mjs';
import {missionSystemView} from '../../packages/sim/mission-system.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {findMission,firstStep,newSaveFile,playtestSave,writeSave} from './playtest-save.mjs';

const folder=mkdtempSync(join(tmpdir(),'b5-playtest-save-'));
test.after(()=>rmSync(folder,{recursive:true,force:true}));
const key=()=>randomBytes(32).toString('hex');
const stored=file=>{const database=new DatabaseSync(file,{readOnly:true});try{return JSON.parse(database.prepare('SELECT payload FROM sortie WHERE id = 1').get().payload);}finally{database.close();}};

// The real host over this save, in memory instead of PostgreSQL.
async function host(t,saved){
  const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');const {port}=probe.address();await new Promise(done=>probe.close(done));
  const origin='http://127.0.0.1:'+port,invite='playtest-save-invite-01',root=mkdtempSync(join(folder,'client-'));writeFileSync(join(root,'index.html'),'Playtest save');
  let written;
  const {server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DEV_SAVE:'try-test',B5_DIAG_LOG:'0',B5_PLAYTEST_LOG:'0'},root,
    {testStorage:saves=>saves.openMemoryPilotCampaign('try-test',saved,text=>{written=text;})});
  const socket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
  t.after(async()=>{await server.gracefullyShutdown(false).catch(()=>{});globalThis.WebSocket=socket;});
  const {Client}=await import('@colyseus/sdk');
  return {written:()=>JSON.parse(written),
    async ask(action,ownerKey,more={}){const response=await fetch(origin+'/game/pilots/'+action,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify({invite,ownerKey,...more})});return {status:response.status,...await response.json()};},
    async join(ownerKey,pilotId){const client=await new Client(origin+'/game',{headers:{Origin:origin}}).joinOrCreate('epsilon',{invite,ownerKey,pilotId});client.onMessage('state',()=>{});const {region}=matchMaker.getLocalRoomById(client.roomId);return {client,region,pilot:locate(region,client.sessionId).pilots.get(client.sessionId)};}};
}
const library=client=>new Promise(done=>{const off=client.onMessage('campaignReplay',message=>{if(message.action==='library'){off();done(message);}});client.send('campaignReplay',{action:'library'});});

for(const wanted of ['2.1','5.0','5.1','5.2','5.3','5.4','5.5','5.6','ch5-no-answer','sleeping-in-light'])test('a playtest save for '+wanted+' opens in the real server, is taken over once and has the mission on offer',{timeout:240_000},async t=>{
  const definition=findMission(wanted),name='try-'+wanted.replaceAll('.','-'),file=newSaveFile(name,folder);
  const {text,by}=await playtestSave(definition);writeSave(file,text);
  const saved=stored(file);assert.equal(saved.version,saveFormatVersion);
  const {ask,join:board,written}=await host(t,saved),first=key(),second=key();
  // Every browser is told about the ready pilot until somebody takes it over.
  for(const owner of [first,second]){const list=await ask('list',owner);assert.deepEqual(list.pilots,[]);assert.equal(list.legacyAvailable,true);assert.equal(list.readyPilot,'Meridian One');}
  const {pilot:taken}=await ask('claim',first);assert.equal(taken.name,'Meridian One');
  const late=await ask('list',second);assert.equal(late.legacyAvailable,false);assert.equal(late.readyPilot,undefined);
  assert.equal((await ask('claim',second)).status,403);assert.deepEqual((await ask('list',second)).pilots,[]);
  await assert.rejects(board(second,taken.id));
  assert.deepEqual(new Set(written().appliedMigrations),new Set(migrations.map(row=>row.id)));
  assert.ok(Object.values(written().seats).every(seat=>!('handover' in seat)));
  const {client,region,pilot}=await board(first,taken.id);
  const {systemId,portId}=offerOf(definition);assert.equal(locate(region,client.sessionId).systemId,systemId);assert.equal(pilot.docked,true);assert.equal(pilot.portId,portId);
  if(definition.apart)assert.ok((await library(client)).apart.some(row=>row.missionId===definition.id));
  else{
    const view=missionSystemView(region,pilot,missionDefinitions),row=view.offers.find(row=>row.id===definition.id);
    assert.ok(row?.eligible&&row.here,JSON.stringify(row));assert.equal(row.resident,by);assert.ok(view.residents.includes(by));
    assert.ok(firstStep(definition,by).includes(by));
  }
  await client.leave();
});

// A roster over a save with the seats given, as { key: seat }.
function roster(seats){
  let text;const blank=openMemoryPilotCampaign('try-test',undefined,payload=>{text=payload;}),region=createRegion();blank.restore(region);blank.commit(region);blank.close();
  const save=openMemoryPilotCampaign('try-test',{...JSON.parse(text),seats},payload=>{text=payload;});save.restore(createRegion());
  return {...save.roster,seats:()=>JSON.parse(text).seats};
}
const seat=(name,more)=>({name,loadoutId:'meridian-courier',systemId:'epsilon',publicHandle:name,...more});
test('only a marked seat without an owner is handed over; every other seat keeps its rules',()=>{
  const browser=key(),me=saveSeatKey(key()),other=saveSeatKey(key());
  const plain=roster({[saveSeatKey(browser)]:seat('Old')});
  assert.deepEqual(plain.list(me,key()),{pilots:[],legacyAvailable:false});assert.deepEqual(plain.list(me),{pilots:[],legacyAvailable:false});
  assert.equal(plain.claim(me,key()),null);assert.equal(plain.claim(me,undefined),null);
  assert.deepEqual(plain.list(me,browser),{pilots:[],legacyAvailable:true});assert.equal(plain.claim(me,browser).name,'Old');assert.equal(plain.claim(other,browser),null);
  // A mark on a seat that has an owner means nothing.
  const owned=roster({'seat:a':seat('Mine',{owner:me,handover:true})});assert.equal(owned.list(other).legacyAvailable,false);assert.equal(owned.claim(other),null);
  // A browser with its own old pilot gets that one first.
  const both=roster({[saveSeatKey(browser)]:seat('Old'),'seat:b':seat('Ready',{handover:true})});
  assert.equal(both.claim(me,browser).name,'Old');assert.equal(both.list(me,browser).readyPilot,'Ready');assert.equal(both.claim(me,browser).name,'Ready');assert.equal(both.claim(other),null);assert.equal(both.seats()['seat:b'].handover,undefined);
});
test('a wrong name, a save that exists and an unknown mission are refused, and nothing is written',()=>{
  for(const name of ['captain-v7','try','try-','Try-5','try-../x','retry-5',undefined])assert.throws(()=>newSaveFile(name,folder),String(name));
  const file=newSaveFile('try-taken',folder);writeFileSync(file,'theirs');
  assert.throws(()=>newSaveFile('try-taken',folder),/already exists/);assert.throws(()=>writeSave(file,'{}'),/EEXIST/);assert.equal(readFileSync(file,'utf8'),'theirs');
  assert.equal(existsSync(join(folder,'sortie-captain-v7.sqlite')),false);
  assert.throws(()=>findMission('9.9'),/No mission/);assert.equal(findMission('5.5').id,'ch5-movements');
});
