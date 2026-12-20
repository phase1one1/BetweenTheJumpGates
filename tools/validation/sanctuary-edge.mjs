// Real Sanctuary escort from the dock, with a disposable staging host and muted desktop Edge.
// Run only after review: node tools/validation/sanctuary-edge.mjs 3760 [outDir]
import {join,resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';

const port=Number(process.argv[2]);if(port!==3760)throw Error('Use assigned port 3760.');
const outDir=resolve(process.argv[3]??'.tmp/sanctuary-review');
const secrets=[],checks=createChecks(secrets),samples=[],moments=new Set();
let page,staging,film;
const event=(s,id)=>s.events?.['sanctuaryBattle:'+id]!==undefined;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const startedCrossing=s=>s.cruiser?.gateRun!=null||s.cruiser?.gateDone||s.cruiser?.departed;
const holding=s=>!s.blockadeDestroyed&&s.cruiser?.status==='Holding for hostile destruction'&&s.posts.cruiser&&distance(s.cruiser.gateLocal,s.posts.cruiser)<100;
const moment=(name)=>{if(!moments.has(name)){moments.add(name);film?.moment(name,{force:true});}};
const view=()=>page.js(`(()=>{const s=globalThis.b5LastState,h=document.querySelector('#flightRadio:not([data-source=beat])'),l=document.querySelector('#flightRadio[data-source=beat]'),t=document.querySelector('#targetViewLabel');return {
  beats:(s?.missionBeats??[]).map(b=>({id:b.id,camera:b.camera,cue:b.cue,line:b.line})),
  hails:(s?.missionHails??[]).map(h=>({id:h.id,speaker:h.speaker,text:h.text})),
  hail:h&&!h.hidden?h.innerText:'',live:document.body.classList.contains('beat-live'),
  beatLine:l&&!l.hidden?l.innerText:'',chase:!!t&&!t.hidden,music:globalThis.b5Music?.()??null};})()`);
try{
  mkdirSync(outDir,{recursive:true});
  page=await launchEdge({name:'sanctuary',outDir,width:1280,height:720,reducedMotion:false});
  const root=await buildClient(join(outDir,'client'));
  staging=await startStagingHost({script:'tools/validation/sanctuary-host.mjs',port,staticRoot:root,controlDir:join(outDir,'control')});secrets.push(...staging.secrets);
  const url=new URL(staging.url);url.searchParams.set('music','1');
  if(!await joinAsPilot(page,url.href,'Sanctuary run',{focus:false}))throw Error('Could not join.');
  const staged=(await staging.command('start')).outcome.result;
  checks.check('staged at docked Sanctuary choice',staged?.ok&&staged.node==='sanctuaryDock'&&staged.docked&&staged.portId==='station',JSON.stringify(staged));
  if(!staged?.ok)throw Error('Could not stage.');
  film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets});
  const selector='#missionDock [data-mission-control$=":choice:refuse"]';
  if(!await page.waitForSelector(selector,30000,{visible:true}))throw Error('Refuse choice missing');
  await page.shot('01-choice');checks.check('refused through client',await page.click(selector));moment('refuse choice');
  if(!await page.waitFor(`globalThis.b5LastState?.missionSystem?.active?.nodeTitle==='Behind Epsilon III'`,30000))throw Error('Mission did not advance');
  if(!await page.waitForSelector('#undock',15000,{visible:true}))throw Error('Departure missing');
  checks.check('requested departure through client',await page.click('#undock'));
  if(!await page.waitFor(`!globalThis.b5LastState?.pilots?.find(p=>p.account)?.docked`,30000))throw Error('Departure failed');
  await page.mouseClick(1000,650);moment('departure from dock');await page.shot('02-departure');
  let lastPhase,lastNode;const start=Date.now();
  while(Date.now()-start<720000){
    await sleep(350);const reply=await staging.command('status');if(!reply.outcome.ok)throw Error(reply.outcome.error);
    const s=reply.outcome.result;if(!s)continue;const v=await view();samples.push({...s,view:v});
    const phase=s.warship?.incoming??(s.warship?'complete':null);
    if(phase&&phase!==lastPhase){moment('gate arrival '+phase);lastPhase=phase;}
    if(s.node!==lastNode){moment('mission '+s.node);lastNode=s.node;}
    if(event(s,'warship'))moment('arrival zoom');
    for(const name of ['vettari','sheridan']){const hail=v.hails.find(row=>row.id.includes(':event:'+name));if(hail&&v.hail.includes(hail.text)){moment(name+' hail');if(!moments.has(name+' screenshot')){moments.add(name+' screenshot');await page.shot('03-'+name);}}}
    if(event(s,'wave'))moment('exchange ends fighters released');
    if(s.warship?.anchored&&!s.warship.destroyed)moment('Octurion reaches blockade post');
    if(s.escorts.engaging&&s.damage.escortsToWave>0)moment('Alpha Wing engages the blockade fighters');
    if(holding(s))moment('Narn cruiser holds at the fighting position');
    if(holding(s)&&s.damage.cruiserToWarship>0)moment('Narn batteries hit the Octurion');
    if(s.warship?.disabled&&!s.warship.destroyed)moment('Octurion disabled blockade still active');
    if(s.warship?.destroyed&&s.blockadeDestroyed)moment('Octurion destroyed');
    if(startedCrossing(s))moment('Narn gate departure');
    if(s.node==='cruiserEscaped'||s.node==='cruiserLost'){moment('escort result '+s.node);await page.shot('04-result');break;}
  }
  const arrival=samples.find(s=>event(s,'warship')),exchange=samples.filter(s=>event(s,'warship')&&!event(s,'wave'));
  const dockFlight=samples.filter(s=>s.node==='sanctuaryBattle'&&s.pilot&&s.cruiser);
  checks.check('objective marker identifies Narn cruiser from dock',dockFlight.some(s=>s.marker?.entityId===s.cruiser.id),JSON.stringify(dockFlight[0]?.marker));
  const ranges=dockFlight.map(s=>distance(s.pilot.gateLocal,s.cruiser.gateLocal));
  checks.check('escort approached the marked cruiser',ranges.length>1&&ranges[0]>Math.min(...ranges)+500);
  const beatIds=new Set(exchange.flatMap(s=>s.view.beats.map(b=>b.id)));
  checks.check('arrival requests one gate zoom',!!arrival&&beatIds.size===1&&exchange.some(s=>s.view.beats.some(b=>b.id.includes(':beat:warship')&&b.camera==='gate-arrival')),JSON.stringify([...beatIds]));
  for(const name of ['vettari','sheridan'])checks.check(name+' authored hail visible',moments.has(name+' hail'));
  const firstShown=exchange.findIndex(s=>s.view.live),presented=firstShown<0?[]:exchange.slice(firstShown);
  checks.check('camera presentation continuous through exchange',presented.length>2&&presented.every(s=>s.view.live||s.view.chase),JSON.stringify(presented.filter(s=>!s.view.live&&!s.view.chase).map(s=>s.t)));
  checks.check('music engine continues through exchange',presented.length>2&&presented.every(s=>s.view.music?.engine&&!s.view.music.engine.stopped&&s.view.music.cue),JSON.stringify(presented.filter(s=>!s.view.music?.engine||s.view.music.engine.stopped||!s.view.music.cue).map(s=>s.t)));
  const protectedPeriod=samples.filter(s=>event(s,'warship-entry')&&!event(s,'wave'));
  const startPool=protectedPeriod.find(s=>s.cruiser)?.cruiser;
  checks.check('Narn cruiser took no sampled damage during arrival and exchange',!!startPool&&protectedPeriod.every(s=>!s.cruiser||(s.cruiser.hull>=startPool.hull&&s.cruiser.armor>=startPool.armor&&s.cruiser.pool>=startPool.pool-.01)));
  const ceasefire=exchange.filter(s=>s.warship&&s.wave.count>0);
  checks.check('capital and gate fighters held their fire during the open-channel exchange',ceasefire.length>2&&ceasefire.every(s=>
    s.warship.held&&s.warship.shots===0&&s.wave.held===s.wave.count&&s.wave.shots===0&&
    s.cruiser?.weapons.length===0&&!s.stationFire&&s.damage.warshipToCruiser===0&&s.damage.cruiserToWarship===0),JSON.stringify({samples:ceasefire.length}));
  const liveBlockade=samples.filter(s=>event(s,'grid-opens')&&s.warship&&!s.warship.destroyed&&!s.warship.disabled);
  const firstPost=liveBlockade[0]?.warship.gateLocal;
  const drift=firstPost?Math.max(...liveBlockade.map(s=>distance(firstPost,s.warship.gateLocal))):null;
  checks.check('Octurion fought while anchored on the gate approach',liveBlockade.length>2&&drift<100&&liveBlockade.some(s=>s.warship.shots>0)&&liveBlockade.every(s=>
    s.warship.anchored&&s.posts.warship?.z<0&&s.warship.gateLocal.z<0&&Math.hypot(s.warship.gateLocal.x,s.warship.gateLocal.y)<150&&distance(s.warship.gateLocal,s.posts.warship)<150),
  JSON.stringify({samples:liveBlockade.length,gateLocal:firstPost,drift}));
  const stand=dockFlight.filter(holding),firstStand=stand[0];
  const holdSeconds=firstStand?stand.at(-1).t-firstStand.t:0;
  const holdRange=firstStand?Math.hypot(firstStand.cruiser.gateLocal.x,firstStand.cruiser.gateLocal.y,firstStand.cruiser.gateLocal.z):null;
  const holdDrift=firstStand?Math.max(...stand.map(s=>distance(firstStand.cruiser.gateLocal,s.cruiser.gateLocal))):null;
  checks.check('Narn cruiser advanced and held short of the Octurion and gate',holdSeconds>=2&&holdRange>500&&holdDrift<20&&
    firstStand.cruiser.gateLocal.z<firstStand.posts.warship?.z&&distance(dockFlight[0].cruiser.gateLocal,firstStand.posts.cruiser)>500,
  JSON.stringify({gateLocal:firstStand?.cruiser.gateLocal,holdRange,holdSeconds,holdDrift}));
  const standingDamage=firstStand?Math.max(...stand.map(s=>s.damage.cruiserToWarship))-firstStand.damage.cruiserToWarship:0;
  const batteries=[...new Set(stand.flatMap(s=>s.cruiser.weapons))];
  checks.check('Narn batteries removed Octurion HP while the cruiser held',standingDamage>0&&batteries.length>0,JSON.stringify({damage:standingDamage,batteries}));
  const escortFire=samples.filter(s=>event(s,'wave')&&!s.blockadeDestroyed&&s.escorts.engaging>0);
  const escortDamage=Math.max(0,...escortFire.map(s=>s.damage.escortsToWave));
  checks.check('Alpha Wing intervened and damaged blockade fighters',escortFire.some(s=>s.escorts.shots>0)&&escortDamage>0,
    JSON.stringify({samples:escortFire.length,damage:escortDamage}));
  const destruction=samples.find(s=>s.warship?.destroyed&&s.blockadeDestroyed&&event(s,'warship-down'));
  const priorDeparture=samples.find(s=>startedCrossing(s)&&!s.blockadeDestroyed);
  checks.check('Octurion was destroyed before the gate run started',!!destruction&&!priorDeparture,
    JSON.stringify({destruction:destruction?.t,earlyDeparture:priorDeparture?.t}));
  const resumed=firstStand&&samples.find(s=>s.blockadeDestroyed&&s.cruiser&&s.cruiser.gateLocal.z-firstStand.cruiser.gateLocal.z>300);
  checks.check('Narn cruiser moved toward the gate after clearance',!!resumed,JSON.stringify({resumed:resumed?.t,gateLocal:resumed?.cruiser.gateLocal}));
  // Completion removes the cruiser on the same tick that advances the node,
  // so a polling client may never see gateDone. Require a real in-progress
  // gate run as well as the authoritative success transition.
  checks.check('Narn gate crossing progressed and escort succeeded',samples.some(s=>s.blockadeDestroyed&&s.cruiser?.gateRun>0)&&samples.some(s=>s.node==='cruiserEscaped'));
  const clearance=dockFlight.filter(s=>Number.isFinite(s.clearance));
  const closest=clearance.reduce((min,s)=>!min||s.clearance<min.clearance?s:min,null);
  checks.check('escort maintained conservative hull clearance',closest?.clearance>0,
    JSON.stringify({minimum:closest?.clearance,t:closest?.t,collision:closest?.pilot.collision}));
  checks.check('no page errors',page.errors.length===0,page.errors[0]);
}catch(error){checks.check('script completed',false,String(error?.stack??error));}
finally{
  try{await film?.stop();}catch(error){console.log('filmstrip stop',String(error));}
  try{staging?.stop();}catch(error){console.log('host stop',String(error));}
  try{writeFileSync(join(outDir,'observations.json'),JSON.stringify({samples},null,2));}catch(error){checks.check('observations saved',false,String(error));}
  await checks.finish(page,join(outDir,'results.json'));
}
