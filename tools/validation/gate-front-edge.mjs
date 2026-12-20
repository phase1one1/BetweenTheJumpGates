// A large ship in front of the gate asks for a jump: the autopilot must take it straight to its slot, not round behind the gate
// (owner report 2026-12-19, Vorchan). Usage: node tools/validation/gate-front-edge.mjs [fit] [port]. Output stays under .tmp/gate-front.
import {resolve,join} from 'node:path';
import {launchEdge,createChecks,sleep} from './lib/edge.mjs';
import {buildClient,startStagingHost,joinAsPilot} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {BOT_HOOK,sendMessage} from './lib/bot.mjs';

const fit=process.argv[2]??'vorchan-fleet',port=Number(process.argv[3]??3746);
const outDir=resolve('.tmp/gate-front'),secrets=[],checks=createChecks(secrets);
let page,host,film;
try {
  const staticRoot=await buildClient(join(outDir,'client'));
  host=await startStagingHost({script:'tools/validation/gate-front-host.mjs',port,staticRoot,controlDir:join(outDir,'control')});
  secrets.push(...host.secrets);
  page=await launchEdge({name:'gate-front',outDir,width:1280,height:720,hooks:[BOT_HOOK]});
  if(!checks.check('joined',await joinAsPilot(page,host.url,'Gate review',{focus:false})))throw Error('join failed');
  film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets});
  for(const [distance,degrees] of [[800,30],[1500,45]]) {
    const name=distance+' m at '+degrees+' degrees';
    const placed=await host.command('front',{fit,distance,degrees});
    if(!checks.check(name+': placed',placed.outcome.ok,JSON.stringify(placed.outcome)))throw Error('placing failed');
    await sleep(2500);
    void film.moment(name+': jump requested',{force:true});
    await sendMessage(page,'jumpRequest',{destination:'new_harbor'});
    let s,staged=false,slot=false;const began=Date.now();
    while(Date.now()-began<60000) {
      s=(await host.command('where').catch(()=>null))?.state ?? s;
      if(s?.staging)staged=true;
      if(!slot && staged && Date.now()-began>5500){slot=true;void film.moment(name+': approach',{force:true});}
      if(s?.jump)break;
    }
    if(!slot)void film.moment(name+': approach',{force:true});
    const samples=(await host.command('report')).outcome.result;
    const flown=samples.filter(v=>v.staging),deepest=Math.max(...flown.map(v=>v.z));
    console.log(name,'seconds',((Date.now()-began)/1000).toFixed(1),'path',flown.filter((_,i)=>i%8===0).map(v=>v.x+'/'+v.z).join(' '));
    checks.check(name+': autopilot engaged',staged);
    checks.check(name+': jump began',!!s?.jump,JSON.stringify(s));
    checks.check(name+': stayed in front of the gate',deepest<-300,'deepest '+deepest);
    checks.check(name+': no collision',!samples.some(v=>v.collision));
    await sleep(6000);
  }
  checks.check('no browser errors',page.errors.length===0,page.errors[0]);
} catch(error) { checks.check('flythrough completed',false,String(error?.stack??error)); }
finally { try { await film?.stop(); } finally { try { await page?.close(); } finally { host?.stop(); } } }
await checks.finish(null,join(outDir,'results.json'));
