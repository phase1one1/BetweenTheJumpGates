// Does the harness's page show what the real browser shows? Run it on Windows: node tools/playtest/parity-edge.mjs <port> <folder>
// Edge plays a short script on a disposable host and records every snapshot, every act and its own page at 30 or more moments.
// Then the harness's page (Linux Node) gets the same snapshots and acts at the same times, and the two readings are compared.
import {existsSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';

// Runs in both pages. An act is a key or the first enabled button whose words match.
const act=({key,text,id})=>{
  const target=document.activeElement??document.body;
  if(key){for(const type of ['keydown','keyup'])target.dispatchEvent(new (globalThis.KeyboardEvent??Event)(type,{bubbles:true,cancelable:true,code:key,key:key.replace(/^Key/,'').toLowerCase()}));return true;}
  const root=[...document.querySelectorAll('dialog:modal')].at(-1)??document.body;
  const node=[...root.querySelectorAll('button')].find(row=>!row.disabled&&row.checkVisibility()&&(id?row.id===id:new RegExp(text,'i').test(row.textContent)));
  node?.click();return !!node;
};
// [seconds to wait, act]. After each act the page is read twice.
const script=[
  [1,null],[2,{key:'KeyM'}],[1,{text:'^Close'}],[1,{key:'KeyT'}],[2,{key:'KeyT'}],
  [1,{key:'KeyX'}],[6,null],[2,{text:'Outfitter'}],[1,{text:'^Shield'}],[1,{text:'^Dealer$'}],[1,{text:'Courier shield'}],[2,{text:'Trading post'}],[1,{text:'Contracts terminal'}],
  [2,{text:'News feed'}],[1,{text:'Z.calo'}],[2,{id:'undock'}],[4,null],[3,{key:'KeyM'}],[1,{text:'^Close'}]];
const flat=screen=>({view:screen.view,text:Object.fromEntries(screen.text),marks:screen.marks});

if(process.platform==='win32'){
  const {launchEdge,sleep}=await import('../validation/lib/edge.mjs');
  const {startPlayHost,joinAsPilot,wslPath}=await import('../validation/lib/host.mjs');
  const port=+process.argv[2],out=resolve(process.argv[3]);mkdirSync(out,{recursive:true});
  let host,page;
  try{
    host=await startPlayHost({port});page=await launchEdge({name:'parity',outDir:out,width:1280,height:720});
    const reader=readFileSync(new URL('./screen.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
    if(!await joinAsPilot(page,host.url,'Newcomer',{settleMs:500}))throw Error('Edge did not reach the game');
    await page.js(`(()=>{${reader};const flat=${flat},act=${act};const rows=globalThis.parity=[];let state=globalThis.b5LastState,last=0;
      const keep=row=>rows.push(JSON.stringify({at:performance.now(),...row}));keep({state});
      Object.defineProperty(globalThis,'b5LastState',{configurable:true,get:()=>state,set(value){state=value;if(performance.now()-last>95){last=performance.now();keep({state});}}});
      globalThis.parityRead=()=>(keep({state}),keep({screen:flat(readScreen(document))}));globalThis.parityAct=row=>{keep({act:row});const done=act(row);if(!done)keep({missed:row});return done;};return true;})()`);
    for(const [wait,row] of script){
      if(row)console.log(JSON.stringify(row),await page.js(`parityAct(${JSON.stringify(row)})`));
      await sleep(600);await page.js('parityRead()');await sleep(wait*1000);await page.js('parityRead()');
    }
    await page.shot('last');
    const count=await page.js('parity.length'),rows=[];
    for(let at=0;at<count;at+=20)rows.push(...await page.js(`parity.slice(${at},${at+20})`));
    writeFileSync(join(out,'edge.jsonl'),rows.join('\n'));
    console.log(rows.length+' rows recorded');
  }finally{
    await page?.close();host?.stop();
    rmSync(resolve('apps/client/dist/hosts',String(port)),{recursive:true,force:true});
  }
  const root=wslPath('.'),run=spawnSync('wsl.exe',['--cd',root,'-e',root+'/.toolchain/node-v24.14.0-linux-x64/bin/node','tools/playtest/parity-edge.mjs','compare',wslPath(out)],{stdio:'inherit',env:{...process.env,MSYS_NO_PATHCONV:'1'}});
  process.exit(run.status??1);
}

const out=process.argv[3],{openPage,clock,page,settle}=await import('./browser.mjs'),{readScreen}=await import('./screen.mjs');
if(!existsSync(join(out,'edge.jsonl')))throw Error('No recording in '+out);
const rows=readFileSync(join(out,'edge.jsonl'),'utf8').split('\n').map(row=>JSON.parse(row));
const {document}=openPage(),listeners=new Map();
page.connect=async()=>({sessionId:rows[0].state.pilots[0].id,roomId:'parity',reconnectionToken:'none',send(){},leave(){},onMessage:(type,run)=>listeners.set(type,run),onDrop(){},onReconnect(){},onLeave(){},onError(){}});
const errors=new Map();console.error=(...args)=>{const text=String(args.find(item=>item instanceof Error)?.stack??args.join(' ')).split('\n').slice(0,3).join(' ').slice(0,300);errors.set(text,(errors.get(text)??0)+1);};
await import('../../apps/client/main.js');
for(let i=0;i<10;i++){clock.advance(20);await settle();}
document.getElementById('callsign').value='Newcomer';document.getElementById('launchButton').click();
for(let i=0;i<10&&!listeners.has('state');i++){clock.advance(20);await settle();}
const words=text=>(text??'').replace(/[\d.,:]+/g,'#').replace(/\s+/g,' ').trim(),differences=new Map();
let now=rows[0].at-500,moments=0,same=0;
for(const row of rows){
  while(now<row.at){const step=Math.min(33,row.at-now);clock.advance(step);now+=step;}
  if(row.state){listeners.get('state')(row.state);page.scene.frame();await settle();}
  if(row.act){act(row.act);await settle();}
  if(!row.screen)continue;
  page.scene.frame();await settle();
  const mine=flat(readScreen(document)),theirs=row.screen,found=[];moments++;
  if(mine.view!==theirs.view)found.push(['view',theirs.view,mine.view]);
  for(const area of new Set([...Object.keys(mine.text),...Object.keys(theirs.text)]))if(words(mine.text[area])!==words(theirs.text[area]))found.push([area,theirs.text[area]??'(not shown)',mine.text[area]??'(not shown)']);
  for(const mark of new Set([...Object.keys(mine.marks),...Object.keys(theirs.marks)]))if(words(mine.marks[mark]?.label)!==words(theirs.marks[mark]?.label))found.push([mark+' mark',theirs.marks[mark]?.label??'(not shown)',mine.marks[mark]?.label??'(not shown)']);
  if(!found.length)same++;else console.log(`  ${((row.at-rows[0].at)/1000).toFixed(1)} s ${theirs.view}: ${found.map(item=>item[0]).join(', ')}`);
  for(const [area,edge,harness] of found){const seen=differences.get(area)??{times:0,edge,harness};seen.times++;Object.assign(seen,{edge,harness});differences.set(area,seen);}
}
console.log(`${same} of ${moments} moments read the same`);
for(const [area,row] of [...differences].sort((a,b)=>b[1].times-a[1].times).slice(0,30)){
  let at=0;while(at<row.edge.length&&row.edge[at]===row.harness[at])at++;at=Math.max(0,at-20);
  console.log(`  ${row.times}x ${area}\n     edge:    ${row.edge.slice(at,at+200)}\n     harness: ${row.harness.slice(at,at+200)}`);
}
for(const [text,times] of errors)console.log(`  error ${times}x ${text}`);
process.exit(0);
