// node tools/validation/nuclear-launch-edge.mjs [port] [existing-client-dir]; muted Edge, disposable staging host.
import {resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
import {buildClient,startStagingHost,joinAsPilot} from './lib/host.mjs';
import {launchEdge,createChecks,sleep} from './lib/edge.mjs';
const port=Number(process.argv[2]??4300),outDir=resolve('.tmp/nuclear-launch-review');
mkdirSync(outDir,{recursive:true});
const checks=createChecks(),c=checks.check,pages=[],allPages=[];let host;
try{
  const root=process.argv[3]?resolve(process.argv[3]):await buildClient('.tmp/nuclear-launch-client');
  host=await startStagingHost({script:'tools/validation/nuclear-launch-host.mjs',port,staticRoot:root,controlDir:resolve('.tmp/nuclear-launch-control')});
  const seatIds=[],seen=new Set();
  for(const name of ['Nuclear shooter','Nuclear near','Nuclear far']){
    const page=await launchEdge({name:name.replaceAll(' ','-'),outDir,width:1280,height:720});pages.push(page);allPages.push({name,page});
    c(name+' joined',await joinAsPilot(page,host.url,name));
    let newSeat;
    for(let attempt=0;attempt<30&&!newSeat;attempt++){
      const result=await host.command('seats');
      const seats=result.outcome.result??[];
      newSeat=seats.find(seat=>!seen.has(seat.id));
      if(!newSeat)await sleep(250);
    }
    if(!newSeat)throw Error('No new seat for '+name);
    seen.add(newSeat.id);seatIds.push(newSeat.id);
    console.log('joined pilot name',newSeat.name);
    c(name+' own snapshot ready',await page.waitFor(`globalThis.b5LastState?.pilots?.some(p=>p.id===${JSON.stringify(newSeat.id)})`,15000));
  }
  const [shooter,near,far]=seatIds;
  const command=async name=>{const result=await host.command(name,{shooter,near,far});c(name+' staging',result.outcome.ok,result.outcome.error);if(!result.outcome.ok)throw Error(result.outcome.error);};
  await command('setup');await sleep(1000);await pages[1].shot('01-before');
  // A real pilot-to-pilot call is on screen when the real launch warning arrives: the card gives way, the warning is never covered.
  await pages[0].click('#openComms');
  const nearOption=`[...document.querySelectorAll('#commsContact option')].find(o=>o.value.endsWith(${JSON.stringify(near)}))`;
  c('shooter can hail near',await pages[0].waitFor('!!'+nearOption,10000));
  await pages[0].js(`(()=>{const list=document.querySelector('#commsContact');list.value=${nearOption}.value;list.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  c('hail sent',await pages[0].waitFor(`(()=>{const b=document.querySelector('#transmitHail');if(b.disabled||b.hidden)return false;b.click();return true;})()`,10000));
  c('near gets the call',await pages[1].waitFor(`document.querySelector('#flightRadio')?.hidden===false`,10000));
  const cardBefore=await pages[1].js(`document.querySelector('#flightRadio').getBoundingClientRect().top`);
  await command('player');
  c('near sees player launch',await pages[1].waitFor(`!document.querySelector('#nuclearLaunchWarning').hidden`,3000));
  c('warning shows only launch distance and bearing',await pages[1].js(`/^[0-9.]+ (?:m|km) to port · relative bearing [0-9]{3}°$/.test(document.querySelector('#nuclearLaunchWarning span').textContent)`));
  const real=await pages[1].js(`(()=>{const card=document.querySelector('#flightRadio'),r=card.getBoundingClientRect(),w=document.querySelector('#nuclearLaunchWarning').getBoundingClientRect();return {open:!card.hidden,top:r.top,left:r.left,right:r.right,warning:[w.left,w.top,w.right,w.bottom]};})()`);
  c('real call moves below the real launch warning',real.open&&real.top>cardBefore&&real.top>=real.warning[3],JSON.stringify({cardBefore,...real}));
  await pages[1].shot('02-near-player');
  // Layout-only staging of the independently implemented reactor warning; no simulated reactor event.
  await pages[1].js(`(()=>{const e=document.querySelector('#blastWarning');e.firstElementChild.textContent='Reactor breach';e.lastElementChild.textContent='3 s · fly 500 m clear';e.hidden=false;globalThis.b5WarningLayoutObserver=new MutationObserver(()=>{if(e.hidden)e.hidden=false;});globalThis.b5WarningLayoutObserver.observe(e,{attributes:true,attributeFilter:['hidden']});})()`);
  c('both warnings share the top warning row, never overlap each other and clear the weapon labels',await pages[1].js(`(()=>{
    const warning=document.querySelector('#nuclearLaunchWarning'),reactor=document.querySelector('#blastWarning'),weapons=document.querySelector('#reticleWeapons');
    const a=warning.getBoundingClientRect(),b=reactor.getBoundingClientRect(),apart=a.bottom<=b.top+1||b.bottom<=a.top+1||a.right<=b.left+1||b.right<=a.left+1;
    return !warning.hidden && !reactor.hidden && !!warning.closest('#flightWarnings') && apart && a.bottom<weapons.getBoundingClientRect().top && b.bottom<weapons.getBoundingClientRect().top;
  })()`));
  await pages[1].shot('02b-warning-layout');
  await pages[1].js(`(()=>{globalThis.b5WarningLayoutObserver.disconnect();document.querySelector('#blastWarning').hidden=true;})()`);
  await pages[0].shot('03-shooter');await pages[2].shot('04-far');
  c('shooter sees no alert',await pages[0].js(`document.querySelector('#nuclearLaunchWarning').hidden`));
  c('far pilot sees no alert',await pages[2].js(`document.querySelector('#nuclearLaunchWarning').hidden`));
  await sleep(5000);c('alert expires',await pages[1].js(`document.querySelector('#nuclearLaunchWarning').hidden`));
  await pages[2].close();await pages[0].close();pages.splice(2,1);pages.splice(0,1);
  await sleep(1500);
  await command('npc');c('near sees resistance launch',await pages[0].waitFor(`!document.querySelector('#nuclearLaunchWarning').hidden`,3000));
  c('resistance launch observed in solo flight',await pages[0].js(`globalThis.b5LastState?.pilots?.length===1`));
  await pages[0].shot('05-near-npc');
}catch(error){c('script',false,error.message);}finally{
  for(const page of pages)await page.close();host?.stop();
  for(const {name,page} of allPages)c(name+' browser errors',page.errors.length===0,String(page.errors.length));
  await checks.finish(null,resolve(outDir,'results.json'));
}
