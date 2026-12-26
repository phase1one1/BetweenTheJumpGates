// Headless Edge on the real graphics card: matched stills, filmstrips and frame cost for the space dust (space-dust.js).
// "Before" is the same build and frame with the dust draw skipped by a page hook installed here.
// Usage: node tools/validation/space-dust-edge.mjs <port> [stills|strips|cost|all] [variant]
import {join, resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import {createChecks, launchEdge, sleep} from './lib/edge.mjs';
import {buildClient, joinAsPilot, startStagingHost} from './lib/host.mjs';

const base=Number(process.argv[2]),what=process.argv[3]??'all';
if(!base)throw new Error('Pass a port from your assigned range.');
const variant=JSON.parse(process.argv[4]??'{"gain":1,"share":1}');
const outDir=resolve('.tmp/space-dust'),pictures=resolve('.tmp/pictures');
const HOOK=`(()=>{const ctx=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,o){return ctx.call(this,t,t==="webgl2"&&${what!=="cost"}?{...o,preserveDrawingBuffer:true}:o);};
  const gl=WebGL2RenderingContext.prototype,v=${JSON.stringify(variant)};
  const dustShader=new WeakSet(),dustProgram=new WeakSet();let current=null;window.__dustDraws=0;
  const source=gl.shaderSource;gl.shaderSource=function(s,text){if(text.includes('gritShift')){dustShader.add(s);
    text=text.replace('fade=strength*','fade='+v.gain.toFixed(3)+'*strength*').replace('float share=mix(look.y,1.,grit);','float share=mix(look.y*'+v.share.toFixed(3)+',1.,grit);');}return source.call(this,s,text);};
  const attach=gl.attachShader;gl.attachShader=function(p,s){if(dustShader.has(s))dustProgram.add(p);return attach.call(this,p,s);};
  const use=gl.useProgram;gl.useProgram=function(p){current=p;return use.call(this,p);};
  const draw=gl.drawElements;gl.drawElements=function(...a){if(current&&dustProgram.has(current)){if(window.__noDust)return;window.__dustDraws++;const timer=window.__gpu&&this.getExtension('EXT_disjoint_timer_query_webgl2');
      if(timer){const q=this.createQuery();this.beginQuery(timer.TIME_ELAPSED_EXT,q);draw.apply(this,a);this.endQuery(timer.TIME_ELAPSED_EXT);window.__gpu.push([this,q]);return;}}return draw.apply(this,a);};
  // Freeze: the page clock stops and snapshots wait, so two renders differ only in what is switched.
  const clock=performance.now.bind(performance);let frozen=null,lost=0,queue=[];
  performance.now=()=>frozen===null?clock()-lost:(frozen+=.002);
  window.__freeze=on=>{if(on){frozen=performance.now();}else{lost=clock()-frozen;frozen=null;for(const [s,d] of queue.splice(0))s.dispatchEvent(new MessageEvent('message',{data:d}));}};
  const Socket=window.WebSocket;window.WebSocket=class extends Socket{constructor(...a){super(...a);this.addEventListener('message',e=>{if(frozen!==null){e.stopImmediatePropagation();queue.push([this,e.data]);}});}};
})();`;

const secrets=[],checks=createChecks(secrets),c=checks.check,results={variant};
let page,staging;
const scene=async(name,speed,hold)=>{const r=await staging.command('scene',{name,speed,hold});if(!r.outcome.ok)throw Error(name+': '+r.outcome.error);return r.state;};
const frames=n=>page.js(`new Promise(r=>{let n=${n};(function f(){if(n--<=0)r(true);else requestAnimationFrame(f);})();})`);
async function pair(name){
  await page.js('window.__freeze(true)');
  for(const [side,off] of [['before',true],['after',false]]){await page.js('window.__noDust='+off);await frames(3);await page.shot(name+'-'+side);}
  await page.js('window.__freeze(false)');
}
// Eight canvas frames 90 ms apart, copied in the frame callback after the engine has drawn, laid out as one sheet.
const strip=()=>page.js(`new Promise(done=>{const src=document.querySelector('#space'),sheet=document.createElement('canvas');sheet.width=1280;sheet.height=1440;
  const g=sheet.getContext('2d');let i=0,next=performance.now();(function f(){const t=performance.now();if(t>=next){g.drawImage(src,(i%2)*640,Math.floor(i/2)*360,640,360);
  g.fillStyle='#ff0';g.font='16px sans-serif';g.fillText(i*90+' ms',(i%2)*640+8,Math.floor(i/2)*360+352);i++;next+=90;}if(i<8)requestAnimationFrame(f);else done(sheet.toDataURL('image/png'));})();})`);
const save=(name,url)=>writeFileSync(join(pictures,name+'.png'),Buffer.from(url.split(',')[1],'base64'));
const stats=list=>{const s=[...list].sort((a,b)=>a-b);return {mean:s.reduce((a,b)=>a+b,0)/s.length,p95:s[Math.floor(s.length*.95)],max:s.at(-1),n:s.length};};

try{
  const root=await buildClient(join(outDir,'client'));
  staging=await startStagingHost({script:'tools/validation/space-dust-host.mjs',port:base,staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  page=await launchEdge({name:'space-dust',outDir:pictures,width:1280,height:720,reducedMotion:false,hooks:[HOOK],
    extraArgs:['--use-angle=d3d11','--ignore-gpu-blocklist','--force_high_performance_gpu',...(what==='cost'?['--disable-gpu-vsync','--disable-frame-rate-limit']:[])]});
  c('joined',await joinAsPilot(page,staging.url,'Dust check',{focus:true}));
  results.renderer=await page.js(`(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e.UNMASKED_RENDERER_WEBGL);})()`);
  c('NVIDIA renderer',/NVIDIA/.test(results.renderer),results.renderer);
  const state=await scene('open',0,true);results.pilot=state;
  const top=state.speedLimit;
  await sleep(6000);
  if(what==='stills'||what==='all'){
    for(const [n,name,speed,label] of [[1,'open',top,'full-burn'],[2,'open',top*.45,'cruise'],[3,'rocks',top,'asteroid-skim'],[4,'omega',top,'omega-skim'],[5,'combat',top,'combat'],[6,'open',top*1.6,'overdrive']]){
      results['state-'+label]=await scene(name,speed,true);await sleep(3500);
      if(name==='combat'){await page.keyDown('Space');await sleep(1100);}
      await pair('dust-'+n+'-'+label);
      if(name==='combat')await page.keyUp('Space');
    }
    c('dust drawn',await page.js('window.__dustDraws')>0);
    for(const speed of [0,30]){await scene('open',speed,true);await sleep(2500);const n=await page.js('window.__dustDraws');await frames(30);c('no dust at '+speed+' m/s',await page.js('window.__dustDraws')===n);}
  }
  if(what==='strips'||what==='all'){
    for(const [n,name,speed,label] of [[1,'open',top,'full-burn'],[3,'rocks',top,'asteroid-skim'],[4,'omega',top,'omega-skim'],[5,'combat',top*.7,'combat']]){
      for(const [side,off] of [['before',true],['after',false]]){
        await page.js('window.__noDust='+off);
        await scene(name,speed,true);await sleep(2500);
        await page.keyDown('KeyW');if(name==='combat')await page.keyDown('Space');
        await scene(name,speed,false);await sleep(name==='combat'?900:200);
        save('dust-'+n+'-'+label+'-strip-'+side,await strip());
        await page.keyUp('KeyW');await page.keyUp('Space');
      }
    }
    await page.js('window.__noDust=false');
  }
  if(what==='cost'){
    results.cost={};
    for(const name of ['rocks','fleet']){
      await scene(name,top,true);await sleep(9000);
      const runs={before:[],after:[]};
      for(let i=0;i<3;i++)for(const side of i%2?['after','before']:['before','after']){
        await page.js('window.__noDust='+(side==='before'));await sleep(1000);
        await page.js('globalThis.b5RenderBench(true)');await sleep(6000);
        const samples=JSON.parse(await page.js('JSON.stringify(globalThis.b5RenderBench(false))')).samples;
        const gaps=samples.slice(1).map((s,j)=>s.t-samples[j].t);
        runs[side].push({frame:stats(gaps),render:stats(samples.map(s=>s.render)),draws:samples.at(-1).draws});
      }
      await page.js('window.__noDust=false;window.__gpu=[]');await sleep(1500);
      const gpu=JSON.parse(await page.js('(async()=>{const list=window.__gpu;window.__gpu=null;await new Promise(r=>setTimeout(r,500));return JSON.stringify(list.filter(([g,q])=>g.getQueryParameter(q,g.QUERY_RESULT_AVAILABLE)).map(([g,q])=>g.getQueryParameter(q,g.QUERY_RESULT)/1e6));})()'));
      runs.dustGpuMs=gpu.length?stats(gpu):null;
      results.cost[name]=runs;
    }
  }
  c('no page errors',page.errors.length===0,page.errors.slice(0,3).join(' | '));
}catch(error){c('script completed',false,String(error?.stack??error));}
finally{try{await page?.close();}finally{staging?.stop();}}
writeFileSync(join(outDir,'results-'+what+'.json'),JSON.stringify(results,null,1));
console.log(JSON.stringify({renderer:results.renderer,pilot:results.pilot}));
await checks.finish(page,'checks-'+what+'.json');
