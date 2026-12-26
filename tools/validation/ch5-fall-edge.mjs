// Headless Edge: 5.4 The Fall of Centauri Prime. The burning city from the pilot's view, the flown farewell, the slate and both cards of the last fork.
// Usage: node tools/validation/ch5-fall-edge.mjs <port> [outDir] [--client dir] [--city]   (--city: only the stills of the burning city)
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const args=process.argv.slice(2).filter(arg=>arg!=='--city'),cityOnly=process.argv.includes('--city'),at=args.indexOf('--client'),client=at>=0?args.splice(at,2)[1]:null;
const port=Number(args[0]),outDir=resolve(args[1]??'.tmp/evidence/ch5-fall');
if(!port)throw Error('Pass a port from your assigned range.');
const secrets=[],checks=createChecks(secrets),c=checks.check;
const flags={'ch5.conduct':'court','ch4.coopSurvivors':'full','ch5.convoy':'clean','ch5.restitution':'public','ch5.sera':'hidden','ch5.byron':'dossier','ch5.quarantine':true,'ch4.longNight':'council','ch5.flask':'told','ch5.veil':'safe','ch1.report':true,'ch3.lastLightLost':true};
let page,staging,film;
try{
  const root=client?resolve(client):await buildClient(join(outDir,'client'));
  staging=await startStagingHost({script:'tools/validation/ch5-fall-host.mjs',port,staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  page=await launchEdge({name:'ch5-fall',outDir,width:1280,height:720});
  c('joined',await joinAsPilot(page,staging.url,'Corridor',{focus:true}));
  const send=async(name,extra)=>{const answer=await staging.command(name,extra);c(name+(extra?.id?' '+extra.id:''),answer.outcome.ok,answer.outcome.error??'');return answer.state;};
  const report=async()=>(await staging.command('report')).state;
  const until=async(test,seconds)=>{for(let i=0;i<seconds*2;i++){const state=await report();if(test(state))return state;await sleep(500);}return null;};
  // The burning city from where the pilot sees it: the fleet's marker and the descent corridor. Then from the night side, where the flashes are.
  await send('stage',{flags,path:['approach','descent']});
  const planet=[-2312,-1709,6868];
  for(const [name,at] of [['01-city-from-the-marker',[3852,2100,4932]],['02-city-in-descent',[3852,350,4932]]]){
    await send('stand',{system:'centauri_prime',at,toward:planet});await sleep(9000);await page.shot(name);
  }
  if(!cityOnly){
  // The two fleets, flown to the marker.
  await send('stage',{flags,path:['approach','standoff']});await send('stand',{system:'centauri_prime',at:[3852,350,4932],toward:[-2312,-1709,6868]});
  film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips-standoff'),secrets});
  c('the fleets meet',!!(await until(state=>state.node==='standoff',20)));await send('wing',{on:true,follow:'marker'});
  for(const [id,label] of [['hold','10 get in the middle'],['nineteen','11 the first captain waits'],['her-name','12 the last one waits']]){c('heard '+id,!!(await until(state=>state.events?.includes(id),110)));void film.moment(label);await sleep(3500);await page.shot(label.slice(0,2)+'-standoff');}
  c('nobody fires',!!(await until(state=>state.node==='silence',15)));await sleep(8000);void film.moment('13 the lights go out');await page.shot('13-lights-out');
  c('the way down',!!(await until(state=>state.node==='descent',40)));await send('wing',{on:false});await sleep(4000);await page.shot('14-descent');
  for(const id of ['nervous','nothing','corridor'])c('heard '+id,!!(await until(state=>state.events?.includes(id),30)));void film.moment('14 the corridor');await sleep(5500);await film.stop();film=null;
  // The farewell.
  await send('stage',{flags,path:['escort']});
  await send('stand',{system:'epsilon',at:[240,40,180],toward:[7300,300,-2200]});
  film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets});
  await send('wing',{on:true});await sleep(6000);void film.moment('01 setting off');
  let last;for(const [id,label] of [['mara','02 Mara falls in'],['ninth-home','03 Green Ninth falls in'],['noname','04 the ship with no name'],['clinic','05 Ha’Rin'],['found','06 where we may be found']]){
    c('heard '+id,!!(last=await until(state=>state.events?.includes(id),80)));void film.moment(label);await sleep(4000);
    if(id==='clinic')await page.shot('03-farewell-company');
  }
  c('she reaches her jump point',!!(last=await until(state=>state.node!=='escort',60)),JSON.stringify(last?.events));await film.moment('07 the jump');
  c('home again',!!(await until(state=>state.node==='return',40)));await send('wing',{on:false});await film.stop();film=null;
  await send('dock');c('the slate opens',!!(await until(state=>state.node==='slate',10)));await sleep(3000);await page.shot('04-slate');
  await page.js(`(()=>{const list=[...document.querySelectorAll('*')].filter(e=>e.scrollHeight>e.clientHeight+80&&getComputedStyle(e).overflowY!=='visible'&&e.clientHeight>120&&e.offsetParent);list.at(-1)?.scrollBy(0,400);return list.length;})()`);await sleep(600);await page.shot('05-slate-lower');
  await send('choose',{id:'done'});await sleep(2500);await page.shot('06-two-sets-of-papers');
  await page.js(`document.querySelector('#openStory')?.click()`);await sleep(2000);await page.shot('07-journal');
  await page.js(`document.querySelector('dialog[open]')?.close()`);
  await send('stage',{flags,path:['slate'],account:{rangerCommissionClaimed:true}});await send('choose',{id:'done'});await sleep(2500);await page.shot('08-papers-for-a-white-star-captain');
  await send('stage',{flags,path:['slate'],account:{rangerCommissionClaimed:false,patrons:{compact:'shadow'}}});await send('choose',{id:'done'});await sleep(2500);await page.shot('09-papers-closed');
  }
  c('no page errors',page.errors.length===0,page.errors.slice(0,3).join(' | '));
}catch(error){c('script completed',false,String(error?.stack??error));}
finally{try{await film?.stop();}catch{}try{await page?.close();}finally{staging?.stop();}}
await checks.finish(page,'ch5-fall-results.json');
