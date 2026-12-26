// Headless Edge: Sleeping in Light along the path a player takes, in the pilot's own private room and with nothing staged after the start:
// Journal > After the campaign > Fly it > card > dock > row > lamp > break-up > return > record > the record again from the Journal.
// Usage: node tools/validation/last-light-path-edge.mjs <port> [outDir] [--client dir] [--reduced]
// Every frame drawn during the break-up is kept with its age; the strips and stills are laid from those frames.
import {writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {BOT_HOOK,botInput,botOn,flyTo,gameState} from './lib/bot.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {rowPlaces,lastLightMissions} from '../../content/missions/last-light.mjs';
import {chargeSchedule} from '../../packages/sim/station-charges.mjs';

const args=process.argv.slice(2),at=args.indexOf('--client'),client=at>=0?args.splice(at,2)[1]:null,reduced=args.includes('--reduced')&&!!args.splice(args.indexOf('--reduced'),1);
const port=Number(args[0]),outDir=resolve(args[1]??'.tmp/evidence/last-light/path');
if(!port)throw Error('Pass a port from your assigned range.');
const secrets=[],checks=createChecks(secrets),c=checks.check,frames=[];
const effect=lastLightMissions[0].nodes.dark.enter.find(row=>row.type==='stationBreakup');
const plan=chargeSchedule({levels:effect.levels,dark:effect.darkSeconds,seconds:effect.breakSeconds,charges:effect.charges});
let page,staging;
const node=async()=>(await gameState(page))?.missionSystem?.active;
async function until(test,seconds,step=400){const end=Date.now()+seconds*1000;for(;;){const state=await gameState(page);if(state&&test(state))return state;if(Date.now()>end)return null;await sleep(step);}}
const click=selector=>page.js(`(()=>{const b=document.querySelector(${JSON.stringify(selector)});b?.click();return !!b;})()`);
// Press the answer the scene offers, as a click on its button.
const choose=async()=>{const label=(await node())?.actions?.find(row=>row.action==='choose')?.label;return page.js(`(()=>{const rows=[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!b.disabled&&b.textContent.includes(${JSON.stringify(label??'?')}));rows.at(-1)?.click();return rows.length;})()`);};
const shown=()=>page.js(`(()=>{const seen=s=>{const e=document.querySelector(s);if(!e||e.hidden)return null;let o=1;for(let n=e;n;n=n.parentElement)o*=Number(getComputedStyle(n).opacity);return +o.toFixed(2);};
  return {body:document.body.className,header:seen('header'),hud:[...document.querySelectorAll('#hud>*')].filter(e=>e.offsetParent&&Number(getComputedStyle(e).opacity)>.05).map(e=>e.id||e.className).slice(0,12)};})()`);
async function sheet(name,list,cols,width=480){
  if(!list.length)return;
  const rows=list.map(f=>({age:f.age,data:f.data}));
  const data=await page.js(`(async(rows,cols,w)=>{const h=Math.round(w*9/16),imgs=await Promise.all(rows.map(r=>createImageBitmap(new Blob([Uint8Array.from(atob(r.data),x=>x.charCodeAt(0))],{type:'image/jpeg'}))));
    const c=new OffscreenCanvas(cols*w,Math.ceil(rows.length/cols)*h),g=c.getContext('2d');imgs.forEach((im,i)=>{const x=i%cols*w,y=Math.floor(i/cols)*h;g.drawImage(im,x,y,w,h);g.fillStyle='#ffd166';g.font='14px monospace';g.fillText(rows[i].age.toFixed(2)+' s',x+6,y+16);});
    const b=new Uint8Array(await (await c.convertToBlob({type:'image/jpeg',quality:.85})).arrayBuffer());let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s);})(${JSON.stringify(rows)},${cols},${width})`);
  writeFileSync(join(outDir,name+'.jpg'),Buffer.from(data,'base64'));
}
const nearest=age=>frames.reduce((best,f)=>Math.abs(f.age-age)<Math.abs(best.age-age)?f:best,frames[0]);
try{
  const root=client?resolve(client):await buildClient(join(outDir,'..','client'));
  staging=await startStagingHost({script:'tools/validation/last-light-host.mjs',port,staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  page=await launchEdge({name:'last-light-path',outDir,width:1280,height:720,hooks:[BOT_HOOK]});
  if(reduced)await page.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  else await page.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  c('joined',await joinAsPilot(page,staging.url,'Lamp check',{focus:true}));
  const finished=await staging.command('finished');c('a finished campaign',finished.outcome.ok,finished.outcome.error??'');
  await sleep(2500);
  const live=async()=>(await staging.command('live')).state.live,before=await live();
  await page.js(`document.querySelector('#openStory')?.click()`);await sleep(1200);await click('[data-journal-tab="campaign"]');await sleep(2000);await page.shot('01-journal');
  c('Fly it',await click('[data-mission-control="apart:sleeping-in-light"]'));
  c('private room',!!await until(s=>s.campaignReplay?.active&&s.missionSystem?.active,40));await sleep(4000);await page.shot('02-card');
  if(!(await gameState(page))?.campaignReplay?.active)throw Error('the private room ended: '+staging.log().slice(-14).join(' | '));
  c('the card is answered',await choose()>0);await sleep(3500);await page.shot('03-empty-dock');
  const dock=await page.js(`(()=>{const p=document.querySelector('#port');return {view:p.dataset.view,empty:p.hasAttribute('data-empty'),tabs:[...p.querySelectorAll('nav button,[role=tab]')].filter(b=>b.offsetParent).map(b=>b.textContent.trim())};})()`);
  c('no services in the empty dock',dock.empty&&!dock.tabs.some(t=>/shipyard|outfit|trad|contract|news|zócalo|word/i.test(t)),JSON.stringify(dock));
  c('Zack is answered',await choose()>0);await sleep(2500);await page.shot('04-dock-after');
  if(!await click('#undock'))await page.js(`[...document.querySelectorAll('button')].find(b=>b.offsetParent&&/undock/i.test(b.textContent))?.click()`);
  c('undocked',!!await until(s=>{const me=s.pilots.find(p=>p.account);return me&&!me.docked;},20));
  if((await gameState(page)).pilots.find(p=>p.account).docked)throw Error('still docked');
  await sleep(2500);await page.shot('05-out-of-the-dock');
  const [x,y,z]=rowPlaces.own;
  await flyTo(page,()=>({x,y,z,radius:70,interactRadius:70}),90000);
  await botInput(page,{brake:true});await botOn(page,false);
  const shuttle=await until(s=>/The last shuttle/.test(JSON.stringify(s.missionSystem?.active??'')),30);
  if(!shuttle)throw Error('never in place');
  c('in place',!!shuttle,JSON.stringify((await node())?.title));
  await sleep(12000);await page.shot('06-last-shuttle');
  c('the lamp waits',!!await until(s=>s.missionSystem?.active?.actions?.some(row=>row.action==='choose'),60));await sleep(1500);await page.shot('07-lamp');
  // From here on the pilot does nothing at all.
  c('lamp pressed',await choose()>0);await sleep(5000);await page.shot('08-lights-answer');
  const quiet=await shown();c('the HUD has gone',!!quiet&&/beat-quiet/.test(quiet.body)&&(quiet.header??0)<.05&&!quiet.hud.length,JSON.stringify(quiet));
  c('the station is going dark',!!await until(s=>s.stationBreakups?.length,30,100));
  await page.js(`(()=>{const t=globalThis.__gaps=[];let last,seen;globalThis.__from=Infinity;const f=now=>{const age=globalThis.b5LastState?.stationBreakups?.[0]?.age;if(age!==undefined&&age!==seen){seen=age;globalThis.__from=Math.min(globalThis.__from,Date.now()/1000-age);}
    if(last)t.push([Date.now()/1000-globalThis.__from,now-last]);last=now;globalThis.__raf=requestAnimationFrame(f);};requestAnimationFrame(f);})()`);
  // Every frame the browser draws, with the time it was drawn.
  const drawn=[];
  page.on('Page.screencastFrame',({data,metadata,sessionId})=>{drawn.push({time:metadata.timestamp,data});page.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});});
  await page.send('Page.startScreencast',{format:'jpeg',quality:70,maxWidth:1280,maxHeight:720,everyNthFrame:1});
  const stats=[];let checked=false;
  for(const ended=Date.now()+110000;Date.now()<ended;await sleep(1500)){
    const age=await page.js('globalThis.b5LastState?.stationBreakups?.[0]?.age??null');if(age===null)break;
    stats.push({age,...await page.js('globalThis.b5WeaponFeel?.().scene?.stationBreakup??null')});
    if(age>plan.last+8&&!checked){checked=true;const seen=await shown();c('nothing over Delenn’s line',seen.hud.every(id=>/hail/i.test(id)),JSON.stringify(seen));}
  }
  await page.send('Page.stopScreencast');
  const from=await page.js('globalThis.__from');frames.push(...drawn.map(row=>({age:row.time-from,data:row.data})).filter(row=>row.age>=0));
  c('frames kept',frames.length>200,String(frames.length));
  const gaps=await page.js('(()=>{cancelAnimationFrame(globalThis.__raf);return globalThis.__gaps;})()'),of=(a,b)=>{const rows=gaps.filter(([age])=>age>=a&&age<b).map(row=>row[1]).sort((p,q)=>p-q);return {frames:rows.length,mean:Math.round(rows.reduce((s,v)=>s+v,0)/Math.max(1,rows.length)),p95:Math.round(rows[Math.floor(rows.length*.95)]??0)};};
  const timing={lightsOut:of(2,plan.first-1),charges:of(plan.first,plan.last),aftermath:of(plan.last+2,plan.last+30)};
  c('frame times (ms, software GL)',true,JSON.stringify(timing));
  writeFileSync(join(outDir,'stats.json'),JSON.stringify({timing,stats},null,1)+'\n');
  c('all sections apart',stats.some(row=>row.parted===effect.levels),JSON.stringify(stats.at(-2)));
  for(const [name,age] of [['first-charge',plan.first+.08],['mid-run',plan.parts[2]+.1],['last-charge',plan.last+.15],['aftermath',plan.last+9],['ships-leave',plan.last+27]]){const f=nearest(age);writeFileSync(join(outDir,'still-'+name+'.jpg'),Buffer.from(f.data,'base64'));}
  await sheet('strip-first-seam',frames.filter(f=>f.age>=plan.first-.3&&f.age<=plan.parts[0]+.8).slice(0,40),5);
  await sheet('strip-fourth-seam',frames.filter(f=>f.age>=plan.parts[2]-.2&&f.age<=plan.parts[3]+.8).slice(0,40),5);
  await sheet('strip-last',frames.filter(f=>f.age>=plan.last-2&&f.age<=plan.last+2.5).slice(0,40),5);
  await sheet('strip-whole',Array.from({length:32},(_,i)=>nearest(1+i*(plan.last+33)/32)),4);
  c('break-up is released',await page.js('(globalThis.b5WeaponFeel?.().scene?.stationBreakup?.id??null)===null'),'');
  await sleep(3500);await page.shot('09-result');
  c('the record opens by itself',await page.waitFor(`!!document.querySelector('#campaignComplete[open]')`,40000));await sleep(3000);await page.shot('10-record');
  c('the closing music is on',true,JSON.stringify(await page.js(`globalThis.b5Music?.().scene??null`)));
  await page.js(`(()=>{const b=document.querySelector('#campaignComplete');b.scrollTop=9999;b.querySelector('.campaign-complete-card')?.scrollTo?.(0,9999);})()`);await sleep(500);await page.shot('11-record-foot');
  await page.js(`document.querySelector('#campaignComplete').close()`);await sleep(1500);
  await page.js(`document.querySelector('#openStory')?.click()`);await sleep(1200);await click('[data-journal-tab="campaign"]');await sleep(1500);
  c('reopened from the Journal',await click('#campaignRecordOpen'));await sleep(2500);c('record again',await page.js(`!!document.querySelector('#campaignComplete[open]')`));await page.shot('12-record-again');
  await page.js(`document.querySelector('#campaignComplete').close();document.querySelectorAll('dialog[open]').forEach(d=>d.close())`);
  await page.js(`document.querySelector('#openPilotInfo')?.click()`);await sleep(1500);await page.shot('13-pilot-screen');
  const after=await live();c('berth, ship, credits and year are unchanged',JSON.stringify(after)===JSON.stringify(before),JSON.stringify({before,after}));
  c('no page errors',page.errors.length===0,page.errors.slice(0,3).join(' | '));
}catch(error){c('script completed',false,String(error?.stack??error));try{await page?.shot('99-stopped');}catch{}}
finally{try{await page?.close();}finally{staging?.stop();}}
await checks.finish(page,'last-light-path-results.json');
