// Actual SDK/socket lifecycle with controlled wait-only scenario definitions.
// This is an integration fixture, not authored story flight or combat evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {createRequire} from 'node:module';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {matchMaker} from '@colyseus/core';
import {startHost} from '../../apps/server/main.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {testBrief} from '../../packages/sim/test-brief.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function poll(fn,label){for(let i=0;i<200;i++){if(fn())return;await sleep(25);}throw Error(label);}
function scenario(id){return {id,brief:testBrief,version:2,policyVersion:2,kind:'contract',concurrencyKey:id,resources:{reads:['site:epsilon:station'],writes:[]},
 completion:{success:{wait:{kind:'atCompletion'}},failure:{kind:'atCompletion'}},title:'Socket review '+id,contact:{name:'Review',role:'Dispatcher',systemId:'epsilon',portId:'station'},premise:'Integration fixture.',stakes:'40 credits at field completion.',requirements:{},start:'choice',rewards:{credits:40},
 nodes:{choice:{title:'Start',text:'Start the fixture clock.',objective:{type:'choice'},choices:[{id:'go',label:'Start',consequence:'Resolve after two seconds.',next:'wait'}]},wait:{title:'Clock',text:'Waiting.',objective:{type:'wait',seconds:2},onSuccess:'success',onFailure:'failure',timeout:20}}};}

test('real sockets exclude dropped lease bodies, admit late active seats and pay a reconnect once after in-space completion',{timeout:30000},async t=>{
 const ids=['socket-review-one','socket-review-two'];missionDefinitions.push(...ids.map(scenario));
 t.after(()=>{for(const id of ids){const i=missionDefinitions.findIndex(d=>d.id===id);if(i>=0)missionDefinitions.splice(i,1);}});
 const probe=createServer().listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const origin='http://127.0.0.1:'+port,invite='socket-review-invite',root=await mkdtemp(join(tmpdir(),'b5-coop-sockets-'));
 await writeFile(join(root,'index.html'),'<p>Controlled socket review</p>');t.after(()=>rm(root,{recursive:true,force:true}));
 const oldSocket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');t.after(()=>{globalThis.WebSocket=oldSocket;});
 const {Client}=await import('@colyseus/sdk'),connect=()=>new Client(origin+'/game',{headers:{Origin:origin}});
 const {server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite},root);t.after(()=>server.gracefullyShutdown(false));
 const sockets=[];t.after(async()=>{for(const room of sockets)try{await room.leave();}catch{}});
 const enter=async name=>{const room=await connect().joinOrCreate('epsilon',{invite,name});room.onMessage('state',()=>{});room.onMessage('comms',()=>{});sockets.push(room);return room;};
 const a=await enter('Worker'),b=await enter('Offline audience'),local=matchMaker.getLocalRoomById(a.roomId),region=local.region,world=region.get('epsilon');
 const pilot=room=>world.pilots.get(room.sessionId),key=room=>pilot(room).legalId;
 // Controlled pre-mission berth placement; all subsequent changes use socket orders/ticks.
 Object.assign(pilot(a),{docked:true,portId:'station'});
 const accept=async id=>{a.send('missionOrder',{action:'accept',missionId:id,offerRevision:region.missionGraph.worldRevision});await poll(()=>region.missionGraph.runs.some(r=>r.definitionId===id),'accept '+id);return region.missionGraph.runs.find(r=>r.definitionId===id);};
 const first=await accept(ids[0]),bKey=key(b),bToken=b.reconnectionToken,bSession=b.sessionId;
 assert.ok(first.rewardV2.slots[bKey]);b.reconnection.enabled=false;b.connection.transport.ws.terminate();
 await poll(()=>!region.missionOnline.has(bKey),'drop removed online presence');assert.equal(world.pilots.has(bSession),true,'lease body remains physically retained');
 const c=await enter('Late active audience');await poll(()=>!!first.rewardV2.slots[key(c)],'late audience admission');
 const second=await accept(ids[1]);assert.equal(second.rewardV2.slots[bKey],undefined,'retained disconnected body not admitted');assert.ok(second.rewardV2.slots[key(c)]);
 for(const run of [first,second]){a.send('missionOrder',{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'});await poll(()=>run.node==='wait','begin independent timer');}
 await poll(()=>first.stage==='success'&&second.stage==='success','in-space resolution');
 assert.equal(pilot(a).account.credits,200);assert.equal(pilot(c).account.credits,200);assert.equal(world.pilots.get(bSession).account.credits,120);
 const d=await enter('After terminal');assert.equal(first.rewardV2.slots[key(d)],undefined);assert.equal(second.rewardV2.slots[key(d)],undefined);assert.equal(pilot(d).account.credits,120);
 const resumed=await connect().reconnect(bToken);resumed.onMessage('state',()=>{});resumed.onMessage('comms',()=>{});sockets.push(resumed);
 await poll(()=>pilot(resumed)?.account.credits===160,'offline entitlement on actual reconnect');assert.equal(pilot(resumed).account.sharedMissionReceipts.length,1);assert.equal(pilot(resumed).account.missionReceipts,undefined);
 await sleep(700);assert.equal(pilot(resumed).account.credits,160);assert.equal(pilot(resumed).account.sharedMissionReceipts.length,1);assert.equal(first.members.length,1);assert.equal(second.members.length,1);
 assert.ok(region.missionOnline.has(bKey));
 // Fault injection verifies the actual room's existing fail-closed guard, not a DB outage.
 region.storageFatal=true;const tick=world.tick,input=structuredClone(pilot(a).input);a.send('input',{seq:500,thrust:1,fire:true});await sleep(150);
 assert.equal(world.tick,tick);assert.deepEqual(pilot(a).input,input);
 t.diagnostic('4 actual SDK seats; retained lease body, late active admission, first post-terminal arrival, manual token reconnect, field settlement, exact-once cash, worker-only receipts, and injected fatal-room input/tick fence passed. No browser flight or DB-fault claim.');
});
