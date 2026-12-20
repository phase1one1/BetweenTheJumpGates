// Async commit, per caller (owner 2026-12-02): each caller of the commit path, through its real entry point, over a stub storage that
// confirms only when the test says so. For every caller:
//  - confirmed: the action applies at once, stays pending, and the stored campaign has it only after the confirmation;
//  - refused: while the storage backs off, the commit throws at once and the caller rolls the action back (nothing moves);
//  - failed write: a write that fails for certain is sent again and confirmed, and the action is never rewound;
//  - left mid-write: the pilot leaves before the confirmation; the stored seat has the outcome and a rejoin sees it.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import test from 'node:test';
import {openStorageCampaign,saveSeatKey,observeCommits} from './sortie-save.mjs';
import {createExchange} from './exchange.mjs';
import {transactionalPortOrder} from './retrofit-transaction.mjs';
import {createRegion,locate} from '../../packages/sim/regional.mjs';
import {removePilot} from '../../packages/sim/flight.mjs';
import {missionTransaction} from '../../packages/sim/mission-scenarios.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {bondedStorageOrder} from '../../packages/sim/bonded-storage.mjs';
import {hardwareInstance,hardwareGrades} from '../../packages/sim/hardware-inventory.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const retryError=()=>Object.assign(new Error('The pilot campaign could not be saved yet; the host is retrying.'),{storageRetry:true});

/** Stub storage with the async-commit interface; the test confirms, refuses or fails writes by hand. */
function manualStorage(){
  const s={posted:[],stored:undefined,refuse:false,retry:false,listener:undefined};
  const post=(text,generation)=>{if(s.refuse)throw retryError();s.posted.push({text,generation});s.retry=false;};
  s.behind={
    writeBehind:post,commit:post,
    onStored(listener){s.listener=listener;},
    assertHealthy(){},needsRetry:()=>s.retry,flush(){},
  };
  /** The database stores the newest posted payload. */
  s.ack=()=>{const last=s.posted.at(-1);s.posted=[];if(!last)return;s.stored=JSON.parse(last.text);s.listener?.(last.generation);};
  /** Every posted write fails for certain: nothing is stored and the host must send the state again. */
  s.failWrites=()=>{s.posted=[];s.retry=true;};
  return s;
}

function campaign({owned=false}={}){
  const storage=manualStorage();
  const save=openStorageCampaign('callers',{behind:storage.behind,write:()=>assert.fail('no blocking write'),owned});
  const region=createRegion();
  save.restore(region);
  initializeMissionSystem(region,missionDefinitions);
  const keys=new Map();
  const ctx={storage,save,region,keys,
    join(id,name=id){const key=keys.get(name)??saveSeatKey(randomBytes(32).toString('hex'));keys.set(name,key);assert.ok(save.join(region,id,key,name,'meridian-courier'));return locate(region,id).pilots.get(id);},
    leave(id){const world=locate(region,id);save.leave(region,id);removePilot(world,id);},
    pilot:id=>locate(region,id)?.pilots.get(id),
    storedSeat:name=>ctx.storage.stored?.seats?.[keys.get(name)],
  };
  return ctx;
}

// Each caller: setup (pilots joined and confirmed), act (the real entry point; returns its result), live(ctx) and stored(ctx) say whether
// the outcome is in memory / in the stored campaign, rejoined(ctx) after a leave and rejoin, accounts(ctx) for the rollback check.
const callers={
  retrofit:{
    setup(ctx){const pilot=ctx.join('captain');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=1000;},
    act(ctx){
      const pilot=ctx.pilot('captain');
      return transactionalPortOrder(pilot,{id:1,action:'installRetrofit',optionId:'gun',expectedShipId:pilot.account.activeShipId,
        expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:0},locate(ctx.region,'captain'),undefined,()=>ctx.save.commit(ctx.region),()=>{});
    },
    live:ctx=>!!ctx.pilot('captain')?.account.activeRetrofit&&ctx.pilot('captain').account.credits<1000,
    stored:ctx=>!!ctx.storedSeat('captain')?.account?.activeRetrofit,
    leaver:'captain',
    accounts:ctx=>JSON.stringify(ctx.pilot('captain').account),
    refused:(ctx,result)=>assert.equal(result.committed,false),
  },
  exchange:{
    setup(ctx){
      ctx.join('a');ctx.join('b');ctx.pilot('a').account.ore=1;ctx.pilot('b').account.ore=0;
      ctx.exchange=createExchange(ctx.region,()=>ctx.save.commit(ctx.region));
      const seq={a:0,b:0};
      ctx.send=(id,action,fields={})=>{const offer=ctx.exchange.view(id);ctx.exchange.order(id,{action,id:offer?.id,revision:offer?.revision,seq:++seq[id],...fields});};
    },
    act(ctx){
      assert.equal(ctx.exchange.hail('a','pilots','b').ok,true);
      ctx.send('b','accept-invite');ctx.send('a','revise',{give:{ore:1}});ctx.send('a','approve');ctx.send('b','approve');
      ctx.exchange.tick();
      return ctx.exchange.view('a');
    },
    live:ctx=>ctx.pilot('b')?.account.ore===1&&ctx.pilot('a')?.account.ore===0,
    stored:ctx=>ctx.storedSeat('b')?.account?.ore===1&&ctx.storedSeat('a')?.account?.ore===0,
    leaver:'b',
    accounts:ctx=>JSON.stringify([ctx.pilot('a').account.ore,ctx.pilot('b').account.ore,ctx.pilot('a').account.items,ctx.pilot('b').account.items]),
    refused:ctx=>assert.match(ctx.pilot('a').account.exchangeReceipt??'',/could not be saved/i),
  },
  'wing gift':{
    setup(ctx){
      ctx.join('sender');ctx.join('receiver');Object.assign(ctx.pilot('sender'),{docked:true,portId:'station'});
      ctx.pilot('sender').account.credits=160;
      ctx.handle=ctx.save.gifts.view(ctx.region,'sender').roster[0].handle;
    },
    act:ctx=>ctx.save.gifts.order(ctx.region,'sender',{action:'sendCredits',to:ctx.handle,seq:1,credits:40}),
    live:ctx=>ctx.pilot('sender')?.account.credits===120,
    stored:ctx=>ctx.storedSeat('sender')?.account?.credits===120,
    leaver:'sender',
    accounts:ctx=>JSON.stringify([ctx.pilot('sender').account.credits,ctx.pilot('receiver').account.credits]),
    refused:()=>{},
  },
  // The transaction every mission commit goes through (orders, node changes, rewards, hails, collection).
  'mission transaction':{
    setup(ctx){ctx.join('agent');ctx.pilot('agent').account.credits=200;},
    act:ctx=>missionTransaction(ctx.region,()=>{ctx.pilot('agent').account.credits+=500;ctx.region.missionGraph.flags.asyncCommitTest=true;},()=>ctx.save.commit(ctx.region)),
    live:ctx=>ctx.pilot('agent')?.account.credits===700&&ctx.region.missionGraph.flags.asyncCommitTest===true,
    stored:ctx=>ctx.storedSeat('agent')?.account?.credits===700&&ctx.storage.stored?.missionGraph?.flags?.asyncCommitTest===true,
    leaver:'agent',
    accounts:ctx=>JSON.stringify([ctx.pilot('agent').account,ctx.region.missionGraph.flags.asyncCommitTest??null]),
    refused:()=>{},
  },
  'bonded storage':{
    setup(ctx){
      const pilot=ctx.join('keeper');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=500;
      pilot.account.items=[...(pilot.account.items??[]),hardwareInstance(hardwareGrades().find(grade=>grade.id==='courierDrive_r1'),'async-gear')];
    },
    act:ctx=>{
      const pilot=ctx.pilot('keeper'),revision=pilot.account.bondedStorage?.revision??0;
      const result=bondedStorageOrder(locate(ctx.region,'keeper'),pilot,{action:'deposit',seq:1,revision,itemIds:['async-gear']},{commit:()=>ctx.save.commit(ctx.region)});
      if(!result.ok&&!/saved yet|retrying/.test(result.reason??''))assert.fail('deposit refused: '+result.reason);
      return result;
    },
    live:ctx=>(ctx.pilot('keeper')?.account.bondedStorage?.items??[]).some(item=>item.id==='async-gear'),
    stored:ctx=>(ctx.storedSeat('keeper')?.account?.bondedStorage?.items??[]).some(item=>item.id==='async-gear'),
    leaver:'keeper',
    accounts:ctx=>JSON.stringify(ctx.pilot('keeper').account),
    refused:(ctx,result)=>assert.equal(result.ok,false),
  },
  join:{
    setup(){},
    act:ctx=>ctx.join('newcomer'),
    live:ctx=>!!ctx.pilot('newcomer'),
    stored:ctx=>!!ctx.storedSeat('newcomer'),
    leaver:'newcomer',
    accounts:ctx=>JSON.stringify(!!ctx.pilot('newcomer')),
    refused:()=>{},
    // A refused join is undone by the room (the pilot is removed); the save layer throws so the room can do it.
    refuseThrows:true,
  },
};

async function confirmSetup(ctx){ctx.save.commit(ctx.region);ctx.storage.ack();await ctx.save.settled();assert.equal(ctx.save.commitPending,false);}

for(const [name,caller] of Object.entries(callers)){
  test(name+': confirmed only once stored',async()=>{
    const ctx=campaign();caller.setup(ctx);await confirmSetup(ctx);
    caller.act(ctx);
    assert.equal(caller.live(ctx),true,'applied at once');
    assert.equal(ctx.save.commitPending,true,'pending until the database confirms');
    assert.equal(caller.stored(ctx),false,'not in the stored campaign yet');
    let confirmed=false;ctx.save.settled().then(()=>{confirmed=true;});
    await sleep(5);assert.equal(confirmed,false);
    ctx.storage.ack();await sleep(0);
    assert.equal(confirmed,true);assert.equal(ctx.save.commitPending,false);
    assert.equal(caller.stored(ctx),true,'stored after the confirmation');
    ctx.save.close();
  });

  test(name+': refused while the storage backs off, rolled back at once',async()=>{
    const ctx=campaign();caller.setup(ctx);await confirmSetup(ctx);
    const before=caller.accounts?.(ctx);
    ctx.storage.refuse=true;
    let result,threw=false;
    try{result=caller.act(ctx);}catch(error){threw=true;assert.equal(error.storageRetry,true);}
    // A caller either handles the refusal (and says so) or lets it reach the room's handler; either way nothing may move.
    if(caller.refuseThrows)assert.equal(threw,true,'the refusal reaches the caller');
    else if(!threw)caller.refused(ctx,result);
    if(name!=='join')assert.equal(caller.accounts(ctx),before,'nothing moved');
    assert.equal(caller.live(ctx)&&name!=='join',false);
    ctx.storage.refuse=false;
    ctx.save.close();
  });

  test(name+': a failed write is sent again and confirmed, never rewound',async()=>{
    const ctx=campaign();caller.setup(ctx);await confirmSetup(ctx);
    caller.act(ctx);
    ctx.storage.failWrites();
    assert.equal(ctx.save.commitPending,true);
    for(let wait=0;wait<20&&!ctx.storage.posted.length;wait++)await sleep(50);
    assert.ok(ctx.storage.posted.length>0,'the host sent the state again');
    assert.equal(caller.live(ctx),true,'the action stayed applied');
    ctx.storage.ack();
    assert.equal(ctx.save.commitPending,false);
    assert.equal(caller.stored(ctx),true);
    ctx.save.close();
  });

  test(name+': the pilot leaves mid-write; the stored seat has the outcome and a rejoin sees it',async()=>{
    const ctx=campaign();caller.setup(ctx);await confirmSetup(ctx);
    caller.act(ctx);
    ctx.leave(caller.leaver);
    assert.equal(ctx.save.commitPending,true);
    ctx.storage.ack();
    assert.equal(ctx.save.commitPending,false);
    assert.equal(caller.stored(ctx),true,'the stored campaign has the outcome');
    ctx.join(caller.leaver+'-again',caller.leaver);
    const back=ctx.pilot(caller.leaver+'-again');
    assert.ok(back,'rejoined');
    assert.equal(JSON.stringify(back.account.activeRetrofit??null),JSON.stringify(ctx.storedSeat(caller.leaver).account?.activeRetrofit??null));
    assert.equal(back.account.credits,ctx.storedSeat(caller.leaver).account.credits);
    assert.equal(back.account.ore??0,ctx.storedSeat(caller.leaver).account.ore??0);
    ctx.save.close();
  });
}

test('roster seat creation answers only after the write; a refusal leaves no seat',async()=>{
  const ctx=campaign({owned:true});
  const owner=randomBytes(32).toString('hex');
  const pilot=ctx.save.roster.create(owner,'Fresh','meridian-courier');
  assert.ok(pilot?.id);
  let answered=false;ctx.save.settled().then(()=>{answered=true;});
  await sleep(5);assert.equal(answered,false,'the HTTP answer waits for the database');
  ctx.storage.ack();await sleep(0);assert.equal(answered,true);
  assert.equal(Object.values(ctx.storage.stored.seats).some(seat=>seat.name==='Fresh'),true);
  ctx.storage.refuse=true;
  assert.throws(()=>ctx.save.roster.create(owner,'Refused','meridian-courier'),{storageRetry:true});
  assert.equal(ctx.save.roster.list(owner).pilots.some(entry=>entry.name==='Refused'),false,'the refused seat was removed');
  ctx.save.close();
});

test('a commit left unconfirmed past the limit is storage fatal, and waiting callers are told',async()=>{
  const storage=manualStorage();
  let healthy=true;storage.behind.assertHealthy=()=>{if(!healthy)throw Object.assign(new Error('fatal'),{storageFatal:true});};
  const save=openStorageCampaign('fatal',{behind:storage.behind,write:()=>assert.fail()});
  const region=createRegion();save.restore(region);
  assert.ok(save.join(region,'p',saveSeatKey(randomBytes(32).toString('hex')),'P','meridian-courier'));
  const waiting=save.settled();
  healthy=false;// what the channel reports once ACK_WAIT_MS passes without confirmation
  await assert.rejects(waiting,{storageFatal:true});
  assert.equal(region.storageFatal,true);
  assert.equal(save.commitPending,true,'the unconfirmed seat is not in the stored campaign');
  save.close();
});

test('a two-pilot exchange is one payload for both seats: confirmed together by one generation, never stored half-done',async()=>{
  const ctx=campaign();callers.exchange.setup(ctx);await confirmSetup(ctx);
  // Every payload ever posted must hold both sides of the trade or neither (one ore between the two seats).
  const seen=[];
  const post=ctx.storage.behind.commit;
  ctx.storage.behind.commit=ctx.storage.behind.writeBehind=(text,generation)=>{post(text,generation);seen.push(JSON.parse(text));};
  const oreOf=(payload,name)=>payload.seats[ctx.keys.get(name)]?.account?.ore??0;
  callers.exchange.act(ctx);
  assert.equal(callers.exchange.live(ctx),true);
  const generation=ctx.save.committedGeneration;
  let confirmed=false;ctx.save.settled(generation).then(()=>{confirmed=true;});
  ctx.storage.failWrites();// the settlement's write fails: neither seat is stored
  assert.equal(callers.exchange.stored(ctx),false,'no seat stored after the failure');
  for(let wait=0;wait<20&&!ctx.storage.posted.length;wait++)await sleep(50);
  ctx.storage.ack();await sleep(0);
  assert.equal(confirmed,true,'one stored generation confirms the settlement for both seats');
  assert.ok(seen.length>=2,'the settlement and its re-send');
  for(const payload of seen)assert.equal(oreOf(payload,'a')+oreOf(payload,'b'),1,'a payload never has one side of the trade without the other');
  assert.equal(oreOf(ctx.storage.stored,'a'),0);assert.equal(oreOf(ctx.storage.stored,'b'),1);
  ctx.save.close();
});

test('commit diagnostics: a retry, then the confirmation with its send count and wait; a fatal commit is reported once',async()=>{
  const events=[];observeCommits(record=>events.push(record));
  try{
    const ctx=campaign();callers['wing gift'].setup(ctx);await confirmSetup(ctx);
    events.length=0;
    callers['wing gift'].act(ctx);
    ctx.storage.failWrites();
    for(let wait=0;wait<20&&!ctx.storage.posted.length;wait++)await sleep(50);
    ctx.storage.ack();
    const kinds=events.map(event=>event.event);
    assert.deepEqual(kinds,['retry','confirmed']);
    const [retry,confirmed]=events;
    assert.equal(retry.attempts,2);assert.equal(confirmed.attempts,2);assert.equal(confirmed.commits>=1,true);
    assert.ok(Number.isFinite(confirmed.ms)&&confirmed.ms>=0);
    assert.equal(confirmed.generation,ctx.save.committedGeneration);
    ctx.save.close();
    // Fatal: reported once, with the unconfirmed commits.
    events.length=0;
    const storage=manualStorage();
    let healthy=true;storage.behind.assertHealthy=()=>{if(!healthy)throw Object.assign(new Error('fatal'),{storageFatal:true});};
    const save=openStorageCampaign('fatal-diag',{behind:storage.behind,write:()=>assert.fail()});
    const region=createRegion();save.restore(region);
    assert.ok(save.join(region,'p',saveSeatKey(randomBytes(32).toString('hex')),'P','meridian-courier'));
    const waiting=save.settled();healthy=false;
    await assert.rejects(waiting,{storageFatal:true});
    assert.throws(()=>save.tick(region,1),{storageFatal:true});
    assert.deepEqual(events.map(event=>event.event),['fatal']);
    save.close();
  }finally{observeCommits(undefined);}
});
