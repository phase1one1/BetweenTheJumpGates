// "How was it?" on the result screen: a pilot finishes a mission in a real room and the tap becomes one play-log line.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {matchMaker} from '@colyseus/core';
import {locate} from '../../packages/sim/regional.mjs';
import {startHost} from './main.mjs';
import {FELT_LINES_PER_RUN,playtestLogPath} from './playtest-log.mjs';

const poll=async(predicate,message)=>{for(let i=0;i<150;i++){if(await predicate())return;await new Promise(done=>setTimeout(done,40));}throw Error('Timed out: '+message);};
const settle=()=>new Promise(done=>setTimeout(done,300));

async function room(t,extra){
  const root=await mkdtemp(join(tmpdir(),'b5-felt-'));await writeFile(join(root,'index.html'),'Felt test');
  const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(done=>probe.close(done));
  const origin='http://127.0.0.1:'+port,invite='felt-room-invite';
  const env={B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DIAG_DIR:join(root,'diag'),B5_PLAYTEST_DIR:join(root,'playtest'),...extra};
  const oldSocket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
  const {Client}=await import('@colyseus/sdk');let server;
  t.after(async()=>{await server?.gracefullyShutdown(false);globalThis.WebSocket=oldSocket;await rm(root,{recursive:true,force:true});});
  ({server}=await startHost(env,root));
  const seats=[];
  const join_=async name=>{
    const connection=await new Client(origin+'/game',{headers:{Origin:origin}}).joinOrCreate('epsilon',{invite,name});
    const seat={connection,state:null};connection.onMessage('state',state=>{seat.state=state;});seats.push(seat);
    const local=matchMaker.getLocalRoomById(connection.roomId),pilot=()=>locate(local.region,connection.sessionId).pilots.get(connection.sessionId);
    Object.assign(pilot(),{docked:true,portId:'station'});
    return Object.assign(seat,{local,pilot,send:(type,message)=>connection.send(type,message)});
  };
  const read=async()=>{try{return (await readFile(playtestLogPath(env),'utf8')).trim().split('\n').map(text=>JSON.parse(text));}catch{return [];}};
  return {join:join_,felt:async()=>(await read()).filter(line=>line.kind==='felt')};
}
// The pilot takes a real story mission and gives it up: a finished run with a stored result.
async function finish(seat,crew=[]){
  const graph=seat.local.region.missionGraph,before=graph.runs.length;
  seat.send('missionOrder',{action:'accept',missionId:'ch1-firing-line',offerRevision:graph.worldRevision});
  await poll(()=>graph.runs.length>before,'accept');
  const run=graph.runs.at(-1);
  seat.send('missionOrder',{action:'abandon',runId:run.id,runRevision:run.revision});
  // In co-op the run ends when everyone on it agrees.
  for(const mate of crew){await poll(()=>run.abandonRequest,'request');mate.send('missionOrder',{action:'abandon',runId:run.id,runRevision:run.revision});}
  for(const member of [seat,...crew])await poll(()=>member.pilot().account.missionResults?.some(row=>row.runId===run.id),'result');
  return run;
}

test('a tap on a finished run is one log line; bad values, another pilot\'s run and floods are refused',{timeout:60000},async t=>{
  const host=await room(t,{});
  const captain=await host.join('Captain'),other=await host.join('Other');
  const run=await finish(captain,[other]),latecomer=await host.join('Latecomer');
  await poll(()=>captain.state?.playLog===true,'the row is offered');
  captain.send('felt',{runId:run.id,difficulty:'hard',dull:false,confusing:true});
  await poll(async()=>(await host.felt()).length===1,'the line');
  const [{time,seat,...line}]=await host.felt();
  assert.deepEqual(line,{kind:'felt',save:'temporary',missionId:'ch1-firing-line',version:run.definitionVersion,runId:run.id,difficulty:'hard',dull:false,confusing:true});
  assert.ok(Number.isFinite(Date.parse(time)));assert.ok(seat>=1&&seat<=4);
  for(const bad of [undefined,null,'hard',{},{runId:run.id,difficulty:'brutal'},{runId:run.id,difficulty:'easy',dull:'yes'},
    {runId:run.id,confusing:1},{runId:'x'.repeat(5000)},{runId:'mission-999-nothing'},{runId:[run.id]}])captain.send('felt',bad);
  latecomer.send('felt',{runId:run.id,difficulty:'easy'});
  await settle();
  assert.equal((await host.felt()).length,1,'refused messages write nothing');
  // A changed answer is a new line, the same one again is not, and one pilot writes only so many about one run.
  captain.send('felt',{runId:run.id,difficulty:'hard',dull:false,confusing:true});
  for(let i=0;i<40;i++)captain.send('felt',{runId:run.id,difficulty:i%2?'easy':'right',dull:true});
  await settle();
  const lines=await host.felt();
  assert.equal(lines.length,FELT_LINES_PER_RUN);
  assert.equal(lines[1].difficulty,'right');assert.equal(lines[1].dull,true);
  // Each pilot of a co-op run is asked, with a count and a seat of their own.
  other.send('felt',{runId:run.id,difficulty:'easy'});
  await poll(async()=>(await host.felt()).length===FELT_LINES_PER_RUN+1,'the wingmate');
  const mate=(await host.felt()).at(-1);
  assert.equal(mate.difficulty,'easy');assert.notEqual(mate.seat,seat);
});

test('with the play log off the row is not offered and a tap writes nothing',{timeout:60000},async t=>{
  const host=await room(t,{B5_PLAYTEST_LOG:'0'});
  const captain=await host.join('Captain');
  const run=await finish(captain);
  await poll(()=>captain.state,'a snapshot');await settle();
  assert.equal(captain.state.playLog,undefined);
  captain.send('felt',{runId:run.id,difficulty:'easy'});
  await settle();
  assert.deepEqual(await host.felt(),[]);
});
