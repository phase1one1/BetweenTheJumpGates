// Owner 2026-12-25: skills can be trained while travelling. A real host, two pilots in one wing jump, the room's own message.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {matchMaker} from '@colyseus/core';
import {locate,requestJump,setWingJumpReady} from '../../packages/sim/regional.mjs';
import {placeAtSlot} from '../../packages/sim/gate-test-support.mjs';
import {inHyper} from '../../packages/sim/hyperspace.mjs';
import {forceAmbush} from '../../packages/sim/hyperspace-ambush.mjs';
import {startHost} from './main.mjs';

const poll=async(predicate,label)=>{for(let i=0;i<900;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,30));}throw Error('Timed out waiting for '+label);};

test('pilot and wingman train on the gate and on the beam, and the ranks survive a save and load',{timeout:90000},async t=>{
  const port=Number(process.env.B5_TEST_PORT || 3951),origin='http://127.0.0.1:'+port,invite='training-jump-invite-0001';
  const root=await mkdtemp(join(tmpdir(),'b5-training-jump-'));
  await writeFile(join(root,'index.html'),'Training jump test');
  const oldSocket=globalThis.WebSocket;globalThis.WebSocket=createRequire(import.meta.resolve('@colyseus/sdk'))('ws');
  const {Client}=await import('@colyseus/sdk');let server,payload,saves;
  t.after(async()=>{forceAmbush(null);await server?.gracefullyShutdown(false);globalThis.WebSocket=oldSocket;await rm(root,{recursive:true,force:true});});
  ({server}=await startHost({B5_PORT:String(port),B5_PUBLIC_ORIGIN:origin,B5_INVITE:invite,B5_DIAG_LOG:'0',B5_DEV_SAVE:'training-jump'},root,
    {testStorage:module=>{saves=module;return module.openStorageCampaign('training-jump',{saved:module.freshWorldSnapshot(),write:text=>{payload=text;}});}}));
  const rooms=[],views=[{},{}],refused=[];
  for(const [i,name] of ['Lead','Wing'].entries()){
    const room=await new Client(origin+'/game',{headers:{Origin:origin}}).joinOrCreate('epsilon',{invite,name,sortieKey:String(i+1).repeat(64)});
    room.onMessage('state',state=>{views[i]=state.pilots?.find(ship=>ship.id===room.sessionId)??views[i];});
    room.onMessage('pilotTrainingAllocationResult',result=>{if(!result.ok)refused.push(result);});
    rooms.push(room);
  }
  const {region}=matchMaker.getLocalRoomById(rooms[0].roomId),[lead,wing]=rooms.map(room=>room.sessionId);
  const source=locate(region,lead),pilot=id=>locate(region,id)?.pilots.get(id)??[...region.values()].map(world=>world.pilots.get(id)).find(Boolean);
  source.fleetWaves=[];
  for(const id of [lead,wing])pilot(id).account.training={xp:3510,revision:0,ranks:{},cooldowns:{}};
  const train=async(i,skillId)=>{
    const before=pilot(rooms[i].sessionId).account.training.revision;
    rooms[i].send('pilotTrainingAllocation',{revision:before,action:'train',skillId});
    await poll(()=>views[i].training?.revision===before+1,skillId+' on the client ('+JSON.stringify(refused)+')');
  };
  forceAmbush('raiders');// every leg of this trip has a fight
  placeAtSlot(source,pilot(lead),0);placeAtSlot(source,pilot(wing),1);
  setWingJumpReady(source,wing,true);
  requestJump(source,lead,{destination:'centauri_prime',group:true},{lead:true,online:new Set([lead,wing])});
  for(const id of [lead,wing])pilot(id).gateStage.staged=true;
  await poll(()=>pilot(lead).jump?.phase==='charging','the gate');
  await train(0,'shield-1');
  await poll(()=>inHyper(pilot(lead))&&inHyper(pilot(wing)),'hyperspace');
  assert.equal(pilot(lead).hyper.instance,pilot(wing).hyper.instance);
  const before=rooms.map(room=>{const p=pilot(room.sessionId);return {shield:p.maxShield,hold:p.cargoCapacity};});
  await train(0,'cargo-1');await train(0,'mass-1');await train(1,'shield-1');await train(1,'cargo-1');
  assert.ok(pilot(wing).maxShield>before[1].shield,'the wingman’s screen grows at once');
  assert.ok(pilot(lead).cargoCapacity>before[0].hold,'the hold grows at once');
  assert.deepEqual(refused,[]);
  assert.ok(inHyper(pilot(lead))&&inHyper(pilot(wing)),'the trip goes on');
  const trained=[pilot(lead),pilot(wing)].map(p=>({ranks:structuredClone(p.account.training.ranks),shield:p.maxShield,hold:p.cargoCapacity}));
  // An ambush takes both ships off the lane into a fight of their own; training works there too.
  await poll(()=>pilot(lead)?.hyper?.fight||locate(region,lead)?.pilots.get(lead)?.hyper?.fight,'an ambush');
  const fighting=locate(region,lead).pilots.get(lead),shield=fighting.maxShield,revision=fighting.account.training.revision;
  rooms[0].send('pilotTrainingAllocation',{revision,action:'train',skillId:'shield-1'});
  await poll(()=>fighting.account.training.revision===revision+1,'training in the fight ('+JSON.stringify(refused)+')');
  assert.ok(fighting.maxShield>shield);
  trained[0]={ranks:structuredClone(fighting.account.training.ranks),shield:fighting.maxShield,hold:fighting.cargoCapacity};
  await poll(()=>payload.includes('"shield-1":2'),'the save');
  // The save written by the training itself, read back.
  const restored=(await import('../../packages/sim/regional.mjs')).createRegion();
  const reopened=saves.openStorageCampaign('training-jump',{saved:JSON.parse(payload),write:()=>{}});
  try{
    reopened.restore(restored);
    for(const [i,name] of ['Lead','Wing'].entries()){
      assert.ok(reopened.join(restored,'again'+i,saves.saveSeatKey(String(i+1).repeat(64)),name,'meridian-courier'));
      const loaded=locate(restored,'again'+i).pilots.get('again'+i);
      assert.deepEqual(loaded.account.training.ranks,trained[i].ranks);
      assert.equal(loaded.maxShield,trained[i].shield);
      assert.equal(loaded.cargoCapacity,trained[i].hold);
    }
  }finally{reopened.close();}
});
