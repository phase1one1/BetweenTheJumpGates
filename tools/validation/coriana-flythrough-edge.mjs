// Real build, one continuous flight from Coriana gate through the battle to the return order.
// Earlier story, mission acceptance and interstellar travel are staged.
// Windows Node, ports 3767/3776.
// node tools/validation/coriana-flythrough-edge.mjs [--out .tmp/coriana-review] [--seconds 900] [--choice line]
import {join,resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {createChecks,launchEdge,sleep} from './lib/edge.mjs';
import {BOT_HOOK,botInput,botOn,gameState} from './lib/bot.mjs';
import {buildClient,joinAsPilot,startStagingHost} from './lib/host.mjs';
import {startFilmstrip} from './lib/filmstrip.mjs';
import {planetDetour} from '../../packages/sim/planet-flight.mjs';
import {systemBodies} from '../../packages/sim/system-bodies.mjs';

const arg=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i<0?fallback:process.argv[i+1];};
const outDir=resolve(arg('out','.tmp/coriana-review')), maxSeconds=Number(arg('seconds',600)), pick=arg('choice','line');
mkdirSync(outDir,{recursive:true});
const secrets=[], checks=createChecks(secrets), c=checks.check, notes={staging:'Earlier story and interstellar journey only; Coriana gate to finale flown continuously.',samples:[],events:[]};
let page,host,film,running=false,latest=null,loop,started=Date.now(),botState={};
const moment=label=>{notes.events.push({t:+((Date.now()-started)/1000).toFixed(1),label});film?.moment(label,{force:true});};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const hostiles=rep=>Object.values(rep?.groups??{}).flat().filter(s=>s.hostile&&!s.dead&&!s.off&&!s.departed);
const patronFork=node=>/^lastOrder[VSN]$/.test(node);
const debrief={quiet:'success',relieved:'failure'};
let rocks;
const clientBursts=new Set(),crossfire=new Set();
function marker(st){const a=st.missionSystem?.active;if(!a||['choice','wait'].includes(a.objectiveType))return null;
  if(a.position)return {x:a.position[0],y:a.position[1],z:a.position[2]};
  return st.sites?.find(s=>s.id===a.siteId)??st.traffic?.find(s=>s.id===a.targetId)??null;}
function aim(me,target){const x=target.x-me.x,y=target.y-me.y,z=target.z-me.z,raw=Math.atan2(x,z)-me.yaw;
  const yaw=Math.atan2(Math.sin(raw),Math.cos(raw)),pitch=Math.atan2(y,Math.hypot(x,z))-me.pitch,cs=Math.cos(me.roll||0),sn=Math.sin(me.roll||0);
  return {yaw,pitch,range:Math.hypot(x,y,z),turn:clamp(yaw*2.6*cs-pitch*3*sn,-1,1),look:clamp(pitch*3*cs+yaw*2.6*sn,-1,1)};}
async function fly(){
  let targetId;
  await botOn(page,true);
  while(running){
    if(patronFork(latest?.node)||debrief[latest?.node]){await sleep(110);continue;}
    const st=await gameState(page),me=st?.pilots?.find(p=>p.account);
    if(!me||me.docked||st.jump||st.hyper||me.hull<=0){await sleep(200);continue;}
    const escort=latest?.node==='screen';
    const flagship=latest?.groups['white-two']?.[0];
    if(st.scriptedRocks?.length&&!rocks){rocks=st.scriptedRocks;moment('armed asteroids');}
    for(const rock of rocks??[]){
      if(!clientBursts.has(rock.id)&&st.impacts?.some(hit=>hit.layer==='blast'&&distance(hit,rock)<1)){
        clientBursts.add(rock.id);moment('asteroid blast '+clientBursts.size+' on client');
      }
    }
    if(latest?.node==='convergence'&&!latest.detonations.length){
      for(const faction of ['shadow','vorlon']){
        if(crossfire.has(faction))continue;
        const ancientIds=new Set(Object.entries(latest.groups).filter(([group])=>group.startsWith(faction+'-')).flatMap(([,ships])=>ships.map(ship=>ship.id)));
        if(st.shots?.some(shot=>ancientIds.has(shot.ownerId))){
          crossfire.add(faction);
          if(crossfire.size===2)moment('reciprocal ancient crossfire');
        }
      }
    }
    const targets=escort?hostiles(latest).flatMap(hostile=>{
      const ship=st.traffic?.find(row=>row.id===hostile.id),range=ship&&distance(me,ship);
      if(!ship||range>3600||flagship&&distance(ship,flagship)>3000)return [];
      return [{...ship,vx:hostile.vx,vy:hostile.vy,vz:hostile.vz,range,priority:hostile.hull.endsWith('-fighter')?0:1}];
    }):[];
    const target=targets.sort((a,b)=>a.priority-b.priority||(a.range-(a.id===targetId?500:0))-(b.range-(b.id===targetId?500:0)))[0];
    targetId=target?.id;
    const strike=st.scriptedStrikes?.at(-1)?.to;
    const focus=strike?{x:strike[0],y:strike[1],z:strike[2]}:latest?.node==='convergence'?st.scriptedRocks?.[0]:null;
    const watching=!!focus;
    const goal=focus??target??(escort?flagship:null)??marker(st);
    let input={brake:me.speed>30};
    if(goal){
      const lead=target?Math.min(.8,target.range/1170):0;
      const intercept={x:goal.x+(goal.vx??0)*lead,y:goal.y+(goal.vy??0)*lead,z:goal.z+(goal.vz??0)*lead};
      const detour=watching?null:planetDetour(me,intercept,250,systemBodies(st.systemId));
      const a=aim(me,detour??intercept),angle=Math.hypot(a.yaw,a.pitch);
      const hold=detour?150:target?780:escort?620:320;
      const remaining=Math.max(0,a.range-hold),safe=Math.sqrt(2*Math.max(1,me.ratedAcceleration??35)*remaining)*.75;
      const fire=!!target&&!detour&&a.range<1450&&angle<.14;
      input={turn:a.turn,look:a.look,thrust:!watching&&remaining>80&&me.speed<safe&&angle<.45?1:0,
        brake:me.speed>30&&(watching||me.speed>safe||angle>.55),fire,kinetic:fire,pdTarget:target?'traffic:'+target.id:''};
    }
    botState={target:targetId,range:target?Math.round(target.range):null,flagship:flagship?.hp,fire:!!input.fire};
    await botInput(page,input);
    await sleep(105);
  }
}

async function answer(choice){
  await botInput(page,{brake:true});
  await botOn(page,false);
  const selector='.mission-hail [data-mission-control$=":choice:'+choice+'"]';
  if(!await page.waitForSelector(selector,5000,{visible:true}))return false;
  if(!await page.click(selector))return false;
  moment('answer sent: '+choice);
  return true;
}

function recordedChoice(history,node){
  if(!node)return false;
  const start=history.findIndex(event=>event.node===node);
  if(start<0)return false;
  const answer=history[start+1];
  return answer?.choice===pick;
}
try{
  const root=await buildClient(join(outDir,'client'));
  page=await launchEdge({name:'coriana',outDir,width:1280,height:720,reducedMotion:false,hooks:[BOT_HOOK]});
  host=await startStagingHost({script:'tools/validation/coriana-flythrough-host.mjs',port:3767,staticRoot:root,controlDir:join(outDir,'control')});
  secrets.push(...host.secrets);film=await startFilmstrip(page,{outDir:join(outDir,'filmstrips'),secrets,maxMoments:25});
  if(!c('joined disposable host',await joinAsPilot(page,host.url,'Coriana check',{focus:true})))throw Error('join failed');
  const staged=await host.command('stage',{});if(!c('staged only earlier story and outbound trip',staged.outcome.ok,JSON.stringify(staged.outcome)))throw Error('stage failed');
  latest=staged.state;started=Date.now();moment('Coriana gate arrival');running=true;
  let flightError;loop=fly().catch(error=>{flightError=error;});
  let lastNode='',nodeSince=0,sawHostile=false,contact=false,choiceDone=false,sawFinale=false,missing=0,choiceNode,choiceSent=false;
  const strikeMoments=new Set(),strikeOrder=[];
  let opening,hud,returnOrder,finalNode,preBlast,casualties,firstBlastAt,blastInterval;
  const detonations=new Set(),finaleEvents=new Set();
  while(Date.now()-started<maxSeconds*1000){await sleep(650);
    if(flightError)throw flightError;
    const report=await host.command('report',{},8000);
    if(!report.outcome.ok)throw Error(report.outcome.error);
    latest=report.state;
    if(!latest?.pilotOnline){if(++missing>=4)throw Error('The flown pilot disconnected.');continue;}
    missing=0;
    if(latest.pilot.hull<=0)throw Error('The flown pilot was destroyed.');
    const t=+((Date.now()-started)/1000).toFixed(1),hs=hostiles(latest);
    if(latest.node!==lastNode){moment('node '+lastNode+' to '+latest.node);lastNode=latest.node;nodeSince=t;}
    if(patronFork(latest.node)&&t-nodeSince>20)throw Error('The '+pick+' response never reached mission history. '+(latest.notice??''));
    if(latest.node==='convergence'&&!opening){
      const ships=Object.values(latest.groups).flat();
      opening=Object.fromEntries(['shadow-vessel','shadow-fighter','vorlon-transport','vorlon-fighter']
        .map(hull=>[hull,ships.filter(ship=>ship.hull===hull).length]));
      moment('opening fleets');
    }
    const vanguard=(latest.groups['shadow-vanguard']??[]).filter(ship=>!ship.dead);
    if(latest.node==='convergence'&&!latest.detonations.length)preBlast=vanguard;
    for(const id of latest.detonations){
      if(detonations.has(id))continue;
      detonations.add(id);
      if(detonations.size===1)firstBlastAt=latest.eventTimes['convergence:'+id];
      if(detonations.size===2){
        const start=latest.history.find(row=>row.node==='convergence')?.at;
        const screen=latest.history.find(row=>row.node==='screen')?.at;
        const secondBlastAt=latest.eventTimes['convergence:'+id]??screen-start;
        blastInterval=secondBlastAt-firstBlastAt;
        casualties=preBlast?.filter(ship=>!vanguard.some(live=>live.id===ship.id)).length;
      }
      moment('asteroid detonation '+id);
    }
    if(latest.node==='screen'&&!notes.reserve){
      const flights=['shadow-fighters','vorlon-fighters'].filter(group=>latest.eventTimes?.['screen:'+group]!==undefined);
      if(flights.length){notes.reserve=flights[0];moment('reserve '+notes.reserve);}
    }
    if(latest.node==='screen'&&latest.elapsed>=5&&!hud){
      moment('White Star 2 defense HUD');
      hud=await page.js(`Object.fromEntries(['assignment','missionClock','battleBar','wardBar','flightRadio'].map(id=>{
        const el=document.getElementById(id);return [id,el?.getClientRects().length?el.innerText:null];
      }))`);
      await page.shot('defense-hud');
    }
    if(hs.length&&!sawHostile){sawHostile=true;moment('first hostile appears');}
    if(hs.some(h=>distance(latest.pilot,h)<2500)&&!contact){contact=true;moment('first contact');}
    for(const strike of latest.strikes??[]){
      const start=strike.id+':start',impact=strike.id+':impact';
      if(!strikeMoments.has(start)){strikeMoments.add(start);strikeOrder.push(strike.kind+' start');moment(strike.kind+' begins');}
      if(strike.age>=strike.seconds&&!strikeMoments.has(impact)){strikeMoments.add(impact);strikeOrder.push(strike.kind+' impact');moment(strike.kind+' impact');}
    }
    for(const id of ['death-cloud-warning','drazi-volunteer','minbari-volunteer']){
      if(finaleEvents.has(id)||latest.eventTimes?.['challenge:'+id]===undefined)continue;
      finaleEvents.add(id);moment(id);
    }
    if(latest.flags?.['canon.ancientsDeparted']&&!sawFinale){sawFinale=true;moment('ancients depart');}
    if(patronFork(latest.node)&&!choiceSent){
      choiceNode=latest.node;
      choiceSent=await answer(pick);
    }
    if(!choiceDone&&recordedChoice(latest.history,choiceNode)){
      choiceDone=true;moment('patron answer recorded: '+pick);
      await botOn(page,true);
    }
    if(notes.samples.length<1000)notes.samples.push({t,node:latest.node,stage:latest.stage,pilot:latest.pilot,bot:botState,eventTimes:latest.eventTimes,strikes:latest.strikes,groups:latest.groups});
    if(latest.stage!=='active'){moment('mission terminal '+latest.stage);await sleep(1800);break;}
    if(debrief[latest.node]){
      // Terminal choices take place at the offering berth (mission-offers.mjs).
      if(t-nodeSince>20)throw Error('No debrief waypoint: '+latest.node);
      const row=(await gameState(page))?.missionSystem?.active;
      if(row?.scene?.kind!=='landing'||!row.scene.debrief||row.scene.here)continue;
      finalNode=latest.node;
      returnOrder=row.scene;
      moment('return for debrief');
      await sleep(1500);
      break;
    }
  }
  c('hostiles appeared',sawHostile);c('pilot reached combat contact',contact);c('patron choice recorded through the visible client control',choiceDone);
  notes.summary={finalNode,returnOrder,stage:latest?.stage,opening,detonations:[...detonations],blastInterval,casualties,clientBursts:clientBursts.size,crossfire:[...crossfire],finaleEvents:[...finaleEvents],hud,strikeOrder,choiceNode,choiceSent,choiceDone,flags:latest?.flags,staging:notes.staging};
  c('each ancient fleet opened with eight capital ships and six fighters',!!opening&&Object.entries(opening).every(([hull,n])=>n===(hull.endsWith('-fighter')?6:8)),JSON.stringify(opening));
  c('both fleets fired before the ambush',crossfire.size===2,[...crossfire].join(', '));
  c('two armed rocks visible in client state',rocks?.length===2);
  c('range-triggered charges fire four seconds apart and destroy passing Shadows',detonations.has('detonate')&&detonations.has('second-blast')&&Math.abs(blastInterval-4)<.25&&casualties>0,JSON.stringify({detonations:[...detonations],blastInterval,casualties,clientBursts:clientBursts.size}));
  c('defense HUD captured with fleet strength and timer',!!hud?.assignment&&hud.battleBar!==null&&!!hud.missionClock,JSON.stringify(hud));
  c('beam and two interceptions occurred in order',strikeOrder.join(',')==='beam start,beam impact,missile start,missile impact,missile start,missile impact',strikeOrder.join(' > '));
  c('Shadow lock warning and both volunteer hails fired',finaleEvents.size===3,[...finaleEvents].join(', '));
  c('canon finale completed',sawFinale);
  c('landing debrief directs pilot back to the original berth',returnOrder?.systemId==='copper_exchange'&&returnOrder.portId==='copper_exchange-port'&&(latest.flags['ch4.screenOutcome']==='held')===(finalNode==='quiet'),JSON.stringify({finalNode,returnOrder}));
  c('no page errors',page.errors.length===0,page.errors[0]);
}catch(error){c('flythrough',false,String(error?.stack??error));}
finally{running=false;await loop?.catch(()=>{});notes.strips=await film?.stop().catch(()=>{});host?.stop();writeFileSync(join(outDir,'notes.json'),JSON.stringify(notes,null,2));}
if(page)await checks.finish(page,'results.json');
else process.exitCode=1;
