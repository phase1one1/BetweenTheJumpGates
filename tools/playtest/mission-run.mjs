// One mission flown whole, in one process: node tools/playtest/mission-run.mjs '{"mission":"ch1-firing-line","player":"newcomer","route":["answer",...],"name":"main","out":"file.json"}'
// The pilot starts docked where the mission's contact is, and nothing is placed after that. The result file holds what the evidence page needs.
// With `past` (a character of past.mjs) the pilot comes out of a save (`save`, or a new campaign) with everything it did before, and the save
// goes on in `saveTo`. Without a mission it takes what the game offers it next.
// With `scene` ({step, count, from, lead}) the flight begins at that step of the mission and ends when so many steps are over (scene.mjs). All times
// count from there; a recording also holds the last seconds before it.
// With `skims` the pilot does not stay to read the scenes.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {openSeat} from './seat.mjs';
import {inTransit} from './screen.mjs';
import {createMissionPlayer} from './mission-player.mjs';
import {board,missionById,readyFor,shipFor,loadoutName} from './mission-start.mjs';
import {playSession,playTape,randomFrom} from './session.mjs';
import {allChecks} from './checks.mjs';
import {battleCount} from './battle-count.mjs';
import {sameHarness} from './version.mjs';
import {activityLog,doing,fatesOf} from './activity.mjs';
import {berth,casesOf,nextMission,offersFor,opened,preferOf,sayCase} from './past.mjs';
import {worthOf} from './worth.mjs';
import {boardAs} from './parity/ship.mjs';
import {createWorldWatch} from './world-watch.mjs';
import {createSceneWatch} from './scene-watch.mjs';
import {mistakeLog} from './mistakes.mjs';
import {createVitals} from './vitals.mjs';
import {skillOf} from './skill.mjs';
import {verdictOf} from './verdict.mjs';
import {createRecorder} from './recorder.mjs';
import {panelText,contraryIn} from './instruction.mjs';
import {exitOf,paceOf} from './mechanics.mjs';
import {berthBefore,cutToScene,reachScene,sayGiven,sceneOver,TAIL,walkUpTo,wayTo} from './scene.mjs';

let job=JSON.parse(process.argv[2]);const old=job.replay&&JSON.parse(readFileSync(job.replay,'utf8')),at=job.at;if(old)job={...old.job,replay:job.replay};else sameHarness(job);
let subject=job.mission&&missionById(job.mission);const seed=job.seed??1,seconds=(job.minutes??45)*60,wall=()=>Number(process.hrtime.bigint())/1e9,began=wall();
const digest=tape=>createHash('sha1').update(JSON.stringify(tape)).digest('hex').slice(0,12),round=value=>Math.round(value*10)/10;
const tape=[],checks=allChecks(),battles=battleCount(),offers=checks.find(check=>check.id==='offer-holds');
const LEAD=6; // seconds of the step before a scene that its recording shows, while the client is still loading the ships
const recorder=job.record?createRecorder(job.record,job.scene?{lead:LEAD}:{}):null;
let seat;
seat=await openSeat({seed,...(recorder&&{heard:recorder.message}),...(job.past?{save:job.save?gunzipSync(readFileSync(job.save)).toString():true}:{board:job.ship?(region,id,name)=>{boardAs(region.get('epsilon'),id,name,job.ship);}:board(subject)}),tape(act,argument){tape.push([seat?.room.steps??0,act,argument]);recorder?.act((seat?.room.steps??0)/30,act,argument);if(act==='click'&&seat)offers.pressed(argument[1],seat.time);}});
recorder?.joined(seat.truth.pilotId,Date.now()-seat.time*1000);
let definition,start;
if(job.past){
  const {region,pilotId}=seat.truth,open=()=>offersFor(region,pilotId);
  subject??=nextMission(region,pilotId,job.past,new Set(job.skip??[]));
  const offer=subject&&open().find(row=>row.id===subject.id);
  if(!subject||!opened(region,pilotId,subject.id)){console.log(subject?`${job.past} is not offered ${subject.id}: ${offer?.why??'not listed'}`:`${job.past} has nothing more to do.`);if(job.out)writeFileSync(job.out,JSON.stringify({job,label:job.label,past:job.past,mission:subject?.id??null,status:subject?'not offered':'story over',why:offer?.why??null,left:open()}));process.exit(0);}
  // A campaign that flies only some of its missions: this one is walked by campaign.mjs.
  if(job.only&&!(job.only==='story'?subject.kind==='campaign':job.only.split(',').includes(subject.id))){writeFileSync(job.out,JSON.stringify({mission:subject.id,status:'skipped'}));process.exit(0);}
  definition=subject;job.route??=preferOf(job.past,definition);start={...berth(region,pilotId,definition),flags:{...region.missionGraph.flags}};job.mission=subject.id;
}else({definition,set:start}=readyFor(subject,seat.truth,job.given));
if(casesOf(definition).length)start.solved=casesOf(definition).map(sayCase);
if(old){
  // A scene's tape begins at the berth its pilot was walked to. The times of its result count from the scene, `later` seconds after that.
  const later=old.scene?old.scene.opened+old.scene.seconds:0,when=at&&at+later;
  if(old.scene)walkUpTo({...seat.truth,definition,way:wayTo(definition,old.scene.step),to:old.scene.from});
  const {history}=await playTape({seat,tape:old.tape,seconds:at?when+3:old.seconds+later+3,onLook({time,screen}){
    if(at&&[when-10,when-.2,when+2].some(one=>time>=one&&time<one+.2))console.log(`\n${(time-later).toFixed(1)} s (${screen.view})\n`+[...screen.text].map(([area,text])=>`    ${area}: ${text.slice(0,300)}`).join('\n')+'\n    marks: '+JSON.stringify(screen.marks));
  }});
  if(at)for(const row of history.filter(row=>row.at>when-30&&row.at<=when))console.log(`  ${(row.at-later).toFixed(1)} ${row.area}: “${row.was.slice(0,90)}” → “${row.now.slice(0,140)}”`);
  const same=old.tape.filter(row=>row[0]<=seat.room.steps-6);
  const off=same.findIndex((row,i)=>JSON.stringify(row)!==JSON.stringify(tape[i]));if(off>=0)console.log('First difference at act',off,'of',same.length,JSON.stringify(same.slice(off-1,off+3)),JSON.stringify(tape.slice(off-1,off+3)));
  console.log(`Replay ${digest(tape.slice(0,same.length))===digest(same)?'matches':'DIFFERS FROM'} the tape.`);process.exit(0);
}

// A single scene: walked to the last berth before it, flown on from there.
let scene=null,lead=0;
if(job.scene){
  const {step,count=1}=job.scene,way=wayTo(definition,step),began=seat.time;
  const by=(definition.offer??definition.contact)?.by,came=way?await reachScene({seat,definition,way,step,from:job.scene.from??berthBefore(definition,way),by,random:randomFrom(seed*17+3),walked:()=>recorder?.cut(seat.room.steps/30)}):{error:definition.nodes[step]?'no way leads to that step':'there is no such step'};
  if(came.error){console.log(`${definition.id} “${step}” was not reached: ${came.error}`);if(job.out)writeFileSync(job.out,JSON.stringify({job,label:job.label,past:job.past,mission:definition.id,version:definition.version,status:'not reached',why:came.error}));process.exit(0);}
  scene={step,count,set:way.given.map(sayGiven),chance:way.chance,...came,opened:round(began)};
  job.route=[...way.labels,...(job.route??[])];lead=recorder?.begin(seat.room.steps/30,Date.now())??0;seat.startClock();
}
const player=createMissionPlayer(job.player,randomFrom(seed*31+7),{title:definition.title,by:(definition.offer??definition.contact)?.by,apart:!!definition.apart,prefer:job.route??[],...(job.able&&{able:job.able}),skill:skillOf(job.skill),skims:!!job.skims});
const watch=createWorldWatch(),scenes=createSceneWatch(definition),mistakes=mistakeLog(),vitals=createVitals(definition);
if(scene)Object.assign(player,{accepted:true,launched:!scene.docked});
let contrarySince=null;
const steps=[],quiet=[],wards=new Map(),radio=[],visited=new Set(),hands=activityLog(),ships=new Map(),said=new Map(),sent=new Map(),diedIn=[];let here,ahead=null,deaths=0,run=null,node='',news=0,standing=null,stopped,threat=0,contact=null;
const own=truth=>truth.state.pilots.find(row=>row.id===truth.pilotId);
function look({time,screen,changes,truth}){
  const row=truth.state.missionSystem?.active;standing??={...own(truth)?.account?.missionStanding};
  // The step's id comes from the room, which is a moment ahead of the screen: it counts once the screen shows the same step.
  const live=truth.region.missionGraph?.runs.findLast(one=>one.definitionId===definition.id&&one.stage==='active');
  if(live&&live.node!==here){ahead=ahead?.node===live.node?ahead:{node:live.node,time};if(!row||definition.nodes[live.node]?.title===row.nodeTitle&&row.nodeTitle!==definition.nodes[here]?.title||time-ahead.time>=.4)here=live.node;}
  if(row&&(row.definitionId===definition.id||!run&&row.status==='active')){run=row;const key=(here??row.nodeTitle)+'/'+row.status;
    if(key!==node){node=key;steps.push({at:round(time),node:row.status==='active'?here:undefined,title:row.nodeTitle??row.title,status:row.status,objective:row.objectiveType,system:truth.state.systemId,panel:screen.line('dispatch').slice(0,300),clock:screen.line('missionClock').slice(0,120),scene:(row.text??'').slice(0,1200)});}}
  // The room of a flight apart from the campaign closes as soon as it is over.
  if(truth.flown?.missionId===definition.id&&!['success','failure','abandoned'].includes(steps.at(-1)?.status))steps.push({at:round(time),title:definition.title,status:truth.flown.status??'abandoned',system:truth.state.systemId,panel:'',clock:'',scene:''});
  // What a player could notice of this step: the words of the scene at their fullest, the voices on the radio, the ships the job marks.
  const step=steps.at(-1);
  if(step&&row){
    visited.add(row.node??Object.entries(definition.nodes).find(([,node])=>node.title===row.nodeTitle&&(node.text??'').slice(0,60)===(row.text??'').slice(0,60))?.[0]);
    const words=screen.line('missionDock')||screen.line('social-dialogue')||screen.line('departureCatch');if(words.length>(step.words??'').length)step.words=words.slice(0,4000);
    for(const ship of screen.ships){const label=ship.label.replace(/ · (Behind|[\d.]+ k?m|\d+%)/g,'');if(!(step.met??=[]).includes(label)&&step.met.length<40)step.met.push(label);}
    const heard=screen.line('flightRadio'),spoke=radio.at(-1);if(spoke&&spoke.until===undefined&&spoke.text!==heard.slice(0,700))spoke.until=round(time);
    // A line that another came over still stands under it for a while (the box keeps what nobody had time to read).
    const under=screen.line('flightRadioEarlier');if(under)for(const row of radio.slice(-6))if(row!==spoke||row.until!==undefined){const said=row.text.replace(/^.*?Open channel /,'').replace(/ ×$/,'');if(said.length>3&&under.includes(said.slice(0,60)))row.under=round((row.under??0)+.2);}
    if(heard&&(spoke?.text!==heard.slice(0,700)||spoke.until!==undefined)&&radio.length<200)radio.push({at:round(time),text:heard.slice(0,700)});
  }
  // What the panel says once the step has stood for a few seconds in flight, without the two titles.
  if(step&&row?.status==='active'&&screen.view==='flight'&&!inTransit(screen)&&step.told===undefined&&time-step.at>=5)
    step.told=panelText(screen,[row.title,definition.title,row.nodeTitle]);
  // Keeping still beside what is scanned, or at the place to be held, for three seconds and more, while the screen says to fly on.
  if(step?.node&&screen.view==='flight'&&step.contrary===undefined&&paceOf(definition.nodes[step.node])==='hold'&&/\bscanning\b|Observing|recording/i.test(screen.line('scanReadout')+screen.line('flightObserve'))){
    const line=contraryIn(screen);if(!line)contrarySince=null;else{contrarySince??=time;if(time-contrarySince>=3)step.contrary=line;}
  }
  watch.look({time,screen,truth,step:row?.status==='active'&&row.definitionId===definition.id?here:undefined,run:live,node:definition.nodes[here]});
  const active=row?.status==='active'&&row.definitionId===definition.id,pilotRow=own(truth);
  vitals.look({time,truth});
  scenes.look({time,screen,truth,step:active?here:undefined,run:live});
  mistakes.look({time,screen,here:active&&live?.node===here?here:undefined,systemId:truth.state.systemId,goalSystem:row?.systemId,speed:pilotRow?.speed??0,fighting:!!player.engaged,idle:job.player==='idle'||!!player.handsOff||!!player.slow,hands:seat.hands,following:!!player.following,holdsFire:!!player.holdsFire});
  // A pilot who takes a person's time over each step.
  if(job.pace&&player.at!==here)player.slow=job.pace[here]?{...job.pace[here]}:null;
  player.at=here;player.letFail=job.letFail;player.noPause=job.noPause;
  recorder?.look({time,state:truth.state,pilotId:truth.pilotId});
  hands.look(time,doing(screen,player,row?.objectiveType));fatesOf(ships,truth.state);
  // Every long line that stood on the screen, and every line the server gave this pilot because of its past (the voices of a scene).
  for(const {area,now} of changes)if(now.length>25&&!/^(atlas|gameTitle|view|status|hyperOverlay|bearing|missionCue|targetMotion|portServices|serviceDesk|deathReport)|mark$/.test(area)&&said.size<900&&!said.has(area+now.replace(/[\d.,:]+/g,'#')))said.set(area+now.replace(/[\d.,:]+/g,'#'),{at:round(time),area,text:now.slice(0,6000)});
  for(const voice of row?.voices??[])if(row.scene?.here!==false&&!sent.has(voice.text))sent.set(voice.text,{at:round(time),step:row.nodeTitle,speaker:voice.speaker,text:voice.text});
  // Shot down: the step that ends while the pilot is being recovered was not done by flying.
  if((player.deaths??0)>deaths){deaths=player.deaths;diedIn.push({at:round(time),step:step?.title,objective:step?.objective,since:step?.at,told:player.diedOf});}
  // Quiet: in flight, outside a jump, with no new words, no mark and no enemy.
  const busy=screen.view!=='flight'||inTransit(screen)||screen.line('combatWarning')||changes.some(change=>/^(flightRadio|objective|dispatch|view|combatWarning|scanReadout|missionPhase)|mark$/.test(change.area));
  if(busy){if(time-news>=30)quiet.push([round(news),round(time-news)]);news=time;}
  if(screen.line('combatWarning')){threat+=.2;contact??=round(time);}
  for(const ship of truth.state.traffic??[])if(ship.missionRole==='protect')wards.set(ship.name??ship.id,Math.round(100*(ship.hull??0)/(ship.maxHull||ship.hull||1)));
  // A recording goes on for a moment, so that the last thing that happened can be seen.
  if(scene&&sceneOver(steps,scene.count)){scene.end??=time;if(time-scene.end>=(recorder?TAIL:0))player.done??='the scene is over';}
  // A flight apart from the campaign has no result screen: it ends with the way home, and the campaign record after a success.
  if(definition.apart&&['success','failure','abandoned'].includes(steps.at(-1)?.status)&&time-steps.at(-1).at>=12){player.result??={at:round(time),text:screen.all,title:definition.title};player.done??='back at the berth';}
  if(player.done)throw look;
}
try{await playSession({seat,player,checks:[...checks,battles],seconds,onLook:look});}catch(error){if(error!==look)stopped=String(error.stack??error).split('\n').slice(0,5).join(' ');}
if(seat.time-news>=30)quiet.push([round(news),round(seat.time-news)]);

// How it ended. The mission's own status is the record; the page shows what the player read.
const all=JSON.stringify(own(seat.truth)?.account?.missionResult??null);
const result=JSON.parse(all),last=steps.at(-1),status=['success','failure'].includes(last?.status)?last.status:result?.runId===run?.runId&&result?.outcome||'unfinished';
// How each step ended: by its own way on, by a way for when it went wrong, or not at all.
for(const [i,step] of steps.entries())if(step.node){const later=steps.slice(i+1).map(row=>row.node);step.ended=later.some(Boolean)?exitOf(definition,step.node,later):status==='success'?'done':status==='failure'?'failed':'open';}
const declined=player.done==='the talk is over'&&player.choices.length>0; // answered “not now”: the person keeps the offer
const taken=player.choices.map(choice=>{const found=Object.entries(definition.nodes).flatMap(([name,row])=>(row.choices??[]).map(option=>({name,row,option}))).filter(({option})=>option.label.replace(/\W+/g,'')===choice.label.replace(/\W+/g,''));
  const step=steps.findLast(row=>row.at<=choice.at+.5&&found.some(one=>one.row.title===row.title)),here=found.filter(({row})=>row.title===step?.title),exact=here.find(({row})=>(row.text??'').slice(0,60)===step.scene.slice(0,60))??here[0]??found[0];return exact?{...choice,node:exact.name,id:exact.option.id,forks:exact.row.choices.length}:choice;});
const whole={job,label:job.label,mission:subject.id,version:definition.version,title:definition.title,player:job.player,name:job.name,seed,
  ship:job.ship??start.ship??loadoutName(shipFor(subject).loadout),rank:shipFor(subject).rank,start,standing,standingAfter:own(seat.truth)?.account?.missionStanding,
  seconds:Math.round(seat.time),wall:Math.round(wall()-began),status:declined&&status==='unfinished'?'declined':status,done:player.done??(stopped?'crashed':'time limit'),stopped,digest:digest(tape),
  past:job.past,idleFrom:player.idleFrom,pauses:player.pauses,hands:hands.rows,watch:watch.data,scenes:scenes.data,mistakes:mistakes.rows,untold:mistakes.untold,vitals:vitals.rows,skill:job.skill,ships:[...ships.values()],said:[...said.values()],sent:[...sent.values()],diedIn,worth:worthOf(definition),
  steps,offer:player.offer,choices:taken,log:player.log,strays:player.strays,deaths:player.deaths??0,fights:player.fights,threatSeconds:Math.round(threat),firstContact:contact,
  quiet,quietLongest:Math.max(0,...quiet.map(row=>row[1])),wards:Object.fromEntries(wards),resultText:player.result?.text??null,result:result?.runId===run?.runId?result:null,radio,nodes:[...visited].filter(Boolean),ending:player.ending??player.aftermath??null,
  lastScreen:[...seat.screen().text].filter(([area])=>!/gameTitle|atlas/.test(area)).map(([area,text])=>area+': '+text.slice(0,240)).slice(0,40),
  errors:[...new Set(seat.errors.map(({error})=>String(error?.stack??error).split('\n').slice(0,2).join(' ')))].slice(0,5),
  battles:[...battles.rows.values()],checks:checks.map(({id,title,chances,findings,numbers})=>({id,title,chances,findings,numbers})),tape};
const output=scene?cutToScene(whole,{...scene,lead}):whole;
const verdict=verdictOf(output);Object.assign(output,{verdict,usable:verdict.usable,why:verdict.why});
recorder?.close(lead+(scene?.end??seat.time)+(scene?.end?TAIL:0),{title:definition.title,...(scene&&{lead})});
if(job.out)writeFileSync(job.out,JSON.stringify(output));
if(job.saveTo){seat.close();writeFileSync(job.saveTo,gzipSync(seat.room.saved()));}
console.log(`${output.mission}${scene?' “'+scene.step+'”':''} ${output.player} ${job.name??''}: ${output.status} (${output.done}) at ${output.seconds} s, ${output.wall} s to run, ${taken.length} answers, ${output.deaths} deaths, ${checks.reduce((n,check)=>n+check.findings.length,0)} findings${stopped?', STOPPED '+stopped:''}`);
process.exit(0);
