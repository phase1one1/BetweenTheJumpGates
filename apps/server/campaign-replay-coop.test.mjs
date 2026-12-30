import {portById} from '../../packages/sim/port-services.mjs';
import {describePilotFit} from '../../packages/sim/flight-content.mjs';
import {mountMagazine,setMountMagazine} from '../../packages/sim/mount-controls.mjs';
import {fillPlan} from '../client/ammo-order.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {matchMaker} from '@colyseus/core';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {locate} from '../../packages/sim/regional.mjs';
import {recoverFromNpcDefeat} from '../../packages/sim/combat-strike.mjs';
import {startHost} from './main.mjs';

const poll=async(predicate,label='room state')=>{for(let i=0;i<150;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,30));}throw Error('Timed out waiting for '+label);};
const request=(room,action,fields={})=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{off();reject(Error('Timed out waiting for '+action));},5000);
  const off=room.onMessage('campaignReplay',message=>{if(message.action===action){clearTimeout(timer);off();resolve(message);}});
  room.send('campaignReplay',{action,...fields});
});

const advances=async world=>{const from=world.tick;await new Promise(resolve=>setTimeout(resolve,400));return world.tick>from;};

// Co-op replay (owner 2026-12-05): every other pilot in the origin world follows the starter into the same replay room.
test('pilots follow a replay starter into one replay room, leave on their own, and nothing reaches the real world',{timeout:60000},async t=>{
  const port=Number(process.env.B5_TEST_PORT || 3940),origin='http://127.0.0.1:'+port,invite='campaign-replay-coop-invite';
  const root=await mkdtemp(join(tmpdir(),'b5-replay-coop-'));
  await writeFile(join(root,'index.html'),'Replay coop test');
  const oldSocket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
  const {Client}=await import('@colyseus/sdk');let server;
  t.after(async()=>{await server?.gracefullyShutdown(false);globalThis.WebSocket=oldSocket;await rm(root,{recursive:true,force:true});});
  ({server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DIAG_LOG:'0'},root));
  const connect=()=>new Client(origin+'/game',{headers:{Origin:origin}});
  const captain=await connect().joinOrCreate('epsilon',{invite,name:'Apollo'});
  const friend=await connect().joinOrCreate('epsilon',{invite,name:'Friend'});
  captain.onMessage('state',()=>{});friend.onMessage('state',()=>{});
  const local=matchMaker.getLocalRoomById(captain.roomId);
  const world=locate(local.region,captain.sessionId),pilot=world.pilots.get(captain.sessionId),friendPilot=world.pilots.get(friend.sessionId);
  Object.assign(pilot,{docked:true,portId:'station'});Object.assign(friendPilot,{docked:true,portId:'station'});
  await poll(()=>pilot.account.portIntel?.station&&friendPilot.account.portIntel?.station);
  const definition=missionDefinitions.find(d=>d.id==='ch1-firing-line');
  local.region.missionGraph.runs.push({id:'coop-fixture',definitionId:definition.id,definitionVersion:definition.version,definitionSnapshot:structuredClone(definition),title:definition.title,stage:'success',members:[{id:pilot.legalId,paid:true}],history:[]});
  // The follower never flew the original run.
  for(const p of [pilot,friendPilot])p.account.training={xp:100000,revision:1,ranks:{'active-1':1,'active-2':1,'active-3':1},cooldowns:{}};
  const accounts=()=>JSON.stringify([pilot.account,friendPilot.account].map(({portIntel,portIntelRevision,...rest})=>rest));
  const before=accounts(),flagsBefore=JSON.stringify(local.region.missionGraph.flags);
  let invitation;friend.onMessage('campaignReplay',message=>{if(message.action==='start')invitation=message;});
  const returned={captain:[],friend:[]};
  captain.onMessage('campaignReplay',message=>{if(message.action==='returned')returned.captain.push(message);});
  friend.onMessage('campaignReplay',message=>{if(message.action==='returned')returned.friend.push(message);});

  const joinReplay=async()=>{
    invitation=undefined;
    const start=await request(captain,'start',{runId:'coop-fixture'});assert.equal(start.ok,true,start.reason);
    const starter=await connect().joinById(start.roomId,{ticket:start.ticket});starter.onMessage('state',()=>{});
    await poll(()=>invitation,'follow invitation');
    assert.equal(invitation.ok,true);assert.equal(invitation.following,'Apollo');
    const follower=await connect().joinById(invitation.roomId,{ticket:invitation.ticket});follower.onMessage('state',()=>{});
    return {start,starter,follower,room:matchMaker.getLocalRoomById(starter.roomId)};
  };

  // 1. Both pilots end up in the same replay room, in one world, on one mission, and see each other.
  let notice,seen;
  const first=await (async()=>{
    invitation=undefined;
    const start=await request(captain,'start',{runId:'coop-fixture'});assert.equal(start.ok,true,start.reason);
    assert.equal(locate(local.region,captain.sessionId),undefined);
    const starter=await connect().joinById(start.roomId,{ticket:start.ticket});starter.onMessage('state',()=>{});
    await poll(()=>invitation,'follow invitation');
    assert.equal(locate(local.region,friend.sessionId),undefined,'the follower is parked out of the shared world');
    await assert.rejects(connect().joinById(invitation.roomId,{ticket:'wrong'}));
    const follower=await connect().joinById(invitation.roomId,{ticket:invitation.ticket});
    follower.onMessage('state',state=>{if(state.campaignReplay?.following==='Apollo')notice=state;if(state.roster?.some(row=>row.name==='Apollo')&&state.missionSystem?.active)seen=state;});
    await assert.rejects(connect().joinById(invitation.roomId,{ticket:invitation.ticket}),'a ticket works once');
    return {start,starter,follower,room:matchMaker.getLocalRoomById(starter.roomId)};
  })();
  assert.notEqual(first.room.region,local.region);
  assert.equal(locate(first.room.region,first.starter.sessionId),locate(first.room.region,first.follower.sessionId));
  const run=first.room.region.missionGraph.runs[0];
  assert.deepEqual(run.members.map(member=>member.id).sort(),[pilot.legalId,friendPilot.legalId].sort());
  await poll(()=>notice,'follow notice');await poll(()=>seen,'roster and mission in the follower snapshot');
  assert.equal(first.room.region.missionGraph.runs.length,1);

  // The campaign stands still while everyone is in the replay, the replay itself goes on, and a pilot who joins meanwhile sets it going.
  assert.equal(await advances(world),false,'nobody is left in the campaign');
  assert.ok(await advances(locate(first.room.region,first.starter.sessionId)),'the replay runs');
  const late=await connect().joinOrCreate('epsilon',{invite,name:'Latecomer'});late.onMessage('state',()=>{});
  assert.ok(await advances(world),'a pilot who joins finds a living world');
  await late.leave();await poll(()=>local.clients.length===2,'latecomer gone');
  assert.equal(await advances(world),false,'still again once they left');

  // 2. A follower cannot settle an active replay or overwrite the starter's automatic result.
  assert.equal((await request(first.follower,'preview')).ok,false);
  assert.equal(local.region.missionGraph.replayOutcomes?.['coop-fixture'],undefined,'a follower never settles');
  run.stage='success';
  const outcome=()=>local.region.missionGraph.replayOutcomes?.['coop-fixture'];
  await poll(()=>outcome()?.replayId===first.room.replayContext.replay.checkpoint.replayId,'automatic starter settlement');
  const settled=structuredClone(outcome());
  assert.equal((await request(first.follower,'preview')).ok,false);
  assert.deepEqual(outcome(),settled,'follower preview leaves the official result unchanged');
  assert.equal((await request(first.follower,'return')).ok,true);
  await poll(()=>locate(local.region,friend.sessionId)===world,'follower restored');
  assert.ok(locate(first.room.region,first.starter.sessionId));assert.equal(locate(first.room.region,first.follower.sessionId),undefined);
  assert.equal(friendPilot.docked,true);assert.equal(friendPilot.portId,'station');
  assert.ok(await advances(world),'the campaign runs for the one who came back first');
  await poll(()=>returned.friend.length===1,"follower returned notice");assert.equal(returned.captain.length,0);

  // 3. Settlement is today's rule and belongs to the starter: their last completed mission is overwritten, a follower settles nothing.
  const preview=await request(first.starter,'preview');
  assert.equal(preview.applied,true);
  assert.deepEqual(Object.keys(local.region.missionGraph.replayOutcomes),['coop-fixture']);
  assert.equal(local.region.missionGraph.replayOutcomes['coop-fixture'].status,'success');
  assert.equal((await request(first.starter,'return')).ok,true);
  await poll(()=>locate(local.region,captain.sessionId)===world,'starter back');
  await poll(()=>returned.captain.length===1,'starter returned notice');returned.captain.length=0;returned.friend.length=0;

  // 4. The starter leaving ends the replay for everyone: both return.
  const second=await joinReplay();
  // Fly both copies in empty space. The pilot parked in the campaign must
  // never inherit a replay's cooldown, active technique or training edits.
  for(const [i,client] of [second.starter,second.follower].entries()){
    const ship=locate(second.room.region,client.sessionId).pilots.get(client.sessionId);
    Object.assign(ship,{docked:false,portId:null,x:12000+i*500,y:12000,z:12000});
    let training,allocation;
    const offState=client.onMessage('state',state=>{training=state.pilots.find(p=>p.id===client.sessionId)?.training;});
    const offAllocation=client.onMessage('pilotTrainingAllocationResult',result=>{allocation=result;});
    client.send('pilotTrainingAllocation',{revision:1,action:'train',skillId:'active-1'});
    client.send('pilotTechnique','focusedMeditation');
    await poll(()=>allocation&&training?.technique?.slot==='focusedMeditation','replay technique for seat '+i);
    assert.equal(allocation.ok,false);assert.equal(training.editable,false);
    assert.equal(training.ranks['active-1'],1);
    client.send('pilotTechnique','cancel');
    await poll(()=>training?.technique===null&&training.cooldowns.focusedMeditation>0,'cancel for seat '+i);
    assert.equal(accounts(),before);
    offState();offAllocation();
    Object.assign(ship,{docked:true,portId:'station'});
  }
  assert.equal((await request(second.starter,'return')).ok,true);
  await poll(()=>locate(local.region,captain.sessionId)===world&&locate(local.region,friend.sessionId)===world,'everyone back');
  assert.equal(accounts(),before);
  assert.ok(await advances(world),'and for everyone after the replay');
  await poll(()=>returned.captain.length===1&&returned.friend.length===1,'returned notices');

  // 5. A follower who drops mid-replay is restored; the replay goes on for the starter.
  const third=await joinReplay();
  const droppedReturn=new Promise(resolve=>friend.onMessage('campaignReplay',message=>{if(message.action==='returned')resolve(message);}));
  await third.follower.leave();
  assert.equal((await droppedReturn).reason,'connectionLost');
  await poll(()=>locate(local.region,friend.sessionId)===world,'dropped follower restored');
  assert.ok(locate(third.room.region,third.starter.sessionId),'the replay goes on for the starter');
  assert.equal((await request(third.starter,'return')).ok,true);
  await poll(()=>locate(local.region,captain.sessionId)===world);

  // 6. A follower whose whole connection ends while following is restored and saved like any leaving pilot.
  const fourth=await joinReplay();
  await friend.leave();
  await poll(()=>!locate(local.region,friend.sessionId),'leaving follower removed from the shared world');
  assert.ok(locate(fourth.room.region,fourth.starter.sessionId));
  await fourth.starter.leave();
  await poll(()=>locate(local.region,captain.sessionId)===world);

  // Only the starter's own settlement reached the real world; accounts, followers and other runs are untouched.
  assert.deepEqual(Object.keys(local.region.missionGraph.replayOutcomes),['coop-fixture']);
  assert.equal(JSON.stringify(local.region.missionGraph.flags),flagsBefore);
  assert.equal(accounts(),before);
  assert.equal(local.region.missionGraph.runs.length,1);
  await captain.leave();
});

// Replays fly the real pilot (owner 2026-12-05): damage, ammunition and credits spent come back; nothing is gained; a lost ship is lost.
test('a replay carries real ship damage and spending back, gains nothing, strips story items and loses a destroyed ship for real',{timeout:60000},async t=>{
  const port=Number(process.env.B5_TEST_PORT || 3941)+1,origin='http://127.0.0.1:'+port,invite='campaign-replay-real-invite';
  const root=await mkdtemp(join(tmpdir(),'b5-replay-real-'));
  await writeFile(join(root,'index.html'),'Replay real pilot test');
  const oldSocket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
  const {Client}=await import('@colyseus/sdk');let server;
  t.after(async()=>{await server?.gracefullyShutdown(false);globalThis.WebSocket=oldSocket;await rm(root,{recursive:true,force:true});});
  ({server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DIAG_LOG:'0'},root));
  const connect=()=>new Client(origin+'/game',{headers:{Origin:origin}});
  const captain=await connect().joinOrCreate('epsilon',{invite,name:'Apollo'}),friend=await connect().joinOrCreate('epsilon',{invite,name:'Friend'});
  captain.onMessage('state',()=>{});friend.onMessage('state',()=>{});
  const local=matchMaker.getLocalRoomById(captain.roomId),world=locate(local.region,captain.sessionId);
  const pilot=world.pilots.get(captain.sessionId),friendPilot=world.pilots.get(friend.sessionId);
  for(const p of [pilot,friendPilot])Object.assign(p,{docked:true,portId:'station'});
  await poll(()=>pilot.account.portIntel?.station&&friendPilot.account.portIntel?.station);
  const definition=missionDefinitions.find(d=>d.id==='ch1-firing-line');
  local.region.missionGraph.runs.push({id:'real-fixture',definitionId:definition.id,definitionVersion:definition.version,definitionSnapshot:structuredClone(definition),title:definition.title,stage:'success',members:[{id:pilot.legalId,paid:true}],history:[]});
  // Real damage before the replay.
  pilot.hull=Math.floor(pilot.maxHull*0.6);pilot.shield=3;pilot.account.credits=1000;pilot.ammo=Math.min(pilot.maxAmmo,2);
  friendPilot.hull=Math.floor(friendPilot.maxHull*0.8);friendPilot.account.credits=900;
  assert.ok(pilot.maxAmmo>0,'the default fit carries rounds');
  const startState={hull:pilot.hull,friendHull:friendPilot.hull};
  let invitation;friend.onMessage('campaignReplay',m=>{if(m.action==='start')invitation=m;});
  const replayPilotOf=(room,session)=>locate(room.region,session).pilots.get(session);
  const begin=async()=>{
    invitation=undefined;
    const start=await request(captain,'start',{runId:'real-fixture'});assert.equal(start.ok,true,start.reason);
    const starter=await connect().joinById(start.roomId,{ticket:start.ticket});starter.onMessage('state',()=>{});
    await poll(()=>invitation,'invitation');
    const follower=await connect().joinById(invitation.roomId,{ticket:invitation.ticket});follower.onMessage('state',()=>{});
    return {starter,follower,room:matchMaker.getLocalRoomById(starter.roomId)};
  };
  const first=await begin();
  const rp=replayPilotOf(first.room,first.starter.sessionId),rf=replayPilotOf(first.room,first.follower.sessionId);
  // The copies start with the real ship's condition, not a fresh hull.
  assert.equal(rp.hull,startState.hull);assert.equal(rf.hull,startState.friendHull);assert.equal(rp.ammo,2);
  const itemsBefore=JSON.stringify(pilot.account.items??null),friendItems=JSON.stringify(friendPilot.account.items??null);
  // Fly: take damage and spend ammunition and credits; also try to gain credits, loot and story items.
  rp.hull-=7;rp.shield=0;rp.ammo=Math.max(0,rp.ammo-1);rp.account.credits-=40;
  rf.hull-=5;rf.account.credits+=500;
  for(const p of [rp,rf]){p.account.missionCargo={runId:'x',id:'case',quantity:1};p.account.items=[...(p.account.items??[]),{id:'story-case',category:'story'}];p.account.crates=3;}
  const hullAfter=rp.hull,friendHullAfter=rf.hull,ammoAfter=rp.ammo;
  // Both-pilot return; the starter's overwrite rule still settles, and grants no credits.
  first.room.region.missionGraph.runs[0].stage='success';
  const preview=await request(first.starter,'preview');assert.equal(preview.applied,true);
  assert.equal((await request(first.starter,'return')).ok,true);
  await poll(()=>locate(local.region,captain.sessionId)===world&&locate(local.region,friend.sessionId)===world,'everyone back');
  assert.equal(pilot.hull,hullAfter);assert.equal(pilot.shield,0);assert.equal(pilot.ammo,ammoAfter);assert.equal(pilot.account.credits,960);
  assert.equal(friendPilot.hull,friendHullAfter);assert.equal(friendPilot.account.credits,900,'credits are never gained in a replay');
  for(const p of [pilot,friendPilot]){assert.equal(p.account.missionCargo??null,null);assert.equal(p.account.crates??0,0);}
  assert.equal(JSON.stringify(pilot.account.items??null),itemsBefore);assert.equal(JSON.stringify(friendPilot.account.items??null),friendItems);
  assert.equal(local.region.missionGraph.replayOutcomes['real-fixture'].status,'success');

  // Port services in a replay: repair, rearm and the local fine; anything else is refused with a reason.
  pilot.account.localHeat={...pilot.account.localHeat,epsilon:4};
  const second=await begin();
  const sp=replayPilotOf(second.room,second.starter.sessionId);
  const creditsBefore=sp.account.credits;
  second.starter.send('portOrder',{id:5000,action:'buyOutfit',itemId:'anything'});
  await new Promise(resolve=>setTimeout(resolve,200));
  assert.equal(sp.account.credits,creditsBefore);
  // The Outfitter's Fill (ammo-order.mjs) sends only what a replay answers: it buys every round and leaves the reserve alone.
  const berth=portById.get('station'),room=locate(second.room.region,second.starter.sessionId);
  Object.assign(sp,{docked:true,portId:berth.id});room.systemId=berth.systemId;sp.account.credits=960;
  const fit=describePilotFit(sp),gun=fit.weaponGroups.secondary.find(entry=>entry.ammo);
  setMountMagazine(sp,fit,gun,gun.rounds-6);sp.account.ammoReserve={[gun.ammo]:4};
  const plan=fillPlan(sp,berth.services.hangar,gun.mountId,{replay:true});
  assert.deepEqual(plan.orders.map(order=>order.action),['rearm']);
  second.starter.send('portOrder',{id:5001,action:'loadReserve',ammoId:gun.ammo,quantity:4,mountId:gun.mountId});
  plan.orders.forEach((order,n)=>second.starter.send('portOrder',{id:5002+n,...order}));
  await poll(()=>mountMagazine(sp,describePilotFit(sp),gun)===gun.rounds,'the replay magazine is full');
  assert.equal(sp.account.ammoReserve[gun.ammo],4);assert.equal(sp.account.credits,960-plan.price);
  second.starter.send('portOrder',{id:5100,action:'buyOutfit',itemId:'anything'});
  await poll(()=>/Return to the campaign/.test(sp.account.receipt),'a refused order says why');
  const storage=new Promise(resolve=>second.starter.onMessage('bondedStorage',resolve));
  second.starter.send('bondedStorage',{action:'view'});
  const custody=await storage;assert.equal(custody.available,false);assert.match(custody.reason,/Return to the campaign/);
  // A local fine paid here costs real credits, so the real warrant is cleared too (owner 2026-12-27).
  second.starter.send('portOrder',{id:5101,action:'settleWarrant'});
  await poll(()=>sp.account.localHeat.epsilon===0,'the fine is paid in the replay');
  assert.equal(sp.account.credits,960-plan.price-100);assert.equal(pilot.account.localHeat.epsilon,4,'the parked pilot waits for the return');
  assert.equal((await request(second.starter,'return')).ok,true);
  await poll(()=>locate(local.region,captain.sessionId)===world,'back after paying');
  assert.equal(pilot.account.localHeat.epsilon,0);assert.equal(pilot.account.credits,creditsBefore-(sp.replayBaseline.credits-sp.account.credits));
  // A ship destroyed in the replay is lost for real: the normal defeat path runs on the live pilot.
  const third=await begin(),lost=replayPilotOf(third.room,third.starter.sessionId);
  const generation=pilot.account.shipGeneration||0;
  lost.hull=0;recoverFromNpcDefeat(locate(third.room.region,third.starter.sessionId),lost);
  assert.ok((lost.account.shipGeneration||0)>generation);
  assert.equal((await request(third.starter,'return')).ok,true);
  await poll(()=>locate(local.region,captain.sessionId)&&(pilot.account.shipGeneration||0)>generation,'loss applied to the live pilot');
  assert.ok(pilot.trainingRecoverySeconds>0||pilot.hull>=0);
  await captain.leave();await friend.leave();
});
