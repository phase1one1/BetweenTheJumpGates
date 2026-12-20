// Real-port undock, pilot-input flight to gate side, then the real jump request.
// Run only with the coordinator's go-ahead; output and build stay under .tmp.
import {resolve,join} from 'node:path';
import {writeFileSync} from 'node:fs';
import {launchEdge,createChecks,sleep} from './lib/edge.mjs';
import {buildClient,startStagingHost,joinAsPilot} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {BOT_HOOK,botOn,botInput,flyTo,sendMessage} from './lib/bot.mjs';
import {gatePoint} from '../../packages/sim/gate-frame.mjs';

const outDir=resolve('.tmp/gate-precision'),secrets=[],checks=createChecks(secrets);
let page,host,film,telemetry;
const mark=(name)=>film.moment(name,{force:true});
const state=async()=>(await host.command('report')).state;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
try {
  const staticRoot=await buildClient(join(outDir,'client'));
  host=await startStagingHost({script:'tools/validation/gate-precision-host.mjs',port:3743,staticRoot,controlDir:join(outDir,'control')});
  secrets.push(...host.secrets);
  page=await launchEdge({name:'gate-precision',outDir,width:1280,height:720,hooks:[BOT_HOOK]});
  if(!checks.check('joined',await joinAsPilot(page,host.url,'Gate review',{focus:false})))throw Error('join failed');
  if(!checks.check('seeded real-port dock', (await host.command('seed')).outcome.ok))throw Error('port seed failed');
  await page.waitFor('globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked',15000);
  const initial=await state();
  if(!checks.check('starts docked at the real port',initial?.docked,JSON.stringify(initial)))throw Error('not docked');
  const goal=gatePoint(initial.gate,-500,0,0);
  film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets});
  film.watchState();
  await host.command('record');
  await page.click('#undock');
  if(!checks.check('undocked',await page.waitFor('!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked',15000)))throw Error('undock failed');
  void mark('undock');
  const reached=await flyTo(page,()=>({...goal,kind:'signal',radius:45}),180000);
  if(!checks.check('flew to gate side',reached))throw Error('side position not reached');
  // At the side, turn to gate-local +z and stop before requesting the jump.
  const deadline=Date.now()+45000;let s;
  while(Date.now()<deadline){
    s=await state();
    const err=wrap(-s.yaw), pitch=wrap(-s.pitch), roll=wrap(-s.roll);
    if(Math.abs(err)<.09 && Math.abs(pitch)<.09 && Math.abs(roll)<.15 && s.speed<20)break;
    await botInput(page,{turn:Math.max(-1,Math.min(1,err*2.6)),look:Math.max(-1,Math.min(1,pitch*3)),roll:Math.max(-1,Math.min(1,roll*2)),brake:s.speed>8});
    await sleep(120);
  }
  s=await state();
  const valid=s && Math.abs(s.local.x+500)<80 && Math.abs(s.local.y)<80 && Math.abs(s.local.z)<80 && Math.abs(wrap(s.yaw))<.12 && Math.abs(s.pitch)<.12 && s.speed<20;
  if(!checks.check('side position, heading and speed',valid,JSON.stringify(s)))throw Error('side setup did not settle');
  void mark('side position');
  await botInput(page,{}); await botOn(page,false);
  await sendMessage(page,'jumpRequest',{destination:'new_harbor'});
  let reverse=false,slot=false,jump=false,stage=false;
  const end=Date.now()+120000;
  while(Date.now()<end){
    s=await state();
    if(s.stage)stage=true;
    if(!reverse && s.velocity.z < -5){reverse=true;void mark('reverse');}
    if(!slot && s.stage && Math.hypot(s.stage.targetLocal.x-s.local.x,s.stage.targetLocal.y-s.local.y,s.stage.targetLocal.z-s.local.z)<100){slot=true;void mark('slot');}
    if(s.jump || s.system!=='epsilon'){jump=true;void mark('jump');break;}
    await sleep(300);
  }
  checks.check('jump staging engaged',stage);
  checks.check('reversed along gate axis',reverse);
  checks.check('jump began',jump,JSON.stringify(s));
  checks.check('slot moment captured',slot);
  telemetry=(await host.command('report')).outcome.result;
  checks.check('no collision',telemetry.collisions.length===0,JSON.stringify(telemetry.collisions));
  checks.check('no browser errors',page.errors.length===0,page.errors[0]);
} catch(error) { checks.check('flythrough completed',false,String(error?.stack??error)); }
finally {
  try { if(host && !telemetry)telemetry=(await host.command('report')).outcome.result; } catch {}
  if(telemetry)writeFileSync(join(outDir,'telemetry.json'),JSON.stringify(telemetry,null,2));
  try { await film?.stop(); } finally { try { await page?.close(); } finally { host?.stop(); } }
}
await checks.finish(null,join(outDir,'results.json'));
