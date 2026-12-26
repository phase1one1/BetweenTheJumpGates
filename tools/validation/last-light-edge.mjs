// Headless Edge: Sleeping in Light from the empty dock to the break-up, and the campaign-complete screen.
// Usage: node tools/validation/last-light-edge.mjs <port> [outDir] [--client dir]
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
// No filmstrip here: it captures at half width while the stills are taken, and Edge then tiles them.

const args=process.argv.slice(2),at=args.indexOf('--client'),client=at>=0?args.splice(at,2)[1]:null;
const port=Number(args[0]),outDir=resolve(args[1]??'.tmp/evidence/last-light');
if(!port)throw Error('Pass a port from your assigned range.');
const secrets=[],checks=createChecks(secrets),c=checks.check;
const STATION=[0,0,-1050],friends={'ch1.ionaFate':'free','ch1.ruskHidden':true,'ch2.clinicOpen':false,'ch4.colony':'warned','ch5.convoy':'clean'};
let page,staging;
try{
  const root=client?resolve(client):await buildClient(join(outDir,'client'));
  staging=await startStagingHost({script:'tools/validation/last-light-host.mjs',port,staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  page=await launchEdge({name:'last-light',outDir,width:1280,height:720});
  c('joined',await joinAsPilot(page,staging.url,'Lamp check',{focus:true}));
  c('client loaded',await page.js('!!globalThis.b5LastState?.missionSystem'),await page.js(`document.querySelector('#status')?.textContent??''`));
  const send=async(name,extra)=>{const answer=await staging.command(name,extra);c(name+(extra?.id?' '+extra.id:''),answer.outcome.ok,answer.outcome.error??'');return answer.state;};
  const until=async(node,seconds)=>{for(let i=0;i<seconds*2;i++){const state=(await staging.command('report')).state;if(state?.node===node||state?.stage!=='active')return state;await sleep(500);}return null;};
  await send('past',{years:[[1,'order'],[2,'ambition'],[3,'order'],[5,'order']]});
  await send('stage',{flags:friends});await sleep(3500);await page.shot('01-summons');
  await send('choose',{id:'come'});await sleep(2500);await page.shot('02-empty-dock');
  await send('choose',{id:'there'});
  // The clinic did not open in this campaign, so its place in the far line stays empty.
  await send('stand',{at:[400,190,-90],toward:[1000,-60,-230]});await sleep(5000);await page.shot('03-row-with-a-gap');
  await send('stand',{at:'own',toward:STATION});c('in place',(await until('shuttle',15))?.node==='shuttle');await sleep(9000);await page.shot('04-last-shuttle');
  c('the lights wait',(await until('lamp',60))?.node==='lamp');await page.shot('05-answer-the-lamp');
  await send('stand',{at:[480,120,-110],toward:[1200,-30,-260]});
  await send('choose',{id:'lights'});await sleep(8500);await page.shot('06-lights-answering');
  await send('stand',{at:'own',toward:STATION});c('dark',(await until('dark',20))?.node==='dark');
  const stats=()=>page.js('globalThis.b5WeaponFeel?.().scene?.stationBreakup??null');
  await sleep(9000);await page.shot('07-breakup-1-dark');
  await sleep(15000);await page.shot('08-breakup-2-first-levels');const mid=await stats();c('sections part',mid?.levels===8&&mid.parted>=1,JSON.stringify(mid));
  await sleep(17000);await page.shot('09-breakup-3-apart');
  const late=await stats();c('all sections apart',late?.parted===8,JSON.stringify(late));
  c('ends well',(await until('none',40))?.stage==='success');
  await page.js(`(()=>{const close=document.querySelector('dialog[open] .mission-result-footer button, dialog[open] button');close?.click();return true;})()`);
  await page.js(`document.querySelector('#openStory')?.click()`);await sleep(1500);
  await page.js(`document.querySelector('[data-journal-tab="campaign"]')?.click()`);await sleep(2500);await page.shot('10-journal-after-the-campaign');
  c('record opens',await page.js(`(()=>{const b=document.querySelector('#campaignRecordOpen');b?.click();return !!b;})()`));
  await sleep(2500);c('complete screen',await page.js(`!!document.querySelector('#campaignComplete[open]')`));await page.shot('11-campaign-complete');
  c('no page errors',page.errors.length===0,page.errors.slice(0,3).join(' | '));
}catch(error){c('script completed',false,String(error?.stack??error));}
finally{try{await page?.close();}finally{staging?.stop();}}
await checks.finish(page,'last-light-results.json');
