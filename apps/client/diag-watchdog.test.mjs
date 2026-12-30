import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameWork} from './frame-work.js';
import {createDiagWatchdog,wireBytes,WORK_WAIT_MS,FLUSH_MS,BATCH_MAX,ERROR_QUIET_MS} from './diag-watchdog.js';

function make(extra={}){
  let t=1000;const sent=[];
  const diag=createDiagWatchdog({now:()=>t,wall:()=>0,send:records=>sent.push(records),context:()=>({tick:5,primaryHeld:true,weapon:'rangerNeutron'}),sceneProbe:()=>({activeMeshes:3}),heap:()=>111,...extra});
  return {diag,sent,advance:ms=>{t+=ms;}};
}

test('a frame gap over 250 ms is recorded with context and sent in one batch',()=>{
  const {diag,sent,advance}=make();
  diag.frame();advance(100);diag.frame();
  assert.equal(diag.pending(),0);
  advance(600);diag.frame();
  assert.equal(sent.length,1);
  assert.deepEqual([sent[0][0].kind,sent[0][0].durationMs,sent[0][0].tick,sent[0][0].weapon,sent[0][0].activeMeshes,sent[0][0].usedJSHeapSize],['frame-gap',600,5,'rangerNeutron',3,111]);
});

test('state gaps over 500 ms and errors are recorded; sends are rate limited and batched',()=>{
  const {diag,sent,advance}=make();
  diag.state();advance(400);diag.state();advance(700);diag.state();
  diag.error(new Error('boom'),'frame');
  assert.equal(sent.length,1,'the first flush is immediate');
  assert.deepEqual(sent[0].map(r=>r.kind),['state-gap','error']);
  assert.match(sent[0][1].stack,/boom/);
  for(let i=0;i<30;i++)diag.error(new Error('e'+i));
  assert.equal(sent.length,1,'no second send inside the flush window');
  advance(FLUSH_MS);diag.flush();
  assert.ok(sent[1].length<=BATCH_MAX);
});

test('a loop that never resumes is reported by the timer, and a hidden tab is not',()=>{
  const {diag,sent,advance}=make();
  diag.frame();advance(3000);diag.watch();
  assert.deepEqual([sent[0]?.[0].kind,sent[0]?.[0].ongoing],['frame-gap',true]);
  const hidden=make({hidden:()=>true});
  hidden.diag.frame();hidden.advance(3000);hidden.diag.frame();hidden.diag.watch();
  hidden.diag.flush();
  assert.equal(hidden.sent.length,0);
});

test('a link drop is queued while down and sent with its duration once the snapshot resumes',()=>{
  const {diag,sent,advance}=make();
  diag.frame();diag.state();
  diag.linkDown();advance(4000);diag.watch();diag.error(new Error('while down'),'frame');diag.flush();
  assert.equal(sent.length,0,'nothing is sent while the link is down');
  diag.state();diag.linkUp();
  assert.equal(sent.length,1);
  assert.deepEqual(sent[0].map(r=>r.kind),['error','link-drop']);
  assert.equal(sent[0][1].durationMs,4000);
  diag.linkUp();
  assert.equal(diag.pending(),0,'a second linkUp records nothing');
});

test('an action the host answers after 2 s is recorded as slow, a quick one is not',()=>{
  let docked=true;
  const {diag,sent,advance}=make();
  diag.action('departure',()=>!docked);
  advance(500);diag.state();diag.flush();
  assert.equal(sent.length,0);
  advance(2000);diag.watch();
  const first=sent.flat().find(r=>r.kind==='slow-action');
  assert.deepEqual([first.source,first.ongoing],['departure',true]);
  advance(1500);docked=false;diag.state();diag.flush();
  const last=sent.flat().filter(r=>r.kind==='slow-action').at(-1);
  assert.deepEqual([last.kind,last.source,last.ended,last.durationMs],['slow-action','departure',true,4000]);
  const quick=make();
  quick.diag.action('bondedStorage');quick.advance(300);quick.diag.answered('bondedStorage');quick.advance(5000);quick.diag.watch();quick.diag.flush();
  assert.equal(quick.sent.length,0);
});

function memoryStore(){let value=null;return {get:()=>value,set:v=>{value=v;},remove:()=>{value=null;},peek:()=>value};}

test('a page that froze leaves a heartbeat; the next page in the tab reports a client-hang with the last action and panel', () => {
  const store=memoryStore();let wall=1_000_000;
  const first=createDiagWatchdog({now:()=>wall,wall:()=>wall,store:()=>store,panel:()=>'port:outfitter'});
  first.action('departure');first.watch();wall+=1000;first.watch();
  assert.match(store.peek(),/"last":"departure"/);
  wall+=45_000; // the tab hung: no more beats, no pagehide
  const sent=[];
  const next=createDiagWatchdog({now:()=>wall,wall:()=>wall,store:()=>store,send:r=>sent.push(r)});
  next.reportHang();
  assert.deepEqual([sent[0][0].kind,sent[0][0].source,sent[0][0].panel,sent[0][0].durationMs],['client-hang','departure','port:outfitter',45_000]);
  next.reportHang();assert.equal(sent.length,1,'reported once');
});

test('a clean pagehide, a stale heartbeat or a broken store report nothing', () => {
  const store=memoryStore();let wall=2_000_000;
  const a=createDiagWatchdog({now:()=>wall,wall:()=>wall,store:()=>store});
  a.watch();a.cleanExit();wall+=1000;
  const sent=[];
  createDiagWatchdog({now:()=>wall,wall:()=>wall,store:()=>store,send:r=>sent.push(r)}).reportHang();
  assert.equal(sent.length,0);
  const b=createDiagWatchdog({now:()=>wall,wall:()=>wall,store:()=>store});b.watch();wall+=60*60*1000;
  createDiagWatchdog({now:()=>wall,wall:()=>wall,store:()=>store,send:r=>sent.push(r)}).reportHang();
  assert.equal(sent.length,0,'an hour old is not a hang');
  const broken=createDiagWatchdog({store:()=>{throw new Error('blocked');}});
  broken.watch();broken.reportHang();broken.cleanExit();
});

// Growth and churn alarms
const MIN=60*1000;
function growing(values,extra={}){
  let i=0;const m=make({domNodes:()=>values[Math.min(i,values.length-1)],sceneProbe:()=>({totalMeshes:100}),heap:()=>1e6,panel:()=>'port:outfitter',...extra});
  return {...m,step:()=>{m.advance(MIN);m.diag.watch();i++;}};
}
test('a counter that rises across the whole 10-minute window is recorded once as growth, then stays quiet',()=>{
  const sent=[],{step}=growing(Array.from({length:40},(_,i)=>1000+i*50),{send:r=>sent.push(...r)});
  for(let i=0;i<10;i++)step();
  assert.equal(sent.length,0,'not enough samples yet');
  step();assert.equal(sent.filter(r=>r.kind==='growth').length,1);
  for(let i=0;i<9;i++)step();
  assert.equal(sent.filter(r=>r.kind==='growth').length,1,'quiet for 10 minutes');
});
test('the growth record names the counter, start, end and panel',()=>{
  const sent=[];
  const {diag,step}=growing(Array.from({length:40},(_,i)=>1000+i*50),{send:r=>sent.push(...r)});
  for(let i=0;i<11;i++)step();
  diag.flush();
  const record=sent.find(r=>r.kind==='growth');
  assert.ok(record);assert.equal(record.counter,'nodes');assert.equal(record.start,1000);assert.equal(record.end,1500);assert.equal(record.panel,'port:outfitter');
});
test('a counter that dips, stays flat or grows too little is not growth',()=>{
  for(const series of [Array.from({length:12},(_,i)=>1000+i*50-(i===5?200:0)),Array(12).fill(1000),Array.from({length:12},(_,i)=>1000+i*2)]){
    const {diag,step}=growing(series);
    for(let i=0;i<12;i++)step();
    assert.equal(diag.pending(),0);
  }
});
test('a screen that rebuilds more than 5 times a second for 2 s records one churn line naming it',()=>{
  const sent=[];const {diag,advance}=make({send:r=>sent.push(...r),panel:()=>'port:market'});
  for(let i=0;i<10;i++){diag.noteRedraw('port-desk:market','account');advance(200);}
  diag.flush();assert.equal(sent.filter(r=>r.kind==='churn').length,0,'5 a second is allowed');
  for(let i=0;i<14;i++){diag.noteRedraw('port-desk:market','account,missionSystem');advance(100);}
  diag.flush();
  const churn=sent.filter(r=>r.kind==='churn');
  assert.equal(churn.length,1,'one record, then quiet');assert.equal(churn[0].source,'port-desk:market');assert.equal(churn[0].panel,'port:market');assert.match(churn[0].message,/missionSystem/);
});
test('the growth and churn helpers never throw',()=>{
  const {diag,advance}=make({panel:()=>{throw new Error('x');},send:()=>{throw new Error('x');}});
  for(let i=0;i<30;i++){diag.noteRedraw(i%2?'a':'b');advance(50);}
  assert.doesNotThrow(()=>diag.noteRedraw(undefined));
  assert.doesNotThrow(()=>{for(let i=0;i<15;i++)diag.watch();});
  const bad=createDiagWatchdog({sceneProbe:()=>{throw new Error('x');},domNodes:()=>{throw new Error('x');},heap:()=>{throw new Error('x');}});
  assert.doesNotThrow(()=>bad.watch());
});

test('a window error without an error object still records its file and line (CLI-4)',()=>{
  const {diag,sent}=make();
  diag.error('ResizeObserver loop completed','window.onerror','outfitter.js:51:12');diag.flush();
  const record=sent[0][0];
  assert.equal(record.source,'window.onerror');
  assert.match(record.stack,/^outfitter\.js:51:12\n/);
});

const SERVER_LIMIT=8*1024;// maxPayload in apps/server/main.mjs
test('an error that comes back every frame is sent once a minute with its count, and no message reaches the server limit',()=>{
  const wide='\u20ac'.repeat(700);// three bytes each
  const context=()=>({tick:123456,systemId:'s'.repeat(64),weapon:'w'.repeat(64),targetId:'t'.repeat(64),primaryHeld:true});
  const {diag,sent,advance}=make({context});
  const same=Object.assign(new Error(wide),{stack:wide});
  for(let i=0;i<60*90;i++){diag.error(same,'state');diag.frame();advance(1000/60);}
  diag.flush();
  const errors=sent.flat().filter(r=>r.kind==='error');
  assert.equal(errors.length,2);assert.equal(errors[0].count,undefined);assert.ok(Math.abs(errors[1].count-ERROR_QUIET_MS*60/1000)<3);
  // A different error in every frame cannot fill a message either; what does not fit goes later.
  const flood=make({context});
  for(let i=0;i<60*30;i++){flood.diag.error(Object.assign(new Error(i+wide),{stack:i+wide}),'state');flood.diag.frame();flood.advance(1000/60);}
  for(let i=0;i<40;i++)flood.diag.flush();
  assert.ok(flood.sent.length>5);assert.equal(flood.diag.pending(),0);
  for(const batch of [...sent,...flood.sent]){assert.ok(batch.length>0&&batch.length<=BATCH_MAX);assert.ok(wireBytes(batch)<SERVER_LIMIT-512);}
});

test('one record too large for any message is dropped and does not block the ones behind it',()=>{
  let huge=true;const {diag,sent}=make({context:()=>huge?{targetId:'x'.repeat(20000)}:{}});
  diag.linkDown();diag.error(new Error('huge'));huge=false;diag.error(new Error('small'));diag.linkUp();
  assert.deepEqual(sent.flat().map(r=>r.message),['small',undefined]);
});

test('a stall says how long the page was at work, once the browser has reported it',()=>{
  const seen=[],{diag,sent,advance}=make({work:(from,to)=>{seen.push([from,to]);return {busyMs:40,message:'build@main.js:9 40 ms'};}});
  diag.frame();advance(900);diag.frame();
  assert.equal(sent.length,0,'the browser has not reported yet');
  advance(WORK_WAIT_MS);diag.watch();
  assert.deepEqual([sent[0][0].kind,sent[0][0].durationMs,sent[0][0].busyMs,sent[0][0].message],['frame-gap',900,40,'build@main.js:9 40 ms']);
  assert.deepEqual(seen,[[1000,1900]]);
});

test('long tasks count only for the part inside the stall, and the longest scripts are named',()=>{
  const feeds={};
  class Observer{static supportedEntryTypes=['longtask','long-animation-frame'];constructor(tell){this.tell=tell;}observe({type}){feeds[type]=entries=>this.tell({getEntries:()=>entries});}}
  const {work}=createFrameWork({Observer});
  assert.deepEqual(work(0,1000),{busyMs:0});
  feeds.longtask([{startTime:900,duration:300},{startTime:1500,duration:100}]);
  const script=(startTime,duration,sourceFunctionName)=>({startTime,duration,sourceFunctionName,sourceURL:'http://host/assets/main-1.js?key=x',sourceCharPosition:7});
  feeds['long-animation-frame']([{startTime:900,duration:800,scripts:[script(1000,150,'paint'),script(1500,90,'link'),script(1600,5,'tiny')]}]);
  assert.deepEqual(work(1000,2000),{busyMs:300,message:'paint@main-1.js:7 150 ms; link@main-1.js:7 90 ms'});
  assert.equal(createFrameWork({Observer:undefined}).work(0,1),null);
});
