// Headless Edge: the jump look end to end. Plots a multi-hop course from the star chart and photographs every moment:
// gate priming and activation, the orange entry vortex, hyperspace (several moments, steering, forced optional fields), the blue exit
// vortex and the emergence at the far gate. Desktop first, then a 390 px phone.
// Usage: node hyperspace-look-edge.mjs <url> <outDir> [port=9361] [--phone-only|--desktop-only] [--reduced]
// The host must be a disposable one: node scripts/play.mjs --lan --port <free 2770-2799, not 2644> --temporary --build
import {seedEdgeProfile} from './lib/edge-profile.mjs';
import {spawn} from 'node:child_process';
import {writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
const args=process.argv.slice(2).filter(a=>!a.startsWith('--')),flags=new Set(process.argv.slice(2).filter(a=>a.startsWith('--')));
const [url,outDir,basePort='9361']=args;
const prefix=flags.has('--reduced')?'reduced-':'';mkdirSync(outDir,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const results=[];const check=(name,ok,detail='')=>{results.push({name,ok:!!ok});console.log((ok?'PASS ':'FAIL ')+name+(detail?' · '+detail:''));};

async function run(tag,width,height,mobile,port) {
  const edge=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--mute-audio','--remote-debugging-port='+port,'--user-data-dir='+seedEdgeProfile(tmpdir().replace(/\\/g,'/')+'/b5-look-edge-'+port),'--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-first-run','about:blank'],{stdio:'ignore'});
  let targets;for(let i=0;i<120;i++){try{targets=await (await fetch('http://127.0.0.1:'+port+'/json')).json();if(targets.some(t=>t.type==='page'))break;}catch{}await sleep(250);}
  const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pending=new Map(),errors=[];
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push('console.error '+m.params.args.map(a=>a.value??a.description).join(' '));};
  const send=(method,params={})=>new Promise(r=>{const i=++id;pending.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
  const js=async expr=>(await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true})).result?.result?.value;
  const shot=async name=>{const r=await send('Page.captureScreenshot',{format:'png'});writeFileSync(outDir+'/'+prefix+tag+'-'+name+'.png',Buffer.from(r.result.data,'base64'));console.log('  shot',tag+'-'+name);};
  const waitFor=async(expr,ms=30000)=>{const t=Date.now();while(Date.now()-t<ms){if(await js(expr))return true;await sleep(300);}return false;};
  const key=async(down,k,code,vk)=>send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:k,code,windowsVirtualKeyCode:vk});
  await send('Page.enable');await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  // The host's own OS setting may be "reduce motion"; pin it so the full-motion path is what gets photographed (--reduced for the other).
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:flags.has('--reduced')?'reduce':'no-preference'}]});
  await send('Page.navigate',{url});
  await waitFor(`!!document.querySelector('#callsign')`);
  await js(`(()=>{const i=document.querySelector('#callsign');i.value='Look ${tag}';i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await waitFor(`!document.querySelector('#launchButton').disabled`);
  await js(`document.querySelector('#launchButton').click()`);
  check(tag+' launched',await waitFor(`document.body.classList.contains('flying-pointer')`,60000));
  await sleep(3000);
  // Baseline: the normal flight view in the same software-GL browser, for comparison with the hyperspace scene below.
  const baseline=await js(`new Promise(r=>{let n=0;const t=performance.now();(function f(){n++;if(performance.now()-t<3000)requestAnimationFrame(f);else r(n/3);})();})`);
  console.log('  baseline fps (normal flight, software GL, headless):',baseline.toFixed(1));

  // Plot the shortest course that has three or more hops.
  await js(`document.querySelector('#openAtlas').click()`);await sleep(800);
  const options=await js(`[...document.querySelector('#atlasSystems').options].map(o=>o.value)`);
  let chosen,best=99;
  for(const value of options) {
    await js(`(()=>{const s=document.querySelector('#atlasSystems');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change'));})()`);
    const course=await js(`document.querySelector('#atlasCourse').textContent`);
    const stops=(course||'').split('→').length;
    if(stops>=4 && stops<best){best=stops;chosen=value;}
    await js(`document.querySelector('#atlasCancel').click()`);
  }
  console.log('  route chosen',chosen,'with',best,'stops');
  check(tag+' found a multi-hop route',!!chosen);
  await js(`(()=>{const s=document.querySelector('#atlasSystems');s.value=${JSON.stringify(chosen)};s.dispatchEvent(new Event('change'));})()`);
  await sleep(600);await js(`document.querySelector('#atlas').close()`);await sleep(500);
  const hyperHidden=`document.querySelector('#hyperOverlay')?.hidden!==false`;
  const notice=()=>js(`document.querySelector('#transitNotice')?.textContent||''`);
  const look=()=>js(`JSON.stringify(globalThis.b5HyperLook?.()??null)`).then(v=>v?JSON.parse(v):null);

  // Approach, priming, charging, the open vortex.
  const taken=new Set();let approachShots=0,lastApproach=0,hyperSeen=false,openShots=0,chargeShots=0;
  const t0=Date.now();
  while(Date.now()-t0<240000) {
    const text=await notice(),hidden=await js(hyperHidden);
    if(!hidden){hyperSeen=true;break;}
    if(/charging/i.test(text)&&chargeShots<3){await shot('gate-charging-'+chargeShots++);}
    else if(/open|accelerating/i.test(text)&&openShots<4){await shot('entry-vortex-'+openShots++);}
    else if(!/charging|open|accelerating/i.test(text)&&approachShots<3&&Date.now()-lastApproach>4000&&Date.now()-t0>3000){lastApproach=Date.now();await shot('gate-approach-'+approachShots++);}
    else await sleep(120);
  }
  check(tag+' reached hyperspace',hyperSeen);
  if(!hyperSeen){ws.close();edge.kill();return;}
  check(tag+' captured gate activation and an open entry vortex',chargeShots>0 && openShots>0,'charging '+chargeShots+', open '+openShots);

  // Hyperspace.
  const inScene=await waitFor(`globalThis.b5HyperLook?.().active===true`,8000);
  check(tag+' hyperspace scene is active (private camera)',inScene);
  // The swing round from the entry vortex lasts under three seconds and the first frames are gone by now: replay it.
  for(const [name,at] of [['hyper-start',.15],['hyper-swing',1.2],['hyper-swing-2',2.1]]){await js(`globalThis.b5HyperReplay?.(${at})`);await sleep(900);await shot(name);}
  await js(`globalThis.b5HyperReplay?.(null)`);
  await js(`globalThis.b5HyperStrike?.(3)`);await sleep(700);await shot('hyper-lightning');
  for(const [name,delay] of [['hyper-a',1500],['hyper-b',3000]]){await sleep(delay);await shot(name);}
  const first=await look();console.log('  look',JSON.stringify(first));
  check(tag+' waypoint orbs and clouds drawn',first?.orbs>0 && first?.skyDraws>0,'orbs '+first?.orbs+', sky draws '+first?.skyDraws);
  const shotsLeft=await js(`document.querySelector('#hyperOverlay .hyper-route').children.length`);
  check(tag+' route strip lists the stops',shotsLeft>=4,String(shotsLeft));
  const overlayText=await js(`document.querySelector('#hyperOverlay').innerText`);console.log('  overlay text:',JSON.stringify(overlayText));

  // fps with the scene live: frames over 4 s, and the engine's own estimate.
  const frames=await js(`new Promise(r=>{let n=0;const t=performance.now();(function f(){n++;if(performance.now()-t<4000)requestAnimationFrame(f);else r(n/4);})();})`);
  const engineFps=(await look())?.fps;
  console.log('  fps (software GL, headless):',frames.toFixed(1),'rAF/s, engine',engineFps?.toFixed(1));
  check(tag+' keeps rendering (>= 5 fps even on software GL)',frames>=5);

  if(tag==='desktop'){
    // Steering: hold the strafe key; the server should move the ship and the helm line should change.
    const before=(await look())?.shipX??0;
    await js(`document.querySelector('#space').focus()`);
    await key(true,'d','KeyD',68);await sleep(350);
    const during=await look(),helm=await js(`document.querySelector('#hyperOverlay .hyper-helm').textContent`);
    await key(false,'d','KeyD',68);await sleep(300);await shot('hyper-steer');
    console.log('  steer: shipX before',before.toFixed(1),'during',during?.shipX?.toFixed(1),'helm:',helm);
    check('steering input reaches the lane (shipX moved or helm taken)',Math.abs((during?.shipX??0)-before)>1 || /you are flying/.test(helm),helm);
    await sleep(800);
    // Forced optional fields, to see what the server has not shown yet (storm, wing, surge, alert, skip).
    const lu=await js(`(()=>{const t=document.querySelector('#hyperOverlay .hyper-status').textContent;return t;})()`);console.log('  status',lu);
    await js(`globalThis.b5HyperOverride={pos:{x:260,y:30},helm:'manual',lock:.45,lockRange:600,speedMult:1.5,surge:3,
      traits:{beamSurge:{bonus:.25,seconds:4},stormLockFactor:.75,hopSkips:{count:1,leanCost:3}},skipsLeft:1,canSkip:true,
      features:[{id:'storm-a',kind:'storm',atLu:99,x:-120,y:60,radiusM:300}],
      wing:[{id:'w1',x:-90,y:40,lu:0.2}]};`);
    await sleep(2600);await shot('hyper-forced-surge');
    const surgeVisible=await js(`document.querySelector('#hyperOverlay .hyper-surge').classList.contains('on')`);
    check('surge flash and skip button show with the optional fields',surgeVisible && await js(`!document.querySelector('#hyperOverlay .hyper-skip').hidden`));
    await js(`globalThis.b5HyperOverride={...globalThis.b5HyperOverride,skipping:true,skipsLeft:0,canSkip:false,surge:0,speedMult:1}`);
    await sleep(900);await shot('hyper-skip-dark');await sleep(1100);await shot('hyper-skip-vortex');
    await js(`globalThis.b5HyperOverride={alert:{kind:'ambush',inSeconds:2},lock:.2,lockRange:600,pos:{x:0,y:0}}`);
    await sleep(2200);await shot('hyper-ambush-warning');
    // Ambush rendering: no real ambush can be forced, so merge a combat block over the lane view. The pilot is not in a combat frame
    // here, so this only checks that the backdrop mode draws, hides the home sky and planet, keeps the flight HUD and does not throw.
    await js(`globalThis.b5HyperOverride={combat:{active:true,worldId:'ambush:test',attackers:2,escapeLu:.5,leadLu:.18,nearestM:900,elapsed:12,timeLeft:120,kind:'raiders',scout:false,originLu:0.5},alert:null,helm:'manual',canDropOut:false,canSkip:false}`);
    await sleep(1500);await shot('hyper-ambush-fight');
    const fightText=await js(`document.querySelector('#hyperOverlay').innerText`);
    check('ambush fight panel shows the escape gauge and hides drop-out',/Break contact/.test(fightText) && !/Drop out at next system/.test(fightText),JSON.stringify(fightText).slice(0,160));
    check('ambush backdrop mode keeps the main camera',await js(`globalThis.b5HyperLook?.().activeCamera==='flight camera' && globalThis.b5HyperLook?.().fight===true`));
    await js(`globalThis.b5HyperOverride=undefined`);await sleep(800);
  }

  // Run to the exit: the blue vortex grows ahead, then the whiteout and the emergence at the far gate.
  let exitShots=0,whiteShots=0;const t1=Date.now();
  while(Date.now()-t1<240000) {
    if(await js(hyperHidden))break;
    const eta=await js(`parseInt(document.querySelector('#hyperOverlay .hyper-route li:last-child .stop-time')?.textContent)||999`);
    if(eta<=9&&exitShots<3){await shot('exit-approach-'+exitShots++);await sleep(900);}
    else if(eta<=1.5&&whiteShots<2){await shot('exit-whiteout-'+whiteShots++);}
    else await sleep(200);
  }
  check(tag+' left hyperspace',await js(hyperHidden));
  for(let i=0;i<6;i++){await shot('emerge-'+i);await sleep(250);}
  await sleep(2500);await shot('emerged-flying');
  const errs=errors.filter(e=>!/favicon|Failed to load resource/.test(e));
  check(tag+' no page errors',errs.length===0,JSON.stringify(errs.slice(0,3)));
  ws.close();edge.kill();
}

if(!flags.has('--phone-only'))await run('desktop',1400,900,false,Number(basePort));
if(!flags.has('--desktop-only'))await run('phone',390,844,true,Number(basePort)+1);
const failed=results.filter(r=>!r.ok);
console.log(`\n${results.length-failed.length}/${results.length} checks passed`);
process.exit(failed.length?1:0);
