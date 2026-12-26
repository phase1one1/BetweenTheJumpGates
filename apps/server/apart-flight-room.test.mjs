// Sleeping in Light through the real rooms: started from the Journal, flown in a private room, settled once, and the pilot returned to their berth.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {matchMaker} from '@colyseus/core';
import {locate} from '../../packages/sim/regional.mjs';
import {startHost} from './main.mjs';

const request=(room,action,fields={})=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{off();reject(Error('Timed out waiting for '+action));},5000);
  const off=room.onMessage('campaignReplay',message=>{if(message.action===action){clearTimeout(timer);off();resolve(message);}});
  room.send('campaignReplay',{action,...fields});
});

test('an apart flight starts from the Journal, settles once and gives the berth back',{timeout:30000},async t=>{
  const port=Number(process.env.B5_TEST_PORT||3900),origin='http://127.0.0.1:'+port,invite='apart-flight-invite-01',root=await mkdtemp(join(tmpdir(),'b5-apart-room-'));
  await writeFile(join(root,'index.html'),'Apart flight test');
  const oldSocket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
  const {Client}=await import('@colyseus/sdk');let server;
  t.after(async()=>{await server?.gracefullyShutdown(false);globalThis.WebSocket=oldSocket;await rm(root,{recursive:true,force:true});});
  ({server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DIAG_LOG:'0'},root));
  const connect=()=>new Client(origin+'/game',{headers:{Origin:origin}});
  const captain=await connect().joinOrCreate('epsilon',{invite,name:'Captain'});captain.onMessage('state',()=>{});
  const local=matchMaker.getLocalRoomById(captain.roomId),pilot=locate(local.region,captain.sessionId).pilots.get(captain.sessionId),graph=local.region.missionGraph;
  Object.assign(pilot,{docked:true,portId:'station'});

  const early=await request(captain,'library');assert.deepEqual(early.apart,[]);assert.equal(early.finished,false);
  assert.equal((await request(captain,'record')).ok,false);
  assert.equal((await request(captain,'start',{missionId:'sleeping-in-light'})).ok,false);

  Object.assign(graph,{year:2262});graph.resolved.push('ch5-fall');graph.completed.push('ch5-fall');
  const library=await request(captain,'library');assert.deepEqual(library.apart.map(row=>row.missionId),['sleeping-in-light']);assert.equal(library.finished,true);
  const start=await request(captain,'start',{missionId:'sleeping-in-light'});assert.equal(start.ok,true,start.reason);
  const flight=await connect().joinById(start.roomId,{ticket:start.ticket});flight.onMessage('state',()=>{});
  const room=matchMaker.getLocalRoomById(flight.roomId),run=room.region.missionGraph.runs.at(-1);
  assert.equal(run.definitionId,'sleeping-in-light');assert.notEqual(room.region,local.region);

  // Nobody works in this port any more: the flag the port screen reads, and the ordinary port keeps its services.
  assert.equal(room.region.emptyPorts,true);assert.ok(!local.region.emptyPorts);

  // Where the flight ends and what happened to the ship there never reach the live pilot.
  const hull=pilot.hull,copy=locate(room.region,flight.sessionId).pilots.get(flight.sessionId);Object.assign(copy,{docked:false,portId:null,hull:1});
  run.stage='success';
  const preview=await request(flight,'preview');
  assert.equal(preview.apart,true);assert.equal(preview.applied,true);assert.ok(preview.epilogue);
  const back=new Promise(resolve=>{const off=captain.onMessage('campaignReplay',message=>{if(message.action==='returned'){off();resolve(message);}});});
  flight.send('campaignReplay',{action:'return'});await back;
  const home=locate(local.region,captain.sessionId).pilots.get(captain.sessionId);
  assert.equal(home.portId,'station');assert.equal(home.hull,hull,'the flight costs the ship nothing');
  assert.equal(home.account.apartFlights['sleeping-in-light'],1);assert.equal(home.docked,true);
  assert.equal(graph.year,2262);assert.ok(!graph.runs.some(row=>row.definitionId==='sleeping-in-light'));

  const record=await request(captain,'record');assert.equal(record.ok,true);assert.equal(record.record.years.length,5);
  assert.equal(home.account.honours.title,record.record.title);
});
