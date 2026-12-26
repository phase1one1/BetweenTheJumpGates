// Headless Edge flight of 5.5 Movements of Fire and Shadow at 1280x720 with filmstrips: the yard blowing up, the demolition crews, the fleet flying in,
// the ships firing straight down, the family ships, and the way down beside the beams.
// Usage: node tools/validation/movements-flythrough-edge.mjs <port> [outDir] [yard]   (yard: only the first part)
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {BOT_HOOK,botOn} from './lib/bot.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const port=Number(process.argv[2]);if(!port)throw new Error('Pass a port from your assigned range.');
const outDir=resolve(process.argv[3]??'.tmp/movements-flight'),secrets=[],checks=createChecks(secrets),{check}=checks;
let page,staging,film;
const state=async()=>(await staging.command('status')).state;
async function until(done,ms,each=()=>{}){const end=Date.now()+ms;for(;;){const now=await state();if(done(now))return now;await each(now);if(Date.now()>end)return null;await sleep(500);}}
try{
  const root=await buildClient(join(outDir,'client'));
  staging=await startStagingHost({script:'tools/validation/movements-flythrough-host.mjs',port,staticRoot:root,controlDir:join(outDir,'control'),timeoutMs:240000});secrets.push(...staging.secrets);
  page=await launchEdge({name:'movements',outDir,width:1280,height:720,hooks:[BOT_HOOK]});
  check('joined',await joinAsPilot(page,staging.url,'Courier'));
  film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets,keep:14,maxMoments:24});
  const close=()=>page.js(`(()=>{document.querySelector('.social-close')?.click();for(const d of document.querySelectorAll('dialog[open]'))d.close();})()`);
  const moment=async(label,shot)=>{film.moment(label);if(shot)await page.shot(shot);};
  // The yard.
  await staging.command('yard',{flags:{'ch5.flask':'told'}});await sleep(1500);await close();
  await page.click('#undock');await sleep(300);await botOn(page);await staging.command('fly',{on:true});
  check('lifts off',!!await until(now=>!now.docked,8000));
  await until(now=>now.events.includes('charge-2'),15000);await moment('the row goes up','1-row');await sleep(400);await page.shot('1-row-b');
  check('reaches Writ of Ash',!!await until(now=>now.node!=='yard',60000));await sleep(4000);await moment('crews and the last wrecks','2-crews');
  await until(now=>now.node!=='aboard',90000);await sleep(5000);await moment('the chase','3-chase');
  const chased=await until(now=>!['aboard','hunt'].includes(now.node),120000);check('stops her',/^desk/.test(chased?.node),chased?.node);await moment('she stops');
  await staging.command('fly',{on:false});await sleep(5000);
  if(process.argv[4]!=='yard'){
  // Centauri Prime.
  await staging.command('sky',{});await sleep(1500);await close();await staging.command('fly',{on:true});
  check('reaches the marker',!!await until(now=>now.node==='lift',40000));
  // The marker is reached: the pilot turns to look where the fleets come from, as anyone would, and then goes to work.
  await staging.command('fly',{on:false});await until(now=>now.events.includes('grid')||now.events.includes('fleets'),15000);
  await staging.command('look',{group:'narn-2'});await until(now=>now.events.includes('under-way'),30000);await moment('the fleet flies in','4-fleet');await sleep(6000);await page.shot('4-fleet-b');
  await staging.command('look',{group:'holdout-1'});await until(now=>now.events.includes('first-falls'),30000);await moment('the two who stayed','5-stayed');await staging.command('fly',{on:true});
  await until(now=>now.events.includes('straight-down'),30000);await moment('firing straight down','6-down');
  await until(now=>now.events.includes('second-wave'),30000);await moment('family ships','7-families');await sleep(4000);await page.shot('7-families-b');
  const landing=await until(now=>now.node!=='lift',150000);check('the family ships get out',landing?.node==='landing',JSON.stringify(landing));await moment('down beside the beams','8-landing');
  // Three still views of the bombardment, and the middle of it.
  await staging.command('fly',{on:false});
  for(const [name,at,toward] of [['9-side',[-1000,1900,3000],[-1500,2100,3900]],['9-below',[-1640,1420,4400],[-1300,2600,3500]],['9-above',[-900,2800,2500],[-1830,1300,4550]]]){await staging.command('stand',{system:'centauri_prime',at,toward});await sleep(2500);await moment(name,name);}
  await staging.command('stand',{system:'centauri_prime',at:[-1400,1900,3600],toward:[-1844,1336,4487]});await staging.command('fly',{on:true});
  const steps=await until(now=>now.node!=='landing',120000);check('lands at the palace',steps?.node==='fall',steps?.node);await staging.command('fly',{on:false});await botOn(page,false);
  await sleep(2500);await moment('the doors are locked','10-doors');
  }
  check('no page errors',page.errors.length===0,page.errors[0]);
}catch(error){check('script ran to the end',false,String(error?.stack??error));try{await page?.shot('error');}catch{}}
finally{try{await film?.stop();}catch{}await page?.close();staging?.stop();}
await checks.finish(null,join(outDir,'results.json'));
