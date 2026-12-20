// Flies 4.4 from the staged Mars exit, across Earth orbit and home to Babylon 5.
// Windows Node: node tools/validation/endgame-fleet-edge.mjs [out-dir] [loadout]
import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {BOT_HOOK,botInput,botOn,flyTo,sendMessage} from './lib/bot.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {planetDetour} from '../../packages/sim/planet-flight.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';

const port=Number(process.env.B5_ENDGAME_PORT??3770),outDir=resolve(process.argv[2]??'.tmp/endgame-fleet');
const loadout=process.argv[3]??'white-star-ranger';
mkdirSync(outDir,{recursive:true});
const secrets=[],checks=createChecks(secrets),check=checks.check;
const notes={loadout,moments:[],samples:[],captions:{outward:[],inward:[]}};
const platformGroups=['grid','grid-west','grid-east','grid-final'];
const events=new Set(),localIds=new Set(),fleetStarts=new Map(),launcherMounts=new Map(),pilotHits=new Set();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clamp=value=>Math.max(-1,Math.min(1,value));
const alive=ship=>!ship.destroyed&&!ship.disabled&&ship.hull>0;
let page,staging,film,lastReport,started,shotCount=0,targetId;
let showedOutward=false,showedCharge=false,chargedPlatforms=0,fleetMoved=false,ramStart,ramDistance=0;
let apolloVisible=false,apolloFired=false,twinLaunchSeen=false,localDown=0;

function milestone(label){
  notes.moments.push({seconds:Math.round((Date.now()-started)/100)/10,label});
  film?.moment(label,{force:true});
  console.log(label);
}

async function report(){
  const reply=await staging.command('report',{},8000);
  if(!reply.outcome.ok)throw Error(reply.outcome.error);
  return reply.state;
}

// Read the actual public ship and objective telemetry. The host's report
// identifies authored groups but cannot supply flight input or teleport us.
async function flightView(){
  const read=()=>{
    const state=globalThis.b5LastState, active=state?.missionSystem?.active;
    if(!state)return null;
    const visibleText=selector=>{
      const node=document.querySelector(selector);
      return node?.getClientRects().length&&getComputedStyle(node).visibility!=='hidden'?node.innerText.trim():'';
    };
    return {systemId:state.systemId,jumping:!!state.jump||!!state.hyper,pilot:state.pilots.find(pilot=>pilot.account),
      objective:active&&{position:active.position,title:active.nodeTitle,target:active.targetId},tick:state.tick,
      ships:state.traffic?.filter(ship=>ship.id.startsWith(active?.runId+':')),
      captions:['#flightRadio','#dispatch'].map(visibleText).filter(Boolean)};
  };
  return page.js('('+read+')()');
}

function aim(pilot,goal){
  const x=goal.x-pilot.x,y=goal.y-pilot.y,z=goal.z-pilot.z;
  const relative=Math.atan2(x,z)-pilot.yaw,yaw=Math.atan2(Math.sin(relative),Math.cos(relative));
  const pitch=Math.atan2(y,Math.hypot(x,z))-pilot.pitch;
  const sin=Math.sin(pilot.roll??0),cos=Math.cos(pilot.roll??0);
  return {angle:Math.hypot(yaw,pitch),turn:clamp(3*(yaw*cos-pitch*sin)),look:clamp(3*(pitch*cos+yaw*sin))};
}

function steer(pilot,goal,system,hold){
  const detour=planetDetour(pilot,goal,250,systemBodies(system));
  const leg=detour??goal,range=distance(pilot,leg),input=aim(pilot,leg);
  const remaining=Math.max(0,range-(detour?150:hold));
  const safe=Math.sqrt(2*Math.max(1,pilot.ratedAcceleration??35)*remaining)*.74;
  return {turn:input.turn,look:input.look,thrust:remaining>100&&input.angle<.43&&pilot.speed<safe?1:0,
    brake:pilot.speed>30&&(input.angle>.55||pilot.speed>safe)};
}

function fight(view,rep){
  const pilot=view.pilot;
  const targets=events.has('grid:event:scorched-earth')?localIds:new Set(rep.groups['grid-wing']?.ships.map(ship=>ship.id));
  const candidates=(view.ships??[]).filter(ship=>targets.has(ship.id)&&alive(ship));
  const target=candidates.find(ship=>ship.id===targetId)??candidates.sort((a,b)=>distance(a,pilot)-distance(b,pilot))[0];
  targetId=target?.id;
  if(!target){
    // Keep the scripted final approach in view after our own sector is clear.
    const id=rep.groups['grid-final']?.ships[0]?.id??rep.groups.flagship?.ships[0]?.id;
    const focus=view.ships?.find(ship=>ship.id===id);
    const line=focus&&aim(pilot,focus);
    return {turn:line?.turn??0,look:line?.look??0,brake:pilot.speed>20,fire:false};
  }
  const range=distance(pilot,target),lead=Math.min(.9,range/1250);
  const goal={x:target.x+(target.vx??0)*lead,y:target.y+(target.vy??0)*lead,z:target.z+(target.vz??0)*lead};
  const input=steer(pilot,goal,view.systemId,980),line=aim(pilot,goal);
  const fire=range<1600&&line.angle<.14;
  if(fire)shotCount++;
  return {...input,fire,kinetic:fire,pdTarget:'traffic:'+target.id};
}

function observe(rep,view){
  const firstLabel={
    'grid:event:scorched-earth':'Crosby warns the grid has turned on Earth',
    'closing:event:ramming':'Agamemnon begins its ramming approach',
    'closing:event:apollo-arrives':'Apollo jumps in',
    'closing:event:apollo-shot':'Apollo fires on the last platform',
    'closing:event:grid-dark':'Grid dark'
  };
  for(const event of rep.events??[]){
    if(events.has(event))continue;
    events.add(event);
    if(firstLabel[event])milestone(firstLabel[event]);
  }
  for(const ship of rep.groups.grid?.ships??[])localIds.add(ship.id);
  const previouslyHit=pilotHits.size;
  for(const hit of rep.hits??[])if(localIds.has(hit.targetId)&&['shield','armor','hull'].includes(hit.layer))pilotHits.add(hit.id);
  if(!previouslyHit&&pilotHits.size)milestone('Player weapons hit a centre platform');
  const platforms=new Set(platformGroups.flatMap(group=>(rep.groups[group]?.ships??[]).map(ship=>ship.id)));
  const apollo=new Set((rep.groups.apollo?.ships??[]).map(ship=>ship.id));
  apolloVisible ||= apollo.size>0;
  apolloFired ||= rep.scriptedBeams?.some(beam=>apollo.has(beam.from));
  for(const shot of rep.shots??[]){
    if(apollo.has(shot.ownerId))apolloFired=true;
    if(shot.kind!=='missile'||!platforms.has(shot.ownerId)||!shot.mountId)continue;
    let mounts=launcherMounts.get(shot.ownerId);
    if(!mounts){mounts=new Set();launcherMounts.set(shot.ownerId,mounts);}
    mounts.add(shot.mountId);
    if(mounts.size>=2&&!twinLaunchSeen){
      twinLaunchSeen=true;
      milestone('A platform fires from both launchers');
    }
  }
  if((rep.groups.grid?.down??0)>localDown){
    localDown=rep.groups.grid.down;
    milestone('Assigned platforms stopped '+localDown+' of '+rep.groups.grid.count);
  }
  if(rep.node!=='grid'&&rep.node!=='closing')return;
  const charging=rep.charges?.length>0;
  if(!charging&&!events.has('grid:event:scorched-earth')&&!showedOutward){showedOutward=true;milestone('Platforms defend outward');}
  if(charging){
    chargedPlatforms=Math.max(chargedPlatforms,rep.charges.reduce((count,row)=>count+row.ids.length,0));
    if(!showedCharge){showedCharge=true;milestone('The Earthward beams begin charging');}
  }
  const phase=events.has('grid:event:scorched-earth')?'inward':'outward';
  for(const caption of view?.captions??[]){
    if(!notes.captions[phase].includes(caption)&&notes.captions[phase].length<18)notes.captions[phase].push(caption);
  }
  for(const group of Object.values(rep.groups))for(const ship of group.ships){
    if(ship.hostile||!alive(ship)||!['omega','white-star','starfury'].includes(ship.hullId))continue;
    if(!fleetStarts.has(ship.id))fleetStarts.set(ship.id,ship);
    const moved=distance(ship,fleetStarts.get(ship.id));
    if(moved>350&&ship.speed>65&&!fleetMoved){fleetMoved=true;milestone('Allied fleet closes at combat speed');}
  }
  const flagship=rep.groups.flagship?.ships[0],platform=rep.groups['grid-final']?.ships[0];
  if(rep.node==='closing'&&flagship&&platform){
    const range=distance(flagship,platform);
    ramStart??=range;
    if(events.has('closing:event:ramming'))ramDistance=Math.max(ramDistance,ramStart-range);
  }
}

async function clickChoice(container,id){
  const selector=container+' [data-mission-control$=":choice:'+id+'"]';
  if(!await page.waitForSelector(selector,20000,{visible:true})||!await page.click(selector))throw Error('Could not click the '+id+' response');
}

async function settle(){
  // Gate staging yields to manual steering, including a latched brake input.
  await botInput(page,{});
  // Quiet is a single-answer radio beat, normally advanced automatically.
  // Keep the actual response available if the server presents the card instead.
  if(!await page.waitFor('globalThis.b5LastState?.missionSystem?.active?.siteId === "station"',3500))await clickChoice('.mission-hail','home');
  if(!await page.waitFor('globalThis.b5LastState?.missionSystem?.active?.siteId === "station"',15000))throw Error('Fly home did not advance the mission');
  await sendMessage(page,'plotCourse',{destination:'epsilon'});
  if(!await page.waitFor('globalThis.b5LastState?.jump || globalThis.b5LastState?.pilots?.some(pilot => pilot.account && pilot.gateStage)',15000))throw Error('The Babylon 5 course did not engage');
  milestone('Autopilot takes the course to Babylon 5');
  if(!await page.waitFor('globalThis.b5LastState?.systemId === "epsilon" && !globalThis.b5LastState?.jump',240000))throw Error('The course did not reach Babylon 5');
  if(!await flyTo(page,state=>state.sites.find(site=>site.id==='station'),150000))throw Error('Could not fly to Babylon 5’s docking perimeter');
  await botInput(page,{brake:true,interact:true});
  if(!await page.waitFor('globalThis.b5LastState?.pilots?.some(pilot => pilot.account && pilot.docked && pilot.portId === "station")',25000))throw Error('Could not dock for the debrief');
  await botOn(page,false);
  milestone('Reached the Babylon 5 debrief');
  await page.shot('endgame-debrief');
  await clickChoice('#missionDock','done');
  if(!await page.waitFor('document.getElementById("missionResult")?.open',18000))throw Error('The mission result did not open');
  milestone('Settled Endgame at Babylon 5');
  await page.shot('endgame-result');
  lastReport=await report();
  check('real settlement credits and Marcus milestone',lastReport.stage==='success'&&lastReport.result?.credits>0&&lastReport.flags?.['canon.marcusDied']===true,
    JSON.stringify(lastReport.result??{}));
}

try{
  const prebuilt=process.env.B5_ENDGAME_CLIENT;
  const root=prebuilt&&existsSync(join(prebuilt,'index.html'))?resolve(prebuilt):await buildClient(join(outDir,'client'));
  staging=await startStagingHost({script:'tools/validation/endgame-fleet-host.mjs',port,staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...staging.secrets);
  page=await launchEdge({name:'endgame-fleet',outDir,width:1280,height:720,reducedMotion:false,hooks:[BOT_HOOK]});
  if(!await joinAsPilot(page,staging.url,'Endgame flight review',{focus:false}))throw Error('Could not join the disposable host');
  const seeded=await staging.command('seed',{loadout});
  if(!seeded.outcome.ok)throw Error(seeded.outcome.error);
  lastReport=seeded.state;
  notes.entry=seeded.outcome.result;
  check('staged Mars hold leaves the pilot outside Earth’s marker',
    lastReport.node==='earth'&&notes.entry.range>notes.entry.markerRadius&&lastReport.flags?.['ch4.mars']==='held');
  film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets,maxMoments:20});
  started=Date.now();
  milestone('Started from the Mars exit');
  await botOn(page,true);
  let lastPoll=0,lastSample=0,previousNode='earth',missing=0;
  while(Date.now()-started<440000){
    const view=await flightView();
    if(Date.now()-lastPoll>550){
      lastPoll=Date.now();
      lastReport=await report();
      if(!lastReport?.pilotPresent||!lastReport.pilotOnline){
        if(++missing>=4)throw Error('The pilot disconnected before the battle finished');
        continue;
      }
      missing=0;
      if(lastReport.pilot.hull<=0)throw Error('The pilot was destroyed before the battle finished');
      observe(lastReport,view);
      if(lastReport.node!==previousNode){previousNode=lastReport.node;milestone('Objective changed to '+previousNode);}
      if(Date.now()-lastSample>1800){
        lastSample=Date.now();
        notes.samples.push({seconds:Math.round((Date.now()-started)/100)/10,node:lastReport.node,elapsed:lastReport.elapsed,
          pilot:lastReport.pilot,chargeCount:lastReport.charges?.length,hits:pilotHits.size,targetId,
          sectors:platformGroups.map(group=>[group,lastReport.groups[group]?.down??null,lastReport.groups[group]?.count??null])});
      }
      if(lastReport.stage!=='active'||lastReport.nodes?.includes('quiet')||lastReport.nodes?.includes('glassed'))break;
    }
    if(view?.pilot&&view.pilot.hull>0&&!view.pilot.docked&&!view.jumping){
      const goal=view.objective?.position;
      if(lastReport.node==='earth'&&goal)await botInput(page,steer(view.pilot,{x:goal[0],y:goal[1],z:goal[2]},view.systemId,450));
      else if(lastReport.node==='grid')await botInput(page,fight(view,lastReport));
    }
    await sleep(115);
  }
  const sectors=lastReport.groups,launchers=[...launcherMounts].map(([id,mounts])=>({id,mounts:[...mounts]}));
  notes.battle={node:lastReport.node,events:[...events],showedOutward,showedCharge,chargedPlatforms,
    fleetMoved,ramDistance,apolloVisible,apolloFired,launchers,pilotHits:pilotHits.size,fireInputs:shotCount};
  check('flew the Earth marker and saw both combat phases',showedOutward&&showedCharge&&events.has('grid:event:scorched-earth'));
  check('saw both phase captions',notes.captions.outward.some(text=>/missiles up|break the salvos/i.test(text))&&
    notes.captions.inward.some(text=>/Crosby|last order turned|lost the override/i.test(text)));
  check('fleet moved and the player landed damaging hits',fleetMoved&&pilotHits.size>0&&shotCount>0,String(pilotHits.size));
  check('one defence platform fired from two distinct missile mounts',launchers.some(row=>row.mounts.length>=2),JSON.stringify(launchers));
  check('six platforms were present across local and outlying sectors',platformGroups.every(group=>sectors[group]?.count>0)&&
    platformGroups.reduce((sum,group)=>sum+(sectors[group]?.count??0),0)===6);
  check('Agamemnon came forward and Apollo destroyed the last platform',events.has('closing:event:ramming')&&ramDistance>100&&
    events.has('closing:event:apollo-shot')&&apolloVisible&&apolloFired&&sectors['grid-final']?.down===1);
  notes.approach=lastReport.approach;
  const {arrival,beforeShot,shot,closest}=notes.approach;
  check('Agamemnon closed at full speed when Apollo fired',!!(arrival&&beforeShot&&shot&&
    arrival.seconds<beforeShot.seconds&&beforeShot.seconds<shot.seconds&&shot.seconds-beforeShot.seconds<.25&&
    arrival.range>beforeShot.range&&beforeShot.range>shot.range&&beforeShot.speed>0&&shot.speed>=shot.speedLimit*.999&&
    beforeShot.platformHull>0&&shot.platformHull===0&&shot.hull===beforeShot.hull),JSON.stringify(notes.approach));
  check('Agamemnon stayed clear of Earth after the shot',!!(closest&&closest.clearance>0&&closest.hull===shot.hull),JSON.stringify(closest));
  check('the platform exploded before the bow reached it',!!(notes.approach.detonation&&notes.approach.nearestWreck?.clearance>0),JSON.stringify(notes.approach.nearestWreck));
  const quiet=lastReport.nodes?.includes('quiet');
  check('the player cleared the assigned sector and reached the success branch',quiet&&sectors.grid?.count===sectors.grid?.down,lastReport.notice);
  if(quiet)await settle();
  check('no page errors',page.errors.length===0,page.errors[0]);
}catch(error){
  check('Endgame desktop flight',false,String(error.stack??error));
  if(film&&started)milestone('Flight check failed');
}finally{
  await film?.stop().catch(()=>{});
  staging?.stop();
  writeFileSync(join(outDir,'notes.json'),JSON.stringify(notes,null,2));
}
if(page)await checks.finish(page,'results.json');
else process.exitCode=1;
