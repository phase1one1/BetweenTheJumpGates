// Bounded, data-driven tuning runs against real authored mission definitions.
// Scenario-specific setup and policies live here; the reusable flight driver only sees normal controls.
import assert from 'node:assert/strict';
import {addPilot,interactionPoint,withinSiteRange} from './flight.mjs';
import {locate} from './regional.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {deathReportView} from './damage-log.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {createBot,steerToward,botAlive} from './combat-bot.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {rng} from './aim-assist-eval.mjs';
import {seedSimRandom} from './sim-random.mjs';
let scenarioSeed=null;// set by runEngagementScenario so the world RNG is seeded with the scenario
import {fleetWeapons} from './faction-fleet.mjs';
import {shipBlastProfile} from './ship-blast.mjs';
import {npcLimits} from './npc-performance.mjs';
import {wardGateActivity,wardGateSeconds} from './ward-gate.mjs';

export const ENGAGEMENT_SCENARIOS=Object.freeze({
  'gorash-stationary':{missionId:'ch3-shadow-dancing',branch:'last-light',policy:'stationary',crew:1,fit:'meridian-courier',seed:1103,dt:1/30,checkpoint:'Gorash civilian anchorage berth; earlier story staged'},
  'gorash-follow-no-fire':{missionId:'ch3-shadow-dancing',branch:'last-light',policy:'follow-no-fire',crew:1,fit:'meridian-courier',seed:1103,dt:1/30,checkpoint:'Gorash civilian anchorage berth; earlier story staged'},
  'gorash-solo-intervention':{missionId:'ch3-shadow-dancing',branch:'last-light',policy:'intercept',crew:1,fit:'meridian-courier',seed:1103,dt:1/30,checkpoint:'Gorash civilian anchorage berth; earlier story staged'},
  'gorash-frazi-intervention':{missionId:'ch3-shadow-dancing',branch:'last-light',policy:'intercept',crew:1,fit:'frazi-retrofit',seed:1103,dt:1/30,checkpoint:'Gorash civilian anchorage berth; earlier story staged'},
  'gorash-coop-cover-intercept':{missionId:'ch3-shadow-dancing',branch:'last-light',policy:'cover-intercept',crew:2,fit:'meridian-courier',wingFit:'frazi-retrofit',seed:1103,dt:1/30,checkpoint:'Gorash civilian anchorage berth; earlier story staged'},
  'gorash-coop-break':{missionId:'ch3-shadow-dancing',branch:'last-light',policy:'cover-break',crew:2,fit:'meridian-courier',wingFit:'frazi-retrofit',seed:1103,dt:1/30,checkpoint:'Gorash civilian anchorage berth; earlier story staged'},
  'gorash-sorel-follow-no-fire':{missionId:'ch3-shadow-dancing',branch:'sorel',policy:'follow-no-fire',crew:1,fit:'aurora-standard',seed:1103,dt:1/30,checkpoint:'Gorash anchorage berth; earlier story staged'},
  'gorash-sorel-solo-intervention':{missionId:'ch3-shadow-dancing',branch:'sorel',policy:'intercept',crew:1,fit:'aurora-standard',seed:1103,dt:1/30,checkpoint:'Gorash anchorage berth; earlier story staged'},
  'gorash-sorel-starter-intervention':{missionId:'ch3-shadow-dancing',branch:'sorel',policy:'intercept',crew:1,fit:'meridian-courier',seed:1103,dt:1/30,checkpoint:'Gorash civilian anchorage berth; earlier story staged'},
  'gorash-sorel-coop-cover-intercept':{missionId:'ch3-shadow-dancing',branch:'sorel',policy:'cover-intercept',crew:2,fit:'aurora-standard',wingFit:'frazi-retrofit',seed:1103,dt:1/30,checkpoint:'Gorash anchorage berth; earlier story staged'},
  'chrysalis-direct':{missionId:'ch1-chrysalis',policy:'careless-direct',fit:'meridian-courier',seed:3107,dt:1/30,checkpoint:'Epsilon gate'},
  'chrysalis-wide':{missionId:'ch1-chrysalis',policy:'wide-route',fit:'meridian-courier',seed:3107,dt:1/30,checkpoint:'Epsilon gate'}
});

const DT=1/30,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),health=s=>s.hull+s.armor+s.shield;
const snapshot=definition=>structuredClone(definition);

function applyOverride(definition,override){
  if(!override)return null;
  assert.deepEqual(Object.keys(override).sort(),['path','unit','value'],'override has only path, unit, value');
  assert.equal(override.path,'nodes.home.objective.detectionRadius','only the declared customs scan-radius tuning knob is accepted');
  assert.equal(override.unit,'metres','customs scan radius is measured in metres');
  const objective=definition.nodes?.home?.objective;
  assert.equal(objective?.type,'smuggle');
  const authored=objective.detectionRadius;
  assert.ok(Number.isFinite(override.value)&&override.value>=100&&override.value<=1500,'mission schema range is 100–1500 m');
  objective.detectionRadius=override.value;
  return {path:override.path,unit:override.unit,authored,effective:objective.detectionRadius,scaleFactor:1,source:'cloned definition; no runtime state mutation'};
}

function initMission(definition,{id='lead',fit='meridian-courier',pilotCount=1,home='epsilon',port='station',compact=null}={}){
  const region=newRegion(),world=region.get(home),pilots=[];
  if(scenarioSeed!==null)seedSimRandom(region,scenarioSeed);
  for(let i=0;i<pilotCount;i++){
    addPilot(world,i===0?id:`wing-${i}`,i===0?'Lead':`Wing ${i}`,i===0?fit:'frazi-retrofit');
    const pilot=world.pilots.get(i===0?id:`wing-${i}`);pilot.legalId=`pilot-seat-${i}`;pilot.account.credits=1000;pilots.push(pilot);
  }
  const lead=pilots[0],definitions=missionDefinitions.map(row=>row.id===definition.id?definition:row);
  if(compact)(lead.account.patrons??={}).compact=compact;
  const graph=prepare(region,definition,lead);
  region.missionOnline=new Set(pilots.map(p=>p.legalId));place(region,lead,home,{portId:port});
  assert.ok(missionOrder(region,lead,{action:'accept',missionId:definition.id,offerRevision:graph.worldRevision},definitions),graph.notice);
  const run=graph.runs.at(-1),order=(pilot,fields)=>assert.ok(missionOrder(region,pilot,{runId:run.id,runRevision:run.revision,...fields},definitions),graph.notice);
  for(const pilot of pilots.slice(1)){place(region,pilot,home,{portId:port});order(pilot,{action:'helpAndTrack'});}
  return {region,pilots,lead,run,definitions,order};
}

function pushEvent(report,t,type,details={}){
  if(report.events.length<350)report.events.push({t:+t.toFixed(2),type,...details});
}
function requireOutcome(report,condition,message){
  if(!condition){const error=new Error(message);error.report={...report,lastMilestone:report.events.at(-1)??null};throw error;}
}

function observe(report,ctx,t,seenHails,seenNav){
  for(const pilot of ctx.pilots){
    const world=locate(ctx.region,pilot.id),view=missionSystemView(ctx.region,pilot,ctx.definitions,{run:ctx.run,raw:true}).active;
    if(!view)continue;
    const nav=missionNavigationObjective(view),navKey=JSON.stringify(nav??null),seat=pilot.legalId;
    if(seenNav.get(seat)!==navKey){seenNav.set(seat,navKey);pushEvent(report,t,'navigation-projection',{seat,system:world.systemId,node:ctx.run.node,objective:nav??null,clock:'simulation tick; does not establish browser visibility'});}
    for(const hail of missionHailsFor(ctx.region,pilot)){
      const key=`${seat}:${hail.id}`;
      if(!seenHails.has(key)){seenHails.add(key);pushEvent(report,t,'hail-projection',{seat,id:hail.id,speaker:hail.speaker,system:world.systemId,expiresAtWallClock:hail.expiresAt,clock:'delivery API wall-clock expiry; browser rendering/visibility is unverified'});}
    }
    if(view.detection&&t%2<DT)pushEvent(report,t,'engine-measurement',{seat,node:ctx.run.node,rangeMetres:view.detection.range,distanceMetres:view.detection.distance,progress:view.detection.progress,pursuing:view.detection.pursuing,source:'authoritative mission view instrumentation; not a player cue'});
  }
}

function stagedGorash(definition,config,override){
  const ctx=initMission(definition,{pilotCount:config.crew,fit:config.fit,home:'epsilon',port:'station',compact:'shadow'});
  const choose=choiceId=>ctx.order(ctx.lead,{action:'choose',choiceId});
  advanceMissionSystem(ctx.region,config.dt,ctx.definitions);
  assert.equal(ctx.run.node,'shadowBrief');choose('agree');
  assert.equal(ctx.run.node,'morden');choose('listen');
  advanceMissionSystem(ctx.region,config.dt,ctx.definitions);// the step where the two answers part takes no time
  assert.equal(ctx.run.node,'mordenTake');choose('take');
  assert.equal(ctx.run.node,'sorel');
  for(const pilot of ctx.pilots)place(ctx.region,pilot,'gorash',{portId:'gorash-port'});
  advanceMissionSystem(ctx.region,config.dt,ctx.definitions);
  assert.equal(ctx.run.node,'sorelScene');
  choose('launch');
  assert.equal(ctx.run.node,'choose');
  ctx.order(ctx.lead,{action:'requestDeparture'});
  choose(config.branch==='sorel'?'deliver':'turn');
  assert.equal(ctx.run.node,'screen');
  return ctx;
}

function runGorash(config,override){
  const definition=snapshot(missionDefinitions.find(d=>d.id===config.missionId));
  const tuning=applyOverride(definition,override),ctx=stagedGorash(definition,config,override);
  const driver=createFlightDriver(ctx.region,ctx.definitions,ctx.pilots,{dt:config.dt}),report={scenario:config.name,missionId:definition.id,version:definition.version,seed:config.seed,dt:config.dt,loadout:{lead:ctx.lead.loadoutId,...(ctx.pilots[1]&&{wing:ctx.pilots[1].loadoutId})},policy:config.policy,checkpoint:config.checkpoint,override:tuning,events:[],terminal:null,assertions:[]};
  const seenHails=new Set(),seenNav=new Map(),bots=ctx.pilots.map(()=>createBot({tracking:false}));
  driver.step(ctx.pilots.map(p=>[p,{interact:true}]));driver.step(ctx.pilots.map(p=>[p,{interact:false}]));
  observe(report,ctx,driver.seconds,seenHails,seenNav);
  if(ctx.run.node==='launchConvoy')driver.step([]);
  assert.equal(ctx.run.node,config.branch==='sorel'?'coverSorel':'coverCivilians','undocking must launch the chosen encounter');
  const openingShadow=findMissionEntities(ctx.region,ctx.run,'screen-shadow')[0],openingResolute=findMissionEntities(ctx.region,ctx.run,'evac-screen')[0];
  pushEvent(report,driver.seconds,'prompt',{node:ctx.run.node,shadowPosition:[openingShadow.x,openingShadow.y,openingShadow.z],resolutePosition:[openingResolute.x,openingResolute.y,openingResolute.z],distance:dist(openingShadow,openingResolute),slicerRange:fleetWeapons.shadowSlicer.range,falloffRange:fleetWeapons.shadowSlicer.falloffRange});
  const wardGroup=config.branch==='sorel'?'sorel-courier':'last-light';
  const ferry=findMissionEntities(ctx.region,ctx.run,wardGroup)[0],shadow=findMissionEntities(ctx.region,ctx.run,'screen-shadow')[0],resolute=findMissionEntities(ctx.region,ctx.run,'evac-screen')[0],world=locate(ctx.region,ctx.lead.id),branch=ctx.run.node;
  const safeStandoff=shipBlastProfile(shadow).blastRadius+150;
  const interceptStandoff=safeStandoff;
  const destination=definition.nodes[branch].objective.destination;
  const start=driver.seconds,initialHealth=health(ferry);let lastHealth=initialHealth,firstDamage=null,firstPilotHit=null,firstFire=null;const breaks=new Map();
  let openingRange=false,openingHit=false,soloIntercept=false,soloRejoin=false,wingRejoin=false,gateOpen=false;
  const contribution=new Map(ctx.pilots.map(p=>[p.id,{seat:p.legalId,fireInputs:0,hits:0,firstHit:null}]));
  const seenImpacts=new Set(),alliedHits=new Set(),alliedShots=new Set(),allies=[resolute,...findMissionEntities(ctx.region,ctx.run,'civilian-screen')];
  const interceptors=findMissionEntities(ctx.region,ctx.run,'sorel-interceptors'),interceptorTelemetry=Object.fromEntries(interceptors.map(ship=>[ship.id,{shots:0,targets:{},hits:{},incoming:{},minWardRange:Infinity,initialPosition:[ship.x,ship.y,ship.z],hullId:ship.hullId}]));
  const isFoe=id=>config.branch==='sorel'?Object.hasOwn(interceptorTelemetry,id):id===shadow.id;
  const wardImpacts={},seenShots=new Set();let firstShadowShot=null,acquisition=null,minRange=null,previousRange=null;
  const seatOutcomes=new Map(ctx.pilots.map(p=>[p.id,{seat:p.legalId,disabledAt:null,disabledCause:null,destroyedAt:null,destroyedCause:null}]));
  const full=ship=>({id:ship.id,hull:[ship.hull,ship.maxHull],armor:[ship.armor,ship.maxArmor],shield:[ship.shield,ship.maxShield]});
  pushEvent(report,start,'branch-start',{node:branch,ward:ferry.id,health:initialHealth,destination,ships:[ferry,resolute,...findMissionEntities(ctx.region,ctx.run,'civilian-screen'),...findMissionEntities(ctx.region,ctx.run,'sorel-interceptors')].map(full),speedLimit:npcLimits(ferry).speedLimit,crew:ctx.pilots.length});
  for(let tick=0;tick<30*390&&ctx.run.node===branch;tick++){
    const commands=[];
    const foes=config.branch==='sorel'?interceptors.filter(ship=>botAlive(ship)&&!ship.disabled):botAlive(shadow)&&!shadow.disabled?[shadow]:[];
    for(let i=0;i<ctx.pilots.length;i++){
      const p=ctx.pilots[i],isWing=i===1;
      if(config.policy==='stationary')continue;
      if(config.policy==='cover-break'&&isWing&&seenHails.has(`${p.legalId}:${ctx.run.id}:coverCivilians:event:screen-break`)&&(!breaks.has(p.id)||driver.seconds-breaks.get(p.id).at<6)){
        if(!breaks.has(p.id)){const dx=shadow.x-resolute.x,dz=shadow.z-resolute.z,n=Math.hypot(dx,dz)||1,side=isWing?1:-1,goal={x:p.x-side*dz/n*1800,y:p.y,z:p.z+side*dx/n*1800};breaks.set(p.id,{goal,at:driver.seconds});pushEvent(report,driver.seconds,'pilot-break',{seat:p.legalId,goal,wardHealth:health(ferry)});}
        const aim=steerToward(p,breaks.get(p.id).goal);commands.push([p,{turn:aim.turn,look:aim.look,thrust:aim.angle<.9?1:0,brake:false,fire:false}]);continue;
      }
      if(isWing&&config.policy==='cover-break'&&shadow.aggressor===p.id&&contribution.get(p.id).hits>0)wingRejoin=true;
      const wingAttacks=config.policy==='cover-intercept'||config.policy==='cover-break'&&!wingRejoin;
      if(isWing&&wingAttacks&&foes.length){
        const cmd=bots[i].step(p,{hostiles:foes,dt:config.dt,...(breaks.has(p.id)&&{standoff:interceptStandoff})});
        if(cmd.fire){contribution.get(p.id).fireInputs++;if(!firstFire)firstFire={t:driver.seconds,seat:p.legalId,target:cmd.target};}commands.push([p,cmd]);continue;
      }
      if(config.policy==='intercept'||config.policy==='cover-break'&&!isWing){
        // A lone pilot can draw the contact away from the ward, then rejoin it.
        const threatened=config.branch==='sorel'?foes.some(foe=>dist(p,foe)<=4500):shadow.npcTarget===ferry.id&&dist(p,shadow)<=4500;
        if(!soloIntercept&&ferry.missionJoined&&threatened)soloIntercept=true;
        if(config.policy==='cover-break'&&shadow.aggressor===p.id)soloRejoin=true;
        if(soloIntercept&&!soloRejoin&&foes.length){
          const cmd=bots[i].step(p,{hostiles:foes,dt:config.dt,...(config.branch!=='sorel'&&{standoff:interceptStandoff})});
          if(cmd.fire){contribution.get(p.id).fireInputs++;if(!firstFire)firstFire={t:driver.seconds,seat:p.legalId,target:cmd.target};}commands.push([p,cmd]);continue;
        }
      }
      const aim=steerToward(p,ferry),brake=aim.distance<Math.max(350,p.speed*1.5)||aim.angle>1;
      commands.push([p,{turn:aim.turn,look:aim.look,thrust:!brake&&aim.angle<.9?.7:0,brake,fire:false}]);
    }
    driver.step(commands);observe(report,ctx,driver.seconds,seenHails,seenNav);
    for(const ship of interceptors){const entry=interceptorTelemetry[ship.id];entry.minWardRange=Math.min(entry.minWardRange,dist(ship,ferry));entry.final={position:[ship.x,ship.y,ship.z],target:ship.npcTarget??ship.aggressor??null,status:ship.status,speed:ship.speed,disabled:ship.disabled,destroyed:ship.destroyed};}
    if(ferry.missionGateRun&&wardGateActivity(world)?.phase==='open')gateOpen=true;
    if(config.branch!=='sorel'&&ctx.run.node==='civiliansEscaped'){
      assert.ok(ferry.missionGateDone&&ferry.missionGateRun?.elapsed>=wardGateSeconds,'success follows the full physical gate run');
      assert.ok(gateOpen,'departure produced authoritative open vortex activity');
    }
    if(!openingRange&&dist(shadow,resolute)<=fleetWeapons.shadowSlicer.range){openingRange=true;pushEvent(report,driver.seconds,'resolute-range',{distance:dist(shadow,resolute),shadowPosition:[shadow.x,shadow.y,shadow.z],resolutePosition:[resolute.x,resolute.y,resolute.z]});}
    if(!openingHit&&(world.impacts??[]).some(hit=>hit.ownerId===shadow.id&&hit.targetId===resolute.id&&['shield','armor','hull'].includes(hit.layer))){openingHit=true;pushEvent(report,driver.seconds,'resolute-hit',{distance:dist(shadow,resolute),shadowPosition:[shadow.x,shadow.y,shadow.z]});}
    for(const p of ctx.pilots){
      const state=seatOutcomes.get(p.id);
      const hits=deathReportView(p)?.hits??[],disabled=hits.find(hit=>hit.outcome==='disabled'),destroyed=hits.find(hit=>hit.outcome==='destroyed');
      if(state.disabledAt===null&&(disabled||p.disabled)){
        state.disabledAt=+driver.seconds.toFixed(2);state.disabledCause=disabled??null;
        pushEvent(report,driver.seconds,'pilot-disabled',{seat:p.legalId,cause:state.disabledCause});
      }
      if(state.destroyedAt===null&&(destroyed||p.hull<=0)){state.destroyedAt=+driver.seconds.toFixed(2);state.destroyedCause=destroyed??null;pushEvent(report,driver.seconds,'pilot-destroyed',{seat:p.legalId,cause:state.destroyedCause});}
    }
    const range=dist(shadow,ferry),closing=previousRange===null?null:(previousRange-range)/config.dt;previousRange=range;
    if(shadow.npcTarget===ferry.id&&!acquisition){acquisition={t:+driver.seconds.toFixed(2),range,speed:shadow.speed,closing};pushEvent(report,driver.seconds,'shadow-acquired-ward',acquisition);}
    if(acquisition&&(!minRange||range<minRange.range))minRange={t:+driver.seconds.toFixed(2),range,speed:shadow.speed,closing};
    for(const shot of world.shots??[]){if(allies.some(ship=>ship.id===shot.ownerId))alliedShots.add(shot.ownerId);if(!seenShots.has(shot.id)){seenShots.add(shot.id);const entry=interceptorTelemetry[shot.ownerId];if(entry){const ship=interceptors.find(s=>s.id===shot.ownerId),target=ship.npcTarget??ship.aggressor??'none';entry.shots++;entry.targets[target]=(entry.targets[target]??0)+1;}if(acquisition&&shot.ownerId===shadow.id&&!firstShadowShot){firstShadowShot={t:+driver.seconds.toFixed(2),range,weaponId:shot.weaponId,target:shadow.npcTarget};pushEvent(report,driver.seconds,'shadow-first-shot-after-acquisition',firstShadowShot);}}}
    for(const hit of world.impacts??[]){if(seenImpacts.has(hit.id))continue;seenImpacts.add(hit.id);const entry=interceptorTelemetry[hit.ownerId],victim=interceptorTelemetry[hit.targetId];if(entry&&['shield','armor','hull'].includes(hit.layer))entry.hits[hit.targetId]=(entry.hits[hit.targetId]??0)+1;if(victim&&['shield','armor','hull'].includes(hit.layer))victim.incoming[hit.ownerId]=(victim.incoming[hit.ownerId]??0)+1;if(hit.targetId===ferry.id&&['shield','armor','hull'].includes(hit.layer)){const key=hit.ownerId===shadow.id?'battlecrab':hit.ownerId??'unknown';wardImpacts[key]??={count:0,first:+driver.seconds.toFixed(2)};wardImpacts[key].count++;}if(isFoe(hit.targetId)&&allies.some(ship=>ship.id===hit.ownerId))alliedHits.add(hit.ownerId);const c=contribution.get(hit.ownerId);if(c&&isFoe(hit.targetId)&&['shield','armor','hull'].includes(hit.layer)){c.hits++;if(!c.firstHit)c.firstHit=driver.seconds;}}
    const current=health(ferry);
    if(current<lastHealth){if(!firstDamage)firstDamage={t:driver.seconds,from:'mission impact owner resolved below',healthBefore:lastHealth,healthAfter:current};pushEvent(report,driver.seconds,'ward-damage',{ward:ferry.id,healthBefore:lastHealth,healthAfter:current});lastHealth=current;}
    const impact=world.impacts?.find(hit=>hit.targetId===ctx.lead.id||ctx.pilots.some(p=>hit.targetId===p.id));
    if(impact&&!firstPilotHit)firstPilotHit={t:driver.seconds,target:impact.targetId,source:impact.ownerId,resoluteTarget:resolute.npcTarget??null};
    const shadowHit=(world.impacts??[]).find(hit=>hit.targetId===ferry.id&&isFoe(hit.ownerId)&&['shield','armor','hull'].includes(hit.layer));
    if(shadowHit&&!report.firstWardImpact){const owner=config.branch==='sorel'?interceptors.find(ship=>ship.id===shadowHit.ownerId):shadow,source=owner.name;report.firstWardImpact={t:driver.seconds,source:owner.id,sourceName:source,target:ferry.id};pushEvent(report,driver.seconds,'first-damaging-hit',{target:ferry.id,source:owner.id,sourceName:source});}
    const joined=!!ferry.missionJoined;
    if(joined&&!report.convoyJoin){report.convoyJoin={t:driver.seconds,ward:ferry.id};pushEvent(report,driver.seconds,'convoy-joined',{ward:ferry.id});}
    if(ferry.missionArrived&&!report.convoyArrive){report.convoyArrive={t:driver.seconds,ward:ferry.id};pushEvent(report,driver.seconds,'convoy-arrived',{ward:ferry.id});}
    if(ferry.missionGateRun&&!report.gateEntry){report.gateEntry={t:driver.seconds,position:[ferry.x,ferry.y,ferry.z]};pushEvent(report,driver.seconds,'gate-entry',report.gateEntry);}
    if(tick%150===0)pushEvent(report,driver.seconds,'combat-sample',{wardHealth:health(ferry),wardPosition:[ferry.x,ferry.y,ferry.z],wardSpeed:ferry.speed,gateRun:!!ferry.missionGateRun,shadowPosition:[shadow.x,shadow.y,shadow.z],shadowRange:range,shadowSpeed:shadow.speed,shadowClosing:closing,shadowTarget:shadow.npcTarget,shadowDelay:shadow.responseDelay,shadowHoldFire:shadow.missionHoldFire,shadowAge:shadow.missionAge,screen:findMissionEntities(ctx.region,ctx.run,'civilian-screen').map(ship=>({target:ship.npcTarget,health:health(ship)})),pilotHealth:ctx.pilots.map(p=>({seat:p.legalId,hull:p.hull,armor:p.armor,shield:p.shield})),shadowAlive:botAlive(shadow),node:ctx.run.node});
  }
  const outcome=['civiliansEscaped','sorelEscaped'].includes(ctx.run.node)?'escaped':ctx.run.node==='recoverSorelCase'?'disabled':['civiliansLost','sorelLost'].includes(ctx.run.node)?'lost':ctx.run.node==='failure'?'failed':'timeout-or-stall';
  if(config.branch!=='sorel'&&outcome==='escaped'){
    driver.step([]);
    assert.ok(!world.traffic.some(ship=>ship.id===ferry.id),'departed ferry is retired from the source system');
    report.gateDeparture={open:gateOpen,retired:true};
  }
  const terminalCause=outcome==='lost'&&ferry.destroyed?'ward destroyed':(outcome==='lost'||outcome==='disabled')&&ferry.disabled?'ward disabled under combat damage':outcome==='lost'&&health(ferry)>0&&driver.seconds-start>=360-config.dt?'authored escort timeout; ward survived':outcome==='escaped'?'ward arrived at authored destination':'no terminal reason observed';
  report.terminal={node:ctx.run.node,outcome,elapsed:+(driver.seconds-start).toFixed(2),nodeElapsed:ctx.run.elapsed,wardHealth:health(ferry),wardDisabled:!!ferry.disabled,wardDestroyed:!!ferry.destroyed,wardDamage:initialHealth-health(ferry),pilotHealth:ctx.pilots.map(p=>({seat:p.legalId,hull:p.hull,armor:p.armor,shield:p.shield,dead:p.hull<=0})),shadow:{alive:botAlive(shadow),health:health(shadow)},cause:terminalCause,contribution:[...contribution.values()]};
  report.terminal.firstPilotHit=firstPilotHit;report.firstDamagingHit=report.firstWardImpact??firstDamage;report.firstFiringInput=firstFire;
  report.terminal.alliedShots=[...alliedShots];report.terminal.alliedHits=[...alliedHits];
  report.terminal.interceptorTelemetry=interceptorTelemetry;
  // The ship the wing did not cover: the story flag the escort node set if it was destroyed meanwhile.
  report.terminal.uncoveredLost=!!ctx.region.missionGraph.flags[config.branch==='sorel'?'ch3.lastLightLost':'ch3.blackGlassLost'];
  report.terminal.seatOutcomes=[...seatOutcomes.values()];
  report.engagement={acquisition,minRange,firstShadowShot,wardImpacts,wardAtTerminal:{position:[ferry.x,ferry.y,ferry.z],distanceToDestination:Math.hypot(ferry.x-destination[0],ferry.y-destination[1],ferry.z-destination[2])},damageAttribution:'impact counts by owner; aggregate health loss cannot be apportioned reliably from visual impact events'};
  if(config.branch!=='sorel'&&config.policy==='follow-no-fire'){
    requireOutcome(report,!!report.convoyJoin,'follow-no-fire must join the convoy');
    requireOutcome(report,!!report.firstWardImpact,'follow-no-fire must cause real damage before outcome; timeout/never-joined is not accepted');
    requireOutcome(report,initialHealth-health(ferry)>=initialHealth*.65,'following without firing must leave the ferry seriously damaged');
  }
  if(config.policy==='stationary')requireOutcome(report,outcome==='escaped'||outcome==='lost','stationary control must reach a real terminal outcome');
  if(config.branch!=='sorel'&&config.policy==='intercept')requireOutcome(report,outcome==='escaped','solo intervention should save the ferry');
  if(config.branch!=='sorel'&&config.policy==='cover-intercept')requireOutcome(report,outcome==='escaped','co-op cover+intercept should save the ferry');
  if(config.branch!=='sorel'&&(config.policy==='intercept'||config.policy==='cover-intercept'))requireOutcome(report,!!firstFire,'intercept role must emit real fire input');
  if(config.branch!=='sorel'&&config.policy==='cover-intercept')requireOutcome(report,contribution.get(ctx.pilots[1].id).hits>0,'wing must score an actual hit, not only fire input');
  if(config.policy==='cover-break'){
    requireOutcome(report,outcome==='escaped'&&report.convoyJoin,'ferry must join and escape');
    requireOutcome(report,contribution.get(ctx.pilots[1].id).hits>0,'wing must hit the contact after breaking');
    requireOutcome(report,[...seatOutcomes.values()].every(seat=>seat.disabledAt===null&&seat.destroyedAt===null),'both seats must survive');
  }
  report.assertions=['terminal cause is authored escort outcome','pilot input uses public fixed-step controls','no in-segment position/health edits'];
  return report;
}

function runChrysalis(config,override){
  const definition=snapshot(missionDefinitions.find(d=>d.id===config.missionId));
  const tuning=applyOverride(definition,override),ctx=initMission(definition,{id:'lead',fit:config.fit,port:'station'});
  // Reproduce the staged story choices without teleporting during the measured segment.
  const choose=choiceId=>ctx.order(ctx.lead,{action:'choose',choiceId});
  assert.equal(ctx.run.node,'opening');advanceMissionSystem(ctx.region,config.dt,ctx.definitions);assert.equal(ctx.run.node,'jammed');choose('go');
  place(ctx.region,ctx.lead,'wayfarer',{portId:'wayfarer-port'});advanceMissionSystem(ctx.region,config.dt,ctx.definitions);assert.equal(ctx.run.node,'rusk');choose('hide');assert.equal(ctx.run.node,'io');// hidden, so customs scans the approach
  // The hour at Io is staged: past the crates, the loss and the unmarked ship.
  place(ctx.region,ctx.lead,'sol',{position:definition.nodes.io.objective.position});
  for(let i=0;i<30*200&&ctx.run.node!=='clear';i++)advanceMissionSystem(ctx.region,config.dt,ctx.definitions);
  for(const ship of findMissionEntities(ctx.region,ctx.run,'io-cleaners'))ship.disabled=true;
  advanceMissionSystem(ctx.region,config.dt,ctx.definitions);
  const gate=ctx.region.get('epsilon').gate;place(ctx.region,ctx.lead,'epsilon',{position:[gate.x,gate.y,gate.z-60]});
  const pilot=ctx.lead,world=locate(ctx.region,pilot.id),driver=createFlightDriver(ctx.region,ctx.definitions,[pilot],{dt:config.dt});
  const report={scenario:config.name,missionId:definition.id,version:definition.version,seed:config.seed,dt:config.dt,loadout:{lead:pilot.loadoutId},policy:config.policy,checkpoint:config.checkpoint,override:tuning,events:[],terminal:null,assertions:[]};
  const station=world.sites.find(s=>s.id==='station'),berth=interactionPoint(station),cutter=()=>findMissionEntities(ctx.region,ctx.run,'customs-cutter')[0],seenHails=new Set(),seenNav=new Map();
  const detour={x:2000,y:80,z:-1800};
  pushEvent(report,0,'checkpoint',{position:[pilot.x,pilot.y,pilot.z],station:[station.x,station.y,station.z],staging:'record acquired and return route staged; pilot starts at the Epsilon gate checkpoint'});
  assert.equal(ctx.run.node,'home','the pilot is on the way home from Io');
  const start=driver.seconds,scanner=cutter();
  pushEvent(report,start,'measurement-start',{position:[pilot.x,pilot.y,pilot.z],speed:pilot.speed,scanner:[scanner.x,scanner.y,scanner.z],checkpoint:'the pilot comes home through the Epsilon gate; the customs cutter is on the approach'});
  let lastNode=ctx.run.node,lastDetection=null,dock=false,scanComplete=false,firstScan=null,warningSeen=false,detoured=false;
  const maxTicks=30*180;
  for(let tick=0;tick<maxTicks&&ctx.run.stage==='active';tick++){
    const view=missionSystemView(ctx.region,pilot,ctx.definitions,{run:ctx.run,raw:true}).active,scan=view?.detection;
    if(scan){const sig=`${scan.distance}:${scan.range}:${scan.progress}:${scan.inside}`;if(sig!==lastDetection){lastDetection=sig;if(scan.inside||scan.progress>0)pushEvent(report,driver.seconds,'engine-measurement',{distanceMetres:scan.distance,rangeMetres:scan.range,progress:scan.progress,inside:scan.inside,pursuing:scan.pursuing,source:'authoritative mission view instrumentation, not a player cue'});}}
    const inRange=withinSiteRange(pilot,station);
    let command;
    if(config.policy==='wide-route'){
      if(!detoured&&pilot.z<detour.z+900)detoured=true;
      const goal=detoured?berth:detour,aim=steerToward(pilot,goal);
      command={turn:aim.turn,look:aim.look,thrust:inRange?0:1,brake:inRange,fire:false};
      if(inRange&&pilot.speed<35)command.interact=true;
    }else{
      // Deliberately ignore the station marker and close on the inspection cutter, holding near it long enough to be scanned.
      const aim=steerToward(pilot,scanner),close=aim.distance<Math.max(300,pilot.speed*1.5);
      command={turn:aim.turn,look:aim.look,thrust:close?0:.45,brake:close,fire:false};
      if(inRange&&pilot.speed<35)command.interact=true;
    }
    driver.step([[pilot,command]]);observe(report,ctx,driver.seconds,seenHails,seenNav);
    for(const hail of missionHailsFor(ctx.region,pilot))if(hail.id.includes(':customs-order')||hail.id.includes(':closing'))warningSeen=true;
    const held=pilot.account.missionCargo;
    if(held?.detected&&!scanComplete){scanComplete=true;firstScan=driver.seconds;pushEvent(report,driver.seconds,'scan-completed',{cause:held.detectionNote??'cargo marked detected'});}
    if(pilot.docked){dock=true;pushEvent(report,driver.seconds,'docked',{portId:pilot.portId});}
    if(ctx.run.node!==lastNode){lastNode=ctx.run.node;pushEvent(report,driver.seconds,'node-transition',{node:lastNode});}
    if(dock||scanComplete||ctx.run.stage!=='active')break;
  }
  const detection=missionSystemView(ctx.region,pilot,ctx.definitions,{run:ctx.run,raw:true}).active?.detection;
  const outcome=scanComplete?'scanned':dock?'docked':ctx.run.node==='seized'?'failed':'timeout-or-stall';
  report.terminal={node:ctx.run.node,outcome,elapsed:+(driver.seconds-start).toFixed(2),cause:scanComplete?'completed customs scan seized record':dock?'landed at authored destination berth':ctx.run.node==='seized'?(deathReportView(pilot)?.entries?.[0]?.attacker??'pilot disabled/destroyed; mission closed without a completed scan'):'no scan or docking terminal observed',scanComplete,docked:dock,portId:pilot.portId,pilotHull:pilot.hull,deathReport:deathReportView(pilot),warningProjected:warningSeen,wideRouteDetoured:detoured,finalDetection:detection,scanSeconds:scanComplete?+(firstScan-start).toFixed(2):null};
  report.assertions=['checkpoint is the arrival at the Epsilon gate; preceding travel is staged','direct case must end in completed scan; wide route must dock with record'];
  if(config.policy==='careless-direct')requireOutcome(report,outcome==='scanned'&&scanComplete,'careless direct approach must observe scan completion, not timeout or landing failure');
  if(config.policy==='wide-route'){requireOutcome(report,outcome==='docked'&&pilot.portId==='station','wide route must actually dock');requireOutcome(report,warningSeen,'wide route must project the customs warning hail');}
  return report;
}

export function runEngagementScenario(name,{override=null}={}){
  const scenario=ENGAGEMENT_SCENARIOS[name];assert.ok(scenario,`Unknown engagement scenario: ${name}`);
  const config={...scenario,name},oldRandom=Math.random;Math.random=rng(config.seed);scenarioSeed=config.seed;
  try{
    if(name.startsWith('gorash-'))return runGorash(config,override);
    return runChrysalis(config,override);
  }finally{Math.random=oldRandom;scenarioSeed=null;}
}
