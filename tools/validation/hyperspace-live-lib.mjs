// Shared helpers for the live hyperspace checks (hyperspace-live-edge.mjs): headless Edge over CDP, no Playwright.
import {seedEdgeProfile} from './lib/edge-profile.mjs';
import {spawn} from 'node:child_process';
import {writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export class Page {
  constructor(name,port,outDir,{width=1400,height=900,mobile=false}={}) {Object.assign(this,{name,port,outDir:resolve(outDir),width,height,mobile,errors:[],logs:[],id:0,pending:new Map()});mkdirSync(this.outDir,{recursive:true});}
  async open(url) {
    const {port,name}=this;
    this.edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--mute-audio','--remote-debugging-port='+port,'--user-data-dir='+seedEdgeProfile(resolve(tmpdir(),'b5-live-'+name+'-'+port)),'--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','about:blank'],{stdio:'ignore'});
    let targets;for(let i=0;i<120;i++){try{targets=await (await fetch('http://127.0.0.1:'+port+'/json')).json();if(targets.some(t=>t.type==='page'))break;}catch{}await sleep(250);}
    this.ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>this.ws.onopen=r);
    this.ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}
      else if(m.method==='Runtime.exceptionThrown')this.errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
      else if(m.method==='Runtime.consoleAPICalled'&&['error','assert'].includes(m.params.type))this.errors.push('console.'+m.params.type+' '+m.params.args.map(a=>a.value??a.description).join(' '));};
    await this.send('Page.enable');await this.send('Runtime.enable');
    await this.send('Emulation.setDeviceMetricsOverride',{width:this.width,height:this.height,deviceScaleFactor:1,mobile:this.mobile});
    await this.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
    // Log every vortex collapse the gate view reports (kind shown), wrapping whatever flight-audio.js registers.
    await this.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{window.__col=[];let hooks;Object.defineProperty(globalThis,'b5GateAudio',{configurable:true,get(){return {collapse(a){window.__col.push({kind:a?.kind,reduced:a?.reduced,at:Math.round(performance.now())});return hooks?.collapse?.(a);}};},set(v){hooks=v;}});})()`});
    // Bot hook: while window.__botOn is true the page's own 'input' messages are dropped, so a script can fly with botInput().
    await this.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const send=WebSocket.prototype.send;const pat=[0x69,0x6e,0x70,0x75,0x74];
      WebSocket.prototype.send=function(d){if(window.__botOn&&!window.__mine&&d&&d.byteLength&&d.byteLength<400){const b=new Uint8Array(d.buffer||d);outer:for(let i=0;i<Math.min(b.length-4,12);i++){for(let j=0;j<5;j++)if(b[i+j]!==pat[j])continue outer;return;}}return send.call(this,d);};})()`});
    await this.send('Page.navigate',{url});
  }
  send(method,params={}) {return new Promise(r=>{const i=++this.id;this.pending.set(i,r);this.ws.send(JSON.stringify({id:i,method,params}));});}
  async js(expr) {const r=await this.send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)return {__error:r.result.exceptionDetails.exception?.description??r.result.exceptionDetails.text};return r.result?.result?.value;}
  async shot(name) {const r=await this.send('Page.captureScreenshot',{format:'png'});writeFileSync(this.outDir+'/'+name+'.png',Buffer.from(r.result.data,'base64'));console.log('  shot',name);}
  async waitFor(expr,ms=30000) {const t=Date.now();while(Date.now()-t<ms){if(await this.js(expr)===true||await this.js(expr)===1)return true;await sleep(250);}return false;}
  async key(down,k,code,vk) {return this.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:k,code,windowsVirtualKeyCode:vk});}
  async tap(k,code,vk,ms=80) {await this.key(true,k,code,vk);await sleep(ms);await this.key(false,k,code,vk);}
  async launch(callsign) {
    await this.waitFor(`!!document.querySelector('#callsign')`);
    await this.js(`(()=>{const i=document.querySelector('#callsign');i.value=${JSON.stringify(callsign)};i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await this.waitFor(`!document.querySelector('#launchButton').disabled`);
    await this.js(`document.querySelector('#launchButton').click()`);
    return this.waitFor(`document.body.classList.contains('flying-pointer')||!!globalThis.b5LastState`,60000);
  }
  state() {return this.js(`JSON.stringify(globalThis.b5LastState??null)`).then(v=>v?JSON.parse(v):null);}
  async hyper() {const s=await this.js(`JSON.stringify(globalThis.b5LastState?.hyper??null)`);return s?JSON.parse(s):null;}
  send_(type,message) {return this.js(`(()=>{window.__mine=true;try{globalThis.b5Send(${JSON.stringify(type)},${JSON.stringify(message??null)});}finally{window.__mine=false;}})()`);}
  botOn(on=true) {return this.js('window.__botOn='+on);}
  botInput(i) {return this.js('(()=>{window.__mine=true;try{globalThis.b5Send("input",'+JSON.stringify({seq:Math.floor(Date.now()%1e9),flightAssist:true,drift:false,thrust:0,strafe:0,lift:0,turn:0,look:0,roll:0,brake:false,fire:false,kinetic:false,pdTarget:'',interact:false,choice:'',power:'',...i})+');}finally{window.__mine=false;}})()');}
  fps(ms=3000) {return this.js(`new Promise(r=>{let n=0;const t=performance.now();(function f(){n++;if(performance.now()-t<${ms})requestAnimationFrame(f);else r(n/${ms/1000});})();})`);}
  close() {try{this.ws.close();}catch{}this.edge?.kill();}
}
// Plot the shortest course with at least `minStops` stops from the star chart (as a player would). Returns the course text.
export async function plotFromChart(p,minStops=4,pick='shortest') {
  await p.js(`document.querySelector('#openAtlas').click()`);await sleep(800);
  const options=await p.js(`[...document.querySelector('#atlasSystems').options].map(o=>o.value)`);
  const found=[];
  for(const value of options) {
    await p.js(`(()=>{const s=document.querySelector('#atlasSystems');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change'));})()`);
    const course=await p.js(`document.querySelector('#atlasCourse').textContent`);
    const stops=(course||'').split('→').length;
    if(stops>=minStops)found.push({value,stops,course});
    await p.js(`document.querySelector('#atlasCancel').click()`);
  }
  found.sort((a,b)=>a.stops-b.stops);
  const chosen=pick==='shortest'?found[0]:found[found.length-1];
  if(!chosen){await p.js(`document.querySelector('#atlas').close()`);return null;}
  await p.js(`(()=>{const s=document.querySelector('#atlasSystems');s.value=${JSON.stringify(chosen.value)};s.dispatchEvent(new Event('change'));})()`);
  await sleep(600);await p.js(`document.querySelector('#atlas').close()`);await sleep(400);
  return chosen;
}
export const clickText=(p,t)=>p.js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.innerText.trim().startsWith(${JSON.stringify(t)}));if(!b)return false;b.click();return true;})()`);
export async function testModeOn(p) {
  await p.js(`(()=>{const c=document.querySelector('#testMode');if(c&&!c.disabled&&!c.checked){c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));}})()`);await sleep(1500);
}
// Buy a drive through the ordinary port order: Test mode on (0 cr), dock, buyOutfit, depart. Returns the receipt.
export async function buyDrive(p,outfitId) {
  await testModeOn(p);
  await clickText(p,'Request docking');
  const docked=await p.waitFor(`!!globalThis.b5LastState?.pilots?.find(x=>x.account)?.docked`,20000);
  p.send_('portOrder',{id:Math.floor(Date.now()/1000),action:'buyOutfit',outfitId});await sleep(1500);
  const me=(await p.state()).pilots.find(x=>x.account);
  const receipt=me?.account?.receipt;
  await clickText(p,'Request departure');await sleep(2500);
  return {docked,receipt};
}
// Fly the ship to a site with the same guidance maths as the G assist (main.js), through the bot channel. Returns true when in range.
import {interactionRadius,withinSiteRange} from '../../packages/sim/flight.mjs';
export async function flyTo(p,pickSite,ms=150000) {
  await p.botOn(true);
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const t0=Date.now();let seq=Math.floor(Date.now()%1e9);
  while(Date.now()-t0<ms) {
    const st=await p.state();const me=st.pilots.find(x=>x.account);const site=pickSite(st);
    if(!me||!site){await sleep(300);continue;}
    if(me.docked||me.jump){await sleep(300);continue;}
    const arrived=withinSiteRange(me,site)&&me.speed<20;
    if(arrived){await p.botInput({brake:true,seq:++seq});return true;}
    const x=site.x-me.x,y=site.y-me.y,z=site.z-me.z;
    const v=Math.atan2(x,z)-me.yaw,yaw=Math.atan2(Math.sin(v),Math.cos(v)),pitch=Math.atan2(y,Math.hypot(x,z))-me.pitch;
    const cs=Math.cos(me.roll||0),sn=Math.sin(me.roll||0);
    const range=Math.hypot(x,y,z),standoff=Math.max(0,interactionRadius(site)-12),remaining=Math.max(0,range-standoff);
    const safe=Math.sqrt(2*Math.max(1,me.ratedAcceleration)*remaining)*.78;
    let thrust=1,brake=false;
    if(withinSiteRange(me,site)||me.speed>safe){thrust=0;brake=true;}
    else if(Math.hypot(yaw,pitch)>.15){thrust=0;brake=me.speed>12;}
    await p.botInput({seq:++seq,turn:clamp(yaw*2.6*cs-pitch*3*sn,-1,1),look:clamp(pitch*3*cs+yaw*2.6*sn,-1,1),thrust,brake});
    await sleep(90);
  }
  return false;
}
