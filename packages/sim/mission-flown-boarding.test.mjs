// A bounded Ship of Tears segment: stage the history and outbound beacon, then fly from the real berth.
// No positions or health are changed after undocking. Time is simulated for both flight and boarding.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {addPilot} from './flight.mjs';
import {locate,requestJump} from './regional.mjs';
import {advanceMissionSystem,missionOrder,missionSystemView} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {createBot,steerToward} from './combat-bot.mjs';
import {boardingChance,boardingDistance,boardPirate,advanceBoarding,BOARDING_RADIUS,BOARDING_SPEED,BOARDING_CHANNEL_MS,DISABLE_HULL_FRACTION} from './boarding.mjs';
import {rng} from './aim-assist-eval.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';

const DT=1/30, definition=missionDefinitions.find(d=>d.id==='ch3-ship-of-tears');
const flightSeed=7948;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function fly(seed,coop=false){
    const timeline={mission:definition.id,version:definition.version,flightSeed,breachSeed:seed,automation:'combat bot, tracking disabled; guided boarding approach',route:'Cutter Anchorage, Wayfarer → Riftwatch',start:'docked; earlier history staged; no post-start reposition',...(coop&&{roles:{ace:'disable and board',wing:'cover against hired escorts'}})};
  try {
    const region=newRegion(),home=region.get('epsilon');
    seedSimRandom(region,flightSeed);
    addPilot(home,'ace','Ace','aurora-standard');
    const pilot=home.pilots.get('ace'); pilot.legalId='seat:ace'; pilot.account.credits=1000;
    if(coop)addPilot(home,'wing','Wing','aurora-standard');
    const wing=coop?home.pilots.get('wing'):null;
    if(wing){wing.legalId='seat:wing';wing.account.credits=1000;}
    prepare(region,definition,pilot); place(region,pilot,'epsilon',{portId:'station'});
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},missionDefinitions));
    const run=region.missionGraph.runs.at(-1);
    if(wing)assert.ok(missionOrder(region,wing,{action:'helpAndTrack',runId:run.id,runRevision:run.revision},missionDefinitions),region.missionGraph.notice);
    assert.ok(missionOrder(region,pilot,{action:'choose',choiceId:'go',runId:run.id,runRevision:run.revision},missionDefinitions));
    assert.equal(run.node,'intercept');
    place(region,pilot,'wayfarer',{portId:'wayfarer-port'});
    if(wing)place(region,wing,'wayfarer',{portId:'wayfarer-port'});
    const world=()=>locate(region,pilot.id), target=()=>findMissionEntities(region,run,'ledger-nine')[0];
    const escorts=()=>['hired-guns','hired-second'].flatMap(group=>findMissionEntities(region,run,group));
    const bot=createBot({tracking:false}),wingBot=createBot({tracking:false});
    const driver=createFlightDriver(region,missionDefinitions,wing?[pilot,wing]:[pilot],{afterStep:seconds=>advanceBoarding(world(),undefined,seconds*1000)});
    let ticks=0; const clock=()=>driver.seconds;
    timeline.fit=pilot.loadoutId;
    const step=cmd=>{
      const commands=cmd?[[pilot,cmd]]:[];
      if(wing&&locate(region,wing.id).systemId==='riftwatch'){
        const hired=escorts().filter(s=>s&&!s.destroyed&&!s.disabled&&s.hull>0);
        if(hired.length){const c=wingBot.step(wing,{hostiles:hired,dt:DT});if(c.fire)timeline.wingFired=true;commands.push([wing,c]);}
      }
      driver.step(commands); ticks++;
      if(wing){const hired=escorts(),ids=new Set(hired.map(s=>s.id));const hit=(locate(region,wing.id).impacts??[]).find(i=>i.ownerId===wing.id&&ids.has(i.targetId));if(hit&&!timeline.wingHit)timeline.wingHit={seconds:+clock().toFixed(1),target:hit.targetId};const diversion=hired.find(s=>s.aggressor===wing.id||s.npcTarget===wing.id);if(diversion&&!timeline.wingDiverted)timeline.wingDiverted={seconds:+clock().toFixed(1),escort:diversion.id};}
    };
    step({interact:true}); step({interact:false});
    if(wing){driver.step([[wing,{interact:true}]]);driver.step([[wing,{interact:false}]]);}
    assert.equal(pilot.docked,false,'normal undock');
    const marker=missionNavigationObjective(missionSystemView(region,pilot,missionDefinitions,{run,raw:true}).active);
    assert.equal(marker?.systemId,'riftwatch','HUD objective directs to Riftwatch');
    if(wing){requestJump(locate(region,wing.id),wing.id,{destination:marker.systemId});for(let i=0;i<30*10;i++)step();}
    requestJump(world(),pilot.id,{destination:marker.systemId});
    assert.ok(pilot.gateStage,pilot.jumpMessage);
    for(let i=0;i<30*240&&world().systemId!=='riftwatch';i++)step();
    assert.equal(world().systemId,'riftwatch','real gate crossing: '+JSON.stringify({stage:pilot.gateStage,notice:pilot.jumpMessage,position:[pilot.x,pilot.y,pilot.z],speed:pilot.speed})); timeline.arrival=+clock().toFixed(1);
    if(wing){for(let i=0;i<30*120&&locate(region,wing.id).systemId!=='riftwatch';i++)step();assert.equal(locate(region,wing.id).systemId,'riftwatch');}
    for(let i=0;i<30*10&&!target();i++)step();
    assert.ok(target(),'Ledger Nine appears after the wing emerges from the jump');
    const beforeView=missionSystemView(region,pilot,missionDefinitions,{run,raw:true}).active;
    timeline.beforeDisable={objective:beforeView?.objectiveType,next:beforeView?.next,target:missionNavigationObjective(beforeView)?.entityId};
    world().randomPrize=rng(seed);
    let courier=target();
    for(let i=0;i<30*400&&run.node==='intercept'&&!courier?.disabled;i++){
      courier=target(); if(!courier)break;
      const hired=escorts().filter(s=>s&&!s.destroyed&&!s.disabled&&s.hull>0);
      const enemies=wing?[courier].filter(s=>s&&!s.destroyed&&!s.disabled&&s.hull>0):hired.length?hired:[courier].filter(s=>s&&!s.destroyed&&!s.disabled&&s.hull>0);
      if(enemies.some(s=>dist(s,pilot)<2500)&&timeline.contact===undefined)timeline.contact=+clock().toFixed(1);
      const cmd=bot.step(pilot,{hostiles:enemies,dt:DT,soft:s=>s===courier});
      // Wait for the last shot to land before firing another at the prize.
      if(cmd.target===courier.id&&(world().shots??[]).some(shot=>shot.ownerId===pilot.id))cmd.fire=false;
      if(courier.shield<=0&&courier.armor<=0&&courier.hull<=courier.maxHull*DISABLE_HULL_FRACTION&&cmd.target===courier.id)cmd.fire=false;
      step(cmd);
      if(pilot.hull<=0||pilot.trainingRecoverySeconds>0)break;
    }
    courier=target(); timeline.combatEnd=+clock().toFixed(1); timeline.escortsCleared=escorts().every(s=>s.destroyed||s.hull<=0);
    assert.ok(courier?.disabled&&!courier.destroyed,'courier disabled by real combat: '+JSON.stringify(timeline));
    const disabledView=missionSystemView(region,pilot,missionDefinitions,{run,raw:true}).active;
    const boardMarker=missionNavigationObjective(disabledView);
    timeline.afterDisable={objective:disabledView?.objectiveType,next:disabledView?.next,target:boardMarker?.entityId};
    timeline.marker=boardMarker?.entityId??null; timeline.disabledRange=Math.round(boardingDistance(pilot,courier));
    if(wing){const v=missionSystemView(region,wing,missionDefinitions,{run,raw:true}).active;assert.equal(missionNavigationObjective(v)?.entityId,courier.id);assert.ok(timeline.wingFired,'wing fired on hired escorts');}
    assert.equal(boardMarker?.entityId,courier.id,'HUD points at disabled courier');
    for(let i=0;i<30*180;i++){
      const gap=boardingDistance(pilot,courier);
      if(courier.destroyed)break;
      if(gap<=BOARDING_RADIUS*.7&&pilot.speed<=BOARDING_SPEED)break;// well inside: a wreck drifts, and from the edge of the range it drifts out before the team is across
      const aim=steerToward(pilot,courier);
      const closing=gap-60,brake=closing<Math.max(15,pilot.speed*1.5)||aim.angle>1;
      step({turn:aim.turn,look:aim.look,thrust:!brake&&aim.angle<.5?Math.min(.45,Math.max(.1,closing/500)):0,brake,fire:false});
    }
    timeline.approachEnd=+clock().toFixed(1); timeline.gap=+boardingDistance(pilot,courier).toFixed(1); timeline.speed=+pilot.speed.toFixed(1);
    assert.ok(!courier.destroyed&&timeline.gap<=BOARDING_RADIUS&&pilot.speed<=BOARDING_SPEED,'eligible approach: '+JSON.stringify(timeline));
    timeline.chance=boardingChance(courier,pilot); boardPirate(world(),pilot,{action:'plunder',targetId:courier.id},clock()*1000);
    assert.equal(courier.boardingState,'boarding','boarding order: '+JSON.stringify(timeline)); timeline.channelStart=+clock().toFixed(1);
    assert.equal(courier.boardingPilotId,pilot.id);assert.equal(courier.boardingAttempts??0,0);
    const channelStartTicks=ticks;
    for(let i=0;i<150&&courier.boardingState==='boarding';i++)step({brake:true,fire:false});
    timeline.channelEnd=+clock().toFixed(1); timeline.outcome=courier.boardingState;
    if(wing)assert.ok(timeline.wingHit||timeline.wingDiverted,'wing must hit or draw an escort: '+JSON.stringify(timeline));
    assert.equal(courier.boardingAttempts,1,'one completed boarding attempt');
    timeline.pilotHealth={hull:pilot.hull,armor:pilot.armor,shield:pilot.shield};
    assert.ok((ticks-channelStartTicks)*DT*1000>=BOARDING_CHANNEL_MS,'full boarding channel elapsed');
    advanceMissionSystem(region,DT,missionDefinitions);
    const view=missionSystemView(region,pilot,missionDefinitions,{run,raw:true}).active;
    const next=missionNavigationObjective(view);
    if(wing){const other=missionSystemView(region,wing,missionDefinitions,{run,raw:true}).active;assert.equal(other?.objectiveType,view?.objectiveType);timeline.wingFit=wing.loadoutId;}
    if(next)timeline.next={systemId:next.systemId,siteId:next.siteId,step:next.step};
    return {timeline,node:run.node,next,view};
  } finally {
    console.log((coop?'co-op boarding trace ':'boarding timeline ')+JSON.stringify(timeline));
  }
}

test('co-op Ship of Tears boarding flight',{timeout:120000},()=>{
  const result=fly(7,true);
  assert.equal(result.timeline.outcome,'plundered');assert.equal(result.node,'seized');
});

// Seed 1 rolls a failed boarding. Ledger Nine carries `boardingRetry` (storyboard C7, v14): the team is repelled, the courier stays
// disabled and boardable, and the run stays at `intercept` for another attempt (it used to scuttle and go to `wreckHome`).
for(const [seed,outcome,node] of [[7,'plundered','seized'],[1,'repelled','intercept']]){
  test('flown Ship of Tears boarding seed '+seed,{timeout:120000},()=>{
    const result=fly(seed);
    assert.equal(result.timeline.outcome,outcome); assert.equal(result.node,node);
    if(outcome==='repelled'){}
    else if(outcome==='scuttled'){assert.equal(result.next?.systemId,'wayfarer');assert.equal(result.next?.siteId,'wayfarer-port');assert.equal(result.next?.step,'Report the loss');}
    else {assert.equal(result.view?.objectiveType,'choice');assert.equal(result.next,undefined,'onboard choice has no destination until answered');}
  });
}
