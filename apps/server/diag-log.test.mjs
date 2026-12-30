import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,existsSync,writeFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDiagLog,diagLogPath,cleanClientRecord,MAX_BYTES} from './diag-log.mjs';

const lines=async log=>{await log.flush();return readFileSync(log.file,'utf8').trim().split('\n').map(line=>JSON.parse(line));};
const nextFire=()=>new Promise(setImmediate); // the steps of one timer fire all run before this
function setup(extra={}){
  const dir=mkdtempSync(join(tmpdir(),'b5-diag-'));
  const env={B5_DIAG_DIR:dir,B5_DEV_SAVE:'my save/../x',...extra};
  return {dir,env,done:()=>rmSync(dir,{recursive:true,force:true})};
}

test('growth, churn and client-hang records are kept with their fields, unchanged',()=>{
  const growth={kind:'growth',counter:'nodes',start:1000,end:1500,panel:'port:outfitter',source:'nodes',materials:12};
  assert.deepEqual(cleanClientRecord(growth),growth);
  const stall={kind:'frame-gap',durationMs:900,busyMs:40,message:'build@main.js:9 40 ms',gpu:'ANGLE (NVIDIA)'};
  assert.deepEqual(cleanClientRecord(stall),stall);
  const churn={kind:'churn',source:'port-desk:market',count:14,panel:'port:market',message:'account'};
  assert.deepEqual(cleanClientRecord(churn),churn);
  assert.equal(cleanClientRecord({kind:'client-hang',source:'press',panel:'flight',durationMs:5000}).panel,'flight');
});

test('log path sanitises the save name',()=>{
  const {dir,env,done}=setup();
  assert.equal(diagLogPath(env),join(dir,'my_save____x.jsonl'));
  assert.ok(diagLogPath({B5_DIAG_DIR:dir}).endsWith('temporary.jsonl'));
  done();
});

test('client records are validated, size limited and written with pilot and save',async()=>{
  const {env,done}=setup();
  const log=createDiagLog({env,now:()=>new Date('2026-11-28T00:00:00Z')});
  const written=log.clientDiag([
    {kind:'frame-gap',durationMs:812.4,tick:99,systemId:'epsilon',primaryHeld:true,weapon:'rangerNeutron',targetId:'rock-1',targetKind:'asteroids',activeMeshes:40,junk:'x'},
    {kind:'error',message:'m'.repeat(5000),stack:'s'.repeat(5000),source:'frame'},
    {kind:'bogus'},null,'text',{kind:'state-gap',durationMs:'NaN'}
  ],'Kosh');
  assert.equal(written,3);
  const rows=await lines(log);
  assert.equal(rows.length,3);
  assert.deepEqual([rows[0].kind,rows[0].pilot,rows[0].save,rows[0].weapon,rows[0].durationMs,rows[0].time],['frame-gap','Kosh','my save/../x','rangerNeutron',812.4,'2026-11-28T00:00:00.000Z']);
  assert.equal('junk' in rows[0],false);
  assert.equal(rows[1].message.length,300);
  assert.equal(rows[1].stack.length,600);
  assert.equal('durationMs' in rows[2],false);
  assert.equal(log.clientDiag('not an array','Kosh'),0);
  assert.equal(log.clientDiag(Array.from({length:50},()=>({kind:'frame-gap',durationMs:300})),'K'),20);
  await log.flush();
  done();
});

test('only slow server ticks and checkpoints are logged',async()=>{
  const {env,done}=setup();
  const log=createDiagLog({env});
  log.serverTick(10);log.serverTick(150);log.checkpoint(10);log.checkpoint(80);
  const slow=log.timeTick(()=>{const end=performance.now()+120;while(performance.now()<end);return 7;});
  assert.equal(slow(),7);
  const rows=await lines(log);
  assert.deepEqual(rows.map(row=>row.kind),['server-tick','checkpoint','server-tick']);
  assert.ok(rows[2].durationMs>=100);
  done();
});

test('time between server ticks is measured separately from callback runtime',async t=>{
  const {env,done}=setup();
  t.after(done);
  let time=0;
  const log=createDiagLog({env});
  t.mock.method(performance,'now',()=>time);
  const tick=log.timeTick(duration=>{time+=duration;});
  tick(180);await nextFire();
  time+=33;
  tick(5);await nextFire();
  time+=600;
  tick(5);
  const rows=await lines(log);
  assert.deepEqual(rows.map(({kind,durationMs})=>[kind,durationMs]),[
    ['server-tick',180],['server-tick-gap',600]
  ]);
});

test('rooms that step in one timer fire share one line, and a replay that takes the time is named',async t=>{
  const {env,done}=setup();
  t.after(done);
  let time=0;
  t.mock.method(performance,'now',()=>time);
  const spend=duration=>{time+=duration;},campaign=createDiagLog({env,room:'epsilon'}),replay=createDiagLog({env,room:'campaign-replay'});
  const a=campaign.timeTick(spend),b=replay.timeTick(spend);
  // Each room alone stays under the limit; together they hold the process up.
  a(30);a(30);b(40);b(40);await nextFire();
  time+=20;a(30);b(40);await nextFire();
  // A room that opens after a quiet hour is no stall, and an error in a step still closes its fire.
  time+=3_600_000;replay.timeTick(spend)(5);await nextFire();
  const broken=campaign.timeTick(()=>{time+=150;throw new Error('step');});assert.throws(broken,/step/);await nextFire();
  campaign.serverError(new Error('x'),'tick');
  const rows=await lines(campaign);
  assert.deepEqual(rows.map(({kind,room,durationMs,steps,rooms})=>[kind,room,durationMs,steps,rooms]),[
    ['server-tick','campaign-replay',140,4,{'campaign-replay':80,epsilon:60}],
    ['server-tick','epsilon',150,1,undefined],
    ['server-error','epsilon',undefined,undefined,undefined]
  ]);
});

test('a slow fire says which part of the steps took it, its longest step and the processor time it had',async t=>{
  const {env,done}=setup();
  t.after(done);
  let time=0;
  t.mock.method(performance,'now',()=>time);
  const log=createDiagLog({env,room:'epsilon'}),tick=log.timeTick((region,save)=>{time+=region;log.phase('region');time+=save;log.phase('save');});
  tick(30,0);tick(20,90);await nextFire();
  time+=33;tick(120,0);log.phase('late');await nextFire();
  const rows=await lines(log);
  assert.deepEqual(rows.map(({longestStepMs,phases})=>[longestStepMs,phases]),[[110,{save:90,region:50}],[120,{region:120,save:0}]]);
  assert.ok(rows.every(row=>Number.isFinite(row.cpuMs)));
});

test('a slow fire names the star systems and the parts of their step that took it, and how long memory was being cleared up',async t=>{
  const {env,done}=setup();
  t.after(done);
  let time=0;
  t.mock.method(performance,'now',()=>time);
  const log=createDiagLog({env,room:'epsilon'});
  const tick=log.timeTick(()=>{
    for(const [system,part,ms] of [['narn','traffic',10],['narn','weapons',60],['brakir','traffic',40]]){time+=ms;log.part(system,part);}
    log.phase('region');time+=20;log.phase('missions');
  });
  tick();log.part('narn','late');await nextFire();
  const [row]=await lines(log);
  assert.deepEqual(row.systems,{narn:70,brakir:40});assert.deepEqual(row.parts,{weapons:60,traffic:50});
  assert.deepEqual(row.phases,{region:110,missions:20});assert.ok(Number.isFinite(row.gcMs));
});

test('time spent clearing up memory inside a slow fire is on its line',async t=>{
  const {env,done}=setup();
  t.after(done);
  const log=createDiagLog({env,room:'epsilon'});let kept;
  await nextFire();
  log.timeTick(()=>{const end=performance.now()+130;while(performance.now()<end)kept=Array.from({length:20000},(_,i)=>({i,kept:kept?.[i]?.i}));})();await nextFire();
  const [row]=await lines(log);
  assert.ok(row.gcMs>0&&row.gcMs<row.durationMs,'gcMs '+row.gcMs);
});

test('a slow checkpoint records its phases and payload size, finite numbers only',async()=>{
  const {env,done}=setup();
  const log=createDiagLog({env});
  log.checkpoint(70,{path:'behind',payloadKB:2021,buildMs:9.04,serializeMs:58.33,writeMs:1.2});
  log.checkpoint(90,{path:'other',payloadKB:NaN,buildMs:Infinity,serializeMs:'x',writeMs:80});
  log.checkpoint(60);
  const rows=await lines(log);
  assert.deepEqual(rows[0],{...rows[0],kind:'checkpoint',durationMs:70,path:'behind',payloadKB:2021,buildMs:9,serializeMs:58.3,writeMs:1.2});
  assert.deepEqual(Object.keys(rows[1]).filter(key=>!['time','save'].includes(key)).sort(),['durationMs','kind','writeMs']);
  assert.equal(rows[2].kind,'checkpoint');
  done();
});

test('async commits: every retry and fatal, slow or retried confirmations only, finite numbers only',async()=>{
  const {env,done}=setup();
  const log=createDiagLog({env});
  log.commit({event:'confirmed',path:'commit',generation:5,commits:1,attempts:1,ms:40});    // normal: not logged
  log.commit({event:'confirmed',path:'behind',generation:9,commits:3,attempts:1,ms:620.44});
  log.commit({event:'retry',path:'commit',generation:12,commits:1,attempts:2,ms:NaN});
  log.commit({event:'confirmed',path:'commit',generation:13,commits:1,attempts:2,ms:30});    // retried: logged even though fast
  log.commit({event:'fatal',path:'commit',generation:14,commits:2,attempts:3,ms:9100});
  log.commit({event:'bogus'});log.commit(null);
  const rows=await lines(log);
  assert.deepEqual(rows.map(row=>row.kind),['commit-confirmed','commit-retry','commit-confirmed','commit-fatal']);
  assert.deepEqual(rows[0],{...rows[0],path:'behind',generation:9,commits:3,attempts:1,ms:620.4});
  assert.equal('ms' in rows[1],false);
  assert.equal(rows[3].attempts,3);
  done();
});

test('a pre-capped file rotates on the next write and the log can be turned off',async()=>{
  const {env,done}=setup();
  const warnings=[];
  const log=createDiagLog({env,warn:message=>warnings.push(message)});
  writeFileSync(log.file,'x'.repeat(MAX_BYTES));
  log.serverTick(500);log.serverTick(500);await log.flush();
  assert.equal(statSync(log.file+'.1').size,MAX_BYTES);
  assert.equal((await lines(log)).length,2);
  assert.equal(warnings.length,0);
  const off=createDiagLog({env:{...env,B5_DIAG_LOG:'0'}});
  assert.equal(off.enabled,false);
  assert.equal(off.clientDiag([{kind:'error'}]),undefined);
  done();
});

test('warm rotation retains complete ordered records from shared writers within two files',async()=>{
  const {env,done}=setup();
  const a=createDiagLog({env}),b=createDiagLog({env});
  const error={message:'m'.repeat(300),stack:'s'.repeat(1200)};
  // Flush in batches to exercise many rotations without overflowing the bounded queue.
  for(let i=0;i<10000;i++){
    (i%2?a:b).serverError(error,String(i),'pilot');
    if(i%400===399)await a.flush();
  }
  await b.flush();
  assert.ok(statSync(a.file).size<=MAX_BYTES);
  assert.ok(statSync(a.file+'.1').size<=MAX_BYTES);
  assert.equal(existsSync(a.file+'.2'),false);
  const rows=[a.file+'.1',a.file].flatMap(file=>readFileSync(file,'utf8').trim().split('\n').map(JSON.parse));
  assert.ok(rows.length>0&&rows.length<10000);
  assert.equal(Number(rows.at(-1).where),9999);
  for(let i=1;i<rows.length;i++)assert.equal(Number(rows[i].where),Number(rows[i-1].where)+1);
  done();
});

test('buffer pressure drops whole records rather than growing without limit',async()=>{
  const {env,done}=setup();
  const warnings=[];
  const log=createDiagLog({env,warn:message=>warnings.push(message)});
  const error={message:'m'.repeat(300),stack:'s'.repeat(1200)};
  for(let i=0;i<6000;i++)log.serverError(error,String(i),'pilot');
  await log.flush();
  const rows=await lines(log);
  assert.ok(rows.length>0&&rows.length<6000);
  assert.ok(statSync(log.file).size<=MAX_BYTES);
  assert.match(warnings[0],/buffer full/);
  done();
});

test('a persistent write failure warns once across successive drains',async()=>{
  const {dir,done}=setup();
  const blocked=join(dir,'not-a-directory');writeFileSync(blocked,'x');
  const warnings=[];
  const log=createDiagLog({env:{B5_DIAG_DIR:blocked},warn:message=>warnings.push(message)});
  log.serverTick(500);await log.flush();
  log.serverTick(500);await log.flush();
  assert.equal(warnings.length,1);
  done();
});

test('flush on either logger waits for the shared current queue',async()=>{
  const {env,done}=setup();
  const a=createDiagLog({env}),b=createDiagLog({env});
  a.serverTick(101);await a.flush();
  b.serverTick(102);await a.flush();
  assert.deepEqual((await lines(b)).map(row=>row.durationMs),[101,102]);
  done();
});

test('a client may send one diagnostic message every 2 seconds; others are dropped (SRV-7)',async()=>{
  const {env,done}=setup();
  let time=Date.parse('2026-12-01T00:00:00Z');
  const log=createDiagLog({env,now:()=>new Date(time)});
  const record=[{kind:'frame-gap',durationMs:300}];
  assert.equal(log.clientDiag(record,'Kosh','a'),1);
  assert.equal(log.clientDiag(record,'Kosh','a'),0);
  assert.equal(log.clientDiag(record,'Kosh','b'),1);
  time+=1999;assert.equal(log.clientDiag(record,'Kosh','a'),0);
  time+=1;assert.equal(log.clientDiag(record,'Kosh','a'),1);
  assert.equal((await lines(log)).length,3);
  done();
});

test('log lines are buffered, then appended by flush or the short timer (SRV-7)',async()=>{
  const {env,done}=setup();
  const log=createDiagLog({env});
  log.serverTick(500);
  assert.equal(existsSync(log.file),false);
  await log.flush();
  assert.equal((await lines(log)).length,1);
  log.serverTick(500);
  await new Promise(resolve=>setTimeout(resolve,600));
  assert.equal(readFileSync(log.file,'utf8').trim().split('\n').length,2);
  done();
});

test('cleanClientRecord drops unknown kinds',()=>{
  assert.equal(cleanClientRecord({kind:'server-tick'}),null);
  assert.equal(existsSync(join(tmpdir(),'never')),false);
});
