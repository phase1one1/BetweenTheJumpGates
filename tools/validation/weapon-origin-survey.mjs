// Survey every hull model against its sim weapon mounts (muzzle hidden under or inside the hull?).
// Build the fixture with the pinned (WSL) node first:
//   wsl.exe --distribution Ubuntu-24.04 --cd <repo> --exec ./.toolchain/node-v24.14.0-linux-x64/bin/node node_modules/vite/bin/vite.js build --config tools/validation/weapon-origin-survey.vite.mjs
// then: node tools/validation/weapon-origin-survey.mjs [out.json]
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
const code=readFileSync(resolve('.tmp/survey/dist/survey.js'),'utf8');
const port='9358',profile=mkdtempSync(resolve(tmpdir(),'b5-survey-'));
const edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--mute-audio','--remote-debugging-port='+port,'--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let targets;for(let i=0;i<40;i++){try{targets=await (await fetch('http://127.0.0.1:'+port+'/json')).json();if(targets.some(t=>t.type==='page'))break;}catch{}await sleep(250);}
const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}};
const send=(method,params={})=>new Promise(r=>{const i=++id;pending.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
const js=async expr=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description??r.result.exceptionDetails.text));return r.result?.result?.value;};
await send('Runtime.enable');
await js(`document.body.innerHTML='<canvas width="300" height="200"></canvas>'`);
await js(code);
const catalog=await js(`window.surveyCatalog`);
const results=[];
for(const [hull,mounts] of catalog){
  try{results.push(await js(`window.surveyHull(${JSON.stringify(hull)},${JSON.stringify(mounts)})`));}
  catch(e){results.push({id:hull,error:String(e.message).slice(0,300)});}
}
ws.close();edge.kill();
if(process.argv[2]){mkdirSync(dirname(resolve(process.argv[2])),{recursive:true});writeFileSync(resolve(process.argv[2]),JSON.stringify(results,null,1));}
for(const r of results){
  if(!r.mounts){console.log(JSON.stringify(r));continue;}
  console.log(r.id,'bounds',JSON.stringify(r.bounds),'bow',JSON.stringify(r.bow));
  console.log('    nose x=0 [y,z]:',JSON.stringify(r.noseProfile));
  for(const m of r.mounts)console.log('   ',m.id,JSON.stringify(m.offset),'ahead',m.blockedAheadBy,'frontZ',m.frontSurfaceZ,'top',m.topSurfaceY,'bot',m.bottomSurfaceY,m.hiddenFromAbove?'HIDDEN-ABOVE':'',m.onUndersideOnly?'UNDERSIDE':'');
}
process.exit(0);
