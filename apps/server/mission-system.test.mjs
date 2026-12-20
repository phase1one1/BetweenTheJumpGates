import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';
import pg from 'pg';
import {matchMaker} from '@colyseus/core';
import {startHost} from './main.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {findMissionEntities} from '../../packages/sim/mission-scenarios.mjs';

const randomKey=()=>randomBytes(32).toString('hex');
const poll=async(predicate,message)=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(done=>setTimeout(done,50));}throw Error(message);};

test('serialized four-pilot mission orders persist across Main/Test isolation and PostgreSQL restart',{skip:process.env.B5_RUN_MISSION_ROOM_TESTS!=='1',timeout:60000},async t=>{
 const database=process.env.DATABASE_URL;assert.ok(database);
 const db=new pg.Client({connectionString:database});await db.connect();
 const campaign='mission-room-'+randomBytes(7).toString('hex'),invite='mission-room-valid-invite',hostKey='mission-room-private-host-key';
 const root=await mkdtemp(join(tmpdir(),'b5-mission-room-'));await writeFile(join(root,'index.html'),'<p>Mission validation</p>');
 const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(done=>probe.close(done));
 const origin='http://127.0.0.1:'+port,env={B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_HOST_KEY:hostKey,B5_PILOT_DATABASE_URL:database,B5_DEV_SAVE:campaign,B5_WORLDS:'1'};
 const oldSocket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');const {Client}=await import('@colyseus/sdk');let server;
 t.after(async()=>{await server?.gracefullyShutdown(false);globalThis.WebSocket=oldSocket;const rows=await db.query('DELETE FROM b5_server_world WHERE server_key=$1 RETURNING campaign',[campaign]);await db.query('DELETE FROM b5_lan_sortie WHERE campaign=ANY($1)',[rows.rows.map(row=>row.campaign).concat(campaign)]);await db.end();await rm(root,{recursive:true,force:true});});
 ({server}=await startHost(env,root));
 const request=async(path,body)=>{const response=await fetch(origin+'/game/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({invite,...body})});assert.ok(response.ok,await response.clone().text());return response.json();};
 const connect=()=>new Client(origin+'/game',{headers:{Origin:origin}});
 const seats=[];
 for(let i=0;i<4;i++){
  const ownerKey=randomKey(),deviceKey=randomKey(),name='Mission pilot '+i;
  const {pilot}=await request('pilots/create',{ownerKey,deviceKey,name,loadoutId:'meridian-courier',worldId:'main'});
  const room=await connect().joinOrCreate('epsilon',{invite,ownerKey,deviceKey,pilotId:pilot.id,worldId:'main'});room.onMessage('state',()=>{});seats.push({ownerKey,deviceKey,pilot,room});
 }
 const local=matchMaker.getLocalRoomById(seats[0].room.roomId),world=local.region.get('epsilon');
 for(const seat of seats)Object.assign(world.pilots.get(seat.room.sessionId),{docked:true,portId:'station'});
 const order=(seat,fields)=>seat.room.send('missionOrder',fields);
 // P5 chapter 1: 1.1 Midnight on the Firing Line (which replaced campaign-berth): carry, deliver, report, the trader escort, the log.
 order(seats[0],{action:'accept',missionId:'ch1-firing-line',offerRevision:local.region.missionGraph.worldRevision});await poll(()=>local.region.missionGraph.runs.length===1,'accept');
 const run=local.region.missionGraph.runs[0];
 for(const seat of seats.slice(1)){
  const length=run.members.length;order(seat,{action:'helpAndTrack',runId:run.id,runRevision:run.revision});
  await poll(()=>run.members.length===length+1,'shared help');
 }
 order(seats[2],{action:'choose',runId:run.id,choiceId:'carry',runRevision:run.revision});await poll(()=>run.node==='governor','carry');
 const carrier=world.pilots.get(seats[0].room.sessionId);assert.equal(carrier.account.missionCargo.id,'berth-governor');
 const preservedCredits=carrier.account.credits;
 const {pilot:testPilot}=await request('pilots/create',{ownerKey:seats[0].ownerKey,deviceKey:seats[0].deviceKey,name:'Test observer',loadoutId:'meridian-courier',worldId:'test'});
 const testRoom=await connect().joinOrCreate('epsilon-test',{invite,ownerKey:seats[0].ownerKey,deviceKey:seats[0].deviceKey,pilotId:testPilot.id,worldId:'test'});testRoom.onMessage('state',()=>{});
 const testLocal=matchMaker.getLocalRoomById(testRoom.roomId);assert.equal(testLocal.region.missionGraph.runs.length,0);assert.equal(testLocal.region.testMode,true);
 await testRoom.leave();
 // Snapshot while one joined pilot is offline. Their reward must wait durably.
 await seats[3].room.leave();await poll(()=>!world.pilots.has(seats[3].room.sessionId),'offline member');
 for(const seat of seats.slice(0,3))await seat.room.leave();
 await server.gracefullyShutdown(false);server=undefined;
 ({server}=await startHost(env,root));
 for(const seat of seats.slice(0,3)){seat.room=await connect().joinOrCreate('epsilon',{invite,ownerKey:seat.ownerKey,deviceKey:seat.deviceKey,pilotId:seat.pilot.id,worldId:'main'});seat.room.onMessage('state',()=>{});}
 const resumed=matchMaker.getLocalRoomById(seats[0].room.roomId),restored=resumed.region.missionGraph.runs[0],holder=locate(resumed.region,seats[0].room.sessionId).pilots.get(seats[0].room.sessionId);
 assert.equal(restored.id,run.id);assert.equal(restored.node,'governor');assert.equal(restored.definitionSnapshot.id,'ch1-firing-line');assert.equal(restored.members.length,4);assert.equal(holder.account.missionCargo.id,'berth-governor');assert.equal(holder.account.credits,preservedCredits);
 // Fixture relocation exercises the normal server tick's actual dock condition;
 // the browser harness separately flies this entire gate/dock route normally.
 const before=locate(resumed.region,holder.id);before.pilots.delete(holder.id);resumed.region.get('new_harbor').pilots.set(holder.id,holder);Object.assign(holder,{docked:true,portId:'harbor'});
 await poll(()=>restored.node==='report','physical delivery');assert.equal(holder.account.missionCargo,undefined);
 order(seats[1],{action:'choose',runId:restored.id,choiceId:'truth',runRevision:restored.revision});await poll(()=>restored.node==='trader','report');
 // The trader escort is staged complete (it is flown in the sim combat sweep): the ward at its destination, the carrier beside it in flight.
 for(const ship of findMissionEntities(resumed.region,restored,'kettle'))Object.assign(ship,{x:0,y:80,z:600});
 {const here=locate(resumed.region,holder.id);here.pilots.delete(holder.id);resumed.region.get('epsilon').pilots.set(holder.id,holder);Object.assign(holder,{docked:false,portId:null,x:60,y:80,z:600,speed:0});}
 await poll(()=>restored.node==='log','escort arrival');
 Object.assign(holder,{docked:true,portId:'station',x:0,y:0,z:-110});
 order(seats[1],{action:'choose',runId:restored.id,choiceId:'garibaldi',runRevision:restored.revision});await poll(()=>restored.stage==='success','shared result');
 await poll(()=>holder.account.credits===preservedCredits+150,'reward at the completion berth');
 const offline=seats[3];offline.room=await connect().joinOrCreate('epsilon',{invite,ownerKey:offline.ownerKey,deviceKey:offline.deviceKey,pilotId:offline.pilot.id,worldId:'main'});offline.room.onMessage('state',()=>{});
 const returningWorld=locate(resumed.region,offline.room.sessionId),returning=returningWorld.pilots.get(offline.room.sessionId);
 assert.equal(returning.account.credits,120);returningWorld.pilots.delete(returning.id);resumed.region.get('epsilon').pilots.set(returning.id,returning);Object.assign(returning,{docked:true,portId:'station'});
 await poll(()=>returning.account.missionReceipts?.length===1,'deferred reward at completion berth');assert.equal(returning.account.credits,270);
 order(seats[1],{action:'choose',runId:restored.id,choiceId:'garibaldi',runRevision:restored.revision});await new Promise(done=>setTimeout(done,120));assert.equal(holder.account.credits,preservedCredits+150);assert.equal(returning.account.missionReceipts.length,1);
 for(const seat of seats)await seat.room.leave();
 await server.gracefullyShutdown(false);server=undefined;
 ({server}=await startHost(env,root));
 offline.room=await connect().joinOrCreate('epsilon',{invite,ownerKey:offline.ownerKey,deviceKey:offline.deviceKey,pilotId:offline.pilot.id,worldId:'main'});offline.room.onMessage('state',()=>{});
 const after=matchMaker.getLocalRoomById(offline.room.roomId),last=locate(after.region,offline.room.sessionId).pilots.get(offline.room.sessionId);assert.equal(last.account.credits,270);assert.equal(last.account.missionReceipts.length,1);assert.ok(after.region.missionGraph.completed.includes('ch1-firing-line'));await offline.room.leave();
});
