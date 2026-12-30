// Frame, processor and graphics-card time on real hardware. Build the client first, unminified so profiles have names:
//   vite build apps/client --minify false --outDir <worktree>/.tmp/frame-cost/client --emptyOutDir   (Linux Node)
//   node tools/validation/frame-cost-edge.mjs steady|trip [width height] [igpu]     (Windows Node; PORT, default 3710; CLIENT=<folder> times another build)
// steady: Babylon 5, a 26-ship fight, a 75-ship fleet and hyperspace. trip: long frames over two real jumps, with what ran in them.
// Run nothing else heavy meanwhile. "igpu" asks for the integrated card, a stand-in for a weaker PC.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {launchEdge,sleep} from './lib/edge.mjs';
import {joinAsPilot,startStagingHost} from './lib/host.mjs';
const dir=resolve('.tmp/frame-cost'),port=+(process.env.PORT??3710),mode=process.argv[2]??'all',W=+(process.argv[3]??1920),H=+(process.argv[4]??1080);
const GPU=['--use-angle=d3d11','--ignore-gpu-blocklist','--force_high_performance_gpu'];
const free=['--disable-gpu-vsync','--disable-frame-rate-limit'];
mkdirSync(dir,{recursive:true});
const st=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y);return {mean:+(s.reduce((x,y)=>x+y,0)/s.length).toFixed(2),p50:+s[s.length>>1].toFixed(2),p95:+s[Math.floor(s.length*.95)].toFixed(2),max:+s.at(-1).toFixed(1),n:s.length};};
const out={};let staging,page;
const cmd=async(n,x={})=>{const r=await staging.command(n,x);return r.outcome;};
async function measure(name,ms=5000){
  await page.js(`__g.start('total')`);await sleep(ms);const a=JSON.parse(await page.js('__g.stop()'));
  await page.js(`__g.start('seg')`);await sleep(2500);const b=JSON.parse(await page.js('__g.stop()'));
  const gaps=a.f.slice(1).map((x,i)=>x[0]-a.f[i][0]);
  const row=out[name]={frame:st(gaps),cpu:st(a.f.map(x=>x[1])),gpu:st(a.gpu),draws:st(a.f.map(x=>x[2]))?.mean,passes:Object.fromEntries(Object.entries(b.seg).sort((x,y)=>y[1][0]-x[1][0]))};
  console.log('##',name,JSON.stringify(row));}
const quality=async(q,cine)=>{await page.js(`(()=>{const v=document.querySelector('#vfxQuality');v.value='${q}';v.dispatchEvent(new Event('change',{bubbles:true}));const c=document.querySelector('#cinematicFlight');c.checked=${!!cine};c.dispatchEvent(new Event('change',{bubbles:true}));})()`);await sleep(2500);};
async function profiled(name,act,ms,until){
  await page.send('Profiler.enable');await page.send('Profiler.setSamplingInterval',{interval:400});await page.send('Profiler.start');
  const t0=await page.js('__mark()');await page.js(`__g.start('none')`);console.log(name,JSON.stringify(await act()));
  const until0=Date.now();const marks=[];
  while(Date.now()-until0<ms){await sleep(500);const w=await page.js(`(()=>{const s=globalThis.b5LastState,p=s?.pilots?.find(x=>x.account);return [performance.now(),s?.systemId,p?.jump?.phase??null,!!s?.hyper];})()`);const k=w.slice(1).join('|');if(marks.at(-1)?.k!==k)marks.push({t:w[0],k});if(until&&until(w))break;}
  const {f}=JSON.parse(await page.js('__g.stop()'));const {result}=await page.send('Profiler.stop');const p=result.result?.profile??result.profile;
  const nodes=new Map(p.nodes.map(n=>[n.id,n])),parent=new Map();for(const n of p.nodes)for(const c of n.children??[])parent.set(c,n.id);
  const samples=[];const isMark=id=>{for(let n=id;n;n=parent.get(n))if(nodes.get(n).callFrame.functionName==='gfxMark')return true;return false;};let base=0,tt=0;for(let i=0;i<p.samples.length;i++){tt+=p.timeDeltas[i]/1000;if(isMark(p.samples[i])){base=tt;break;}}let t=0;p.samples.forEach((id,i)=>{t+=p.timeDeltas[i]/1000;samples.push([t-base+t0,id,p.timeDeltas[i+1]/1000||0]);});
  const long=[];for(let i=0;i<f.length;i++){const gap=i+1<f.length?f[i+1][0]-f[i][0]:0;if(gap>25)long.push({at:f[i][0],gap,cpu:f[i][1],links:f[i][3]});}
  const nm=n=>{const c=nodes.get(n).callFrame;return (c.functionName||'(anon)')+':'+c.lineNumber;};
  const rows=long.sort((a,b)=>b.gap-a.gap).slice(0,10).map(l=>{const self={},incl={};for(const [at,id,d] of samples)if(at>=l.at-2&&at<l.at+l.gap){self[nm(id)]=(self[nm(id)]??0)+d;const seen=new Set();for(let n=id;n;n=parent.get(n)){const k=nm(n);if(!seen.has(k)){seen.add(k);incl[k]=(incl[k]??0)+d;}}}
    const top=(o,k)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,k).filter(([a,b])=>b>=4&&!/root|_renderFrame|_processFrame|_boundRender|dispatchMessage|#dispatchFrame|onMessageCallback|_processSubCameras|_renderForCamera|_ProcessShader|_processShader|LoadShader/.test(a)).map(([a,b])=>a+' '+b.toFixed(0)).join(', ');return {at:Math.round(l.at-t0),gap:Math.round(l.gap),cpu:Math.round(l.cpu),links:l.links,self:top(self,7),incl:top(incl,40)};});
  const links=f.reduce((a,x)=>a+x[3],0);const over=long.reduce((a,l)=>a+l.gap,0);out[name]={longFrames:long.length,links,longMs:Math.round(over),marks:marks.map(m=>[Math.round(m.t-t0),m.k]),rows};
  console.log('##',name,JSON.stringify(out[name],null,1));}
try{
  staging=await startStagingHost({script:'tools/validation/frame-cost-host.mjs',port,staticRoot:resolve(process.env.CLIENT??resolve(dir,'client')),controlDir:resolve(dir,'control')});
  page=await launchEdge({name:'gfx',outDir:dir,width:W,height:H,reducedMotion:false,hooks:[readFileSync('tools/validation/frame-cost-hook.js','utf8')],extraArgs:[...(process.argv[5]==='igpu'?['--use-angle=d3d11','--ignore-gpu-blocklist','--force_low_power_gpu']:GPU),...(mode==='steady'?free:[])]});
  if(!await joinAsPilot(page,staging.url,'Bench'))throw Error('no join');
  console.log(await page.js(`(()=>{const g=document.createElement('canvas').getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)+' '+document.querySelector('#space').width+'x'+document.querySelector('#space').height;})()`));
  if(mode==='steady'){
    console.log(JSON.stringify(await cmd('go',{system:'epsilon',at:[1130,370,-1680],yaw:-.72})));await sleep(6000);
    for(const [q,c] of [['high',true],['high',false],['medium',false],['low',false]]){await quality(q,c);await measure(`babylon5 ${q}${c?'+cinematic':''}`);}
    await page.shot('b5-low');await quality('high',true);await page.shot('b5-high');
    console.log(JSON.stringify(await cmd('fight')));await sleep(6000);await page.tap('KeyT');await sleep(1000);
    for(const [q,c] of [['high',true],['high',false],['low',false]]){await quality(q,c);await measure(`fight26 ${q}${c?'+cinematic':''}`);}
    await quality('high',true);await page.shot('fight-high');
    {await page.send('Profiler.enable');await page.send('Profiler.setSamplingInterval',{interval:300});await page.js("__g.start('none')");await page.send('Profiler.start');await sleep(6000);const {result}=await page.send('Profiler.stop');const p=result.result?.profile??result.profile;const n=JSON.parse(await page.js('__g.stop()')).f.length;
    const nodes=new Map(p.nodes.map(x=>[x.id,x])),par=new Map();for(const x of p.nodes)for(const c of x.children??[])par.set(c,x.id);const self={},incl={};p.samples.forEach((id,i)=>{const d=(p.timeDeltas[i+1]||0)/1000/n,k=x=>{const c=nodes.get(x).callFrame;return (c.functionName||'(anon)')+':'+c.lineNumber;};self[k(id)]=(self[k(id)]??0)+d;const seen=new Set();for(let x=id;x;x=par.get(x)){const q=k(x);if(!seen.has(q)){seen.add(q);incl[q]=(incl[q]??0)+d;}}});
    const top=(o,k)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,k).map(([a,b])=>a+' '+b.toFixed(2)).join(', ');console.log('CPU per frame, frames',n,'\nSELF',top(self,28),'\nINCL',top(incl,75));}
    console.log(JSON.stringify(await cmd('fleet',{n:75})));await sleep(9000);await measure('fleet75 high+cinematic');await page.shot('fleet-high');
    await cmd('clear');await cmd('go',{system:'epsilon',at:[0,0,900]});await sleep(1500);console.log(JSON.stringify(await cmd('enter',{destination:'minbar'})));
    if(await page.waitFor(`!!globalThis.b5LastState?.hyper`,40000)){await sleep(5000);
      for(const [n,d] of [['full','{}'],['no mist','{noMist:true}'],['no sky','{noSky:true}']]){await page.js('globalThis.b5HyperDbg='+d);await sleep(300);await measure('hyperspace '+n,2500);if(n==='full')await page.shot('hyper-high');}
    }else console.log('no hyperspace',JSON.stringify(await cmd('where')));
  }else{
    await quality('high',true);await cmd('go',{system:'epsilon',at:[0,0,900]});await sleep(5000);
    await profiled('trip epsilon->minbar',()=>cmd('enter',{destination:'minbar'}),150000,(()=>{let since=0;return w=>{if(w[1]==='minbar'&&!w[3]){since||=Date.now();return Date.now()-since>9000;}return false;};})());
    await page.shot('minbar-arrival');
    await cmd('go',{system:'minbar',at:[0,0,900]});await sleep(4000);
    await profiled('trip minbar->centauri_prime',()=>cmd('enter',{destination:'centauri_prime'}),200000,(()=>{let since=0;return w=>{if(w[1]==='centauri_prime'&&!w[3]){since||=Date.now();return Date.now()-since>9000;}return false;};})());
    await page.shot('centauri-arrival');
  }
  console.log('errors',page.errors.slice(0,5));
}catch(e){console.log('FAILED',e.stack);}finally{await page?.close();staging?.stop();writeFileSync(`${dir}/${mode}-${H}-${process.argv[5]??'rtx'}.json`,JSON.stringify(out,null,1));}
