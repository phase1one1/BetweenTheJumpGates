// A bounded, continuous flown convoy segment. No repositioning after the initial berth.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {locate,requestJump} from './regional.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {missionNavigationObjective} from './mission-navigation.mjs';
import {findMissionEntities,ESCORT_ARRIVAL_RANGE} from './mission-scenarios.mjs';
import {newRegion,place} from './mission-autoplay-support.mjs';
import {createBot,botAlive} from './combat-bot.mjs';
import {createExperienceTracker} from './mission-experience.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {playFlown} from './mission-combat-flight.mjs';
import {definitions as sweepDefinitions} from './mission-autoplay-support.mjs';

const DT=1/30;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

// Resolve the same objective used by the HUD; never move the pilot to a target system.
function marker(region,pilot,run,definitions){
  const view=missionSystemView(region,pilot,definitions,{run,raw:true}).active;
  const target=view&&missionNavigationObjective(view);
  if(!target)return null;
  const world=region.get(target.systemId);
  const ship=target.entityId&&world?.traffic.find(s=>s.id===target.entityId&&!s.destroyed&&s.hull>0);
  if(ship)return {systemId:target.systemId,x:ship.x,y:ship.y+80,z:ship.z-300};
  const site=target.siteId&&world?.sites.find(s=>s.id===target.siteId);
  if(site)return {systemId:target.systemId,x:site.x,y:site.y,z:site.z};
  return view.position?{systemId:target.systemId,x:view.position[0],y:view.position[1],z:view.position[2]}:null;
}

function flyConvoy(jumps,seed='contracts-test',coop=false){
  const board=generateMissionContracts(seed,2260,0,{flags:{}});
  const def=board.find(d=>d.contract.variant==='convoy'&&d.contract.jumps===jumps);
  assert.ok(def,'generated convoy exists');
  const definitions=[...missionDefinitions,...board],region=newRegion(),home=region.get(def.contact.systemId);
  seedSimRandom(region,17);
  addPilot(home,'ace','Ace');const pilot=home.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.credits=1000;
  if(coop)addPilot(home,'wing','Wing');const wing=coop?home.pilots.get('wing'):null;
  if(wing){wing.legalId='seat:wing';wing.account.credits=1000;}
  advanceMissionSystem(region,0,definitions);
  place(region,pilot,def.contact.systemId,{portId:def.contact.portId});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:def.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=()=>region.missionGraph.runs.at(-1),ward=()=>findMissionEntities(region,run(),'relief')[0];
  if(wing){place(region,wing,def.contact.systemId,{portId:def.contact.portId});assert.ok(missionOrder(region,wing,{action:'helpAndTrack',runId:run().id,runRevision:run().revision},definitions),region.missionGraph.notice);}
  const driver=createFlightDriver(region,definitions,wing?[pilot,wing]:[pilot]);
  const bot=createBot({tracking:false}),wingBot=createBot({tracking:false}),tracker=createExperienceTracker({definitions}),events=[],hops=[];
  const log=(event,t,extra={})=>events.push({event,seconds:+t.toFixed(1),...extra});
  let goal=null,lastNode=null,previousSystem=def.contact.systemId,requestFor=null,neutralFor=null;
  log('berth',0,{system:previousSystem,port:def.contact.portId,route:def.contract.route});
  for(const interact of [true,false])driver.step((wing?[pilot,wing]:[pilot]).map(p=>[p,{interact}]));
  log('undocked',0,{docked:pilot.docked});
  let joined=false,ready=false,committed=false,wardStarted=false,arrivedAt=null,arrivalWard=null;
  const cue=()=>{const active=missionSystemView(region,pilot,definitions,{run:run(),raw:true}).active;return {objectiveType:active?.objectiveType??null,objective:active?.objective??null,navigation:active?missionNavigationObjective(active):null};};
  for(let n=0;n<30*600;n++){
    const t=n*DT,world=locate(region,pilot.id),w=ward(),node=run().node;
    if(node!==lastNode){log('node',t,{node,system:world.systemId});lastNode=node;}
    if(!w||run().stage!=='active'||pilot.hull<=0){log('stopped',t,{node,stage:run().stage,hull:pilot.hull,ward:!!w,message:pilot.jumpMessage??null});break;}
    if(w.missionJoined&&!joined){joined=true;log('joined',t,{gap:Math.round(distance(pilot,w))});}
    if(n%6===0){tracker.sample(region,6*DT);goal=marker(region,pilot,run(),definitions);}
    const hopIndex=def.contract.route.indexOf(world.systemId),next=def.contract.route[hopIndex+1];
    if(next&&w.missionArrived&&!ready){ready=true;log('ward-ready',t,{state:w.missionWardState,gap:Math.round(distance(pilot,w)),oldTrigger:!!(w.missionWardState==='gate'&&distance(pilot,w)<ESCORT_ARRIVAL_RANGE),cue:cue()});}
    // The normal gate action is issued once when the ward is ready; the autopilot owns controls after that.
    if(next&&w.missionArrived&&requestFor!==world.systemId&&!pilot.jump&&!pilot.gateStage&&neutralFor!==world.systemId){
      neutralFor=world.systemId;driver.step((wing?[pilot,wing]:[pilot]).map(p=>[p,{}]));continue;
    }
    if(next&&w.missionArrived&&requestFor!==world.systemId&&!pilot.jump&&!pilot.gateStage){
      requestFor=world.systemId;const actor=wing??pilot;requestJump(locate(region,actor.id),actor.id,{destination:next});
      log('request',t,{actor:actor.id,destination:next,gap:Math.round(distance(actor,w)),message:actor.jumpMessage??null,staging:!!actor.gateStage});
    }
    if(requestFor===world.systemId&&n%600===0)log('staging',t,{message:pilot.jumpMessage??null,staged:pilot.gateStage?.staged??null,gap:Math.round(distance(pilot,w)),position:[pilot.x,pilot.y,pilot.z].map(Math.round),speed:Math.round(pilot.speed)});
    if(next&&(wing??pilot).jump&&!committed){committed=true;log('commit',t,{origin:world.systemId,actor:(wing??pilot).id});}
    if(next&&w.missionGateRun&&!wardStarted){wardStarted=true;log('ward-crossing',t,{gap:Math.round(distance(pilot,w)),actor:w.missionGateRun.pilot});if(wing){driver.step([[pilot,{}]]);requestJump(world,pilot.id,{destination:next});}}// hands off the stick first, or it releases the autopilot
    if(world.systemId!==previousSystem){
      hops.push({from:previousSystem,to:world.systemId,commit:committed,wardStarted});
      log('pilot-arrived',t,{system:world.systemId,wardSystem:run().groups.relief.systemId,cue:cue()});
      previousSystem=world.systemId;ready=false;committed=false;wardStarted=false;arrivedAt=t;
    }
    if(arrivedAt!==null&&run().groups.relief.systemId===world.systemId&&!arrivalWard){arrivalWard={x:w.x,y:w.y,z:w.z};log('ward-arrived',t,{system:world.systemId,wardId:w.id,gap:Math.round(distance(pilot,w)),cue:cue()});}
    if(arrivedAt!==null&&t-arrivedAt>=10&&arrivalWard&&(!wing||locate(region,wing.id).systemId===world.systemId)){const other=wing?missionSystemView(region,wing,definitions,{run:run(),raw:true}).active:null;log('continued',t,{node,wardJoined:!!w.missionJoined,gap:Math.round(distance(pilot,w)),wardMoved:Math.round(distance(w,arrivalWard)),wingSystem:wing&&locate(region,wing.id).systemId,wingNavigation:other&&missionNavigationObjective(other)});break;}
    const hostiles=world.traffic.filter(s=>s.missionHostile&&botAlive(s)&&distance(pilot,s)<2500);
    const cmd=bot.step(pilot,{hostiles,goal:goal?.systemId===world.systemId?goal:null,hold:450,dt:DT});
    const commands=[];if(!pilot.jump&&!pilot.gateStage)commands.push([pilot,cmd]);
    if(wing&&!wing.jump&&!wing.gateStage){const ww=locate(region,wing.id);const wb=wingBot.step(wing,{hostiles:ww.traffic.filter(s=>s.missionHostile&&botAlive(s)&&distance(wing,s)<2500),goal:goal?.systemId===ww.systemId?goal:null,hold:450,dt:DT});commands.push([wing,wb]);}
    driver.step(commands);
  }
  return {def,run:run(),pilot,wing,ward:ward(),events,hops,experience:tracker.report()};
}

test('generated convoy flies continuously from berth',{timeout:240000},async t=>{
  const result=flyConvoy(1);
  console.log('convoy trace '+JSON.stringify({seed:17,boardSeed:'contracts-test',version:result.def.version,mission:result.def.id,loadout:result.pilot.loadoutId,automation:'combat bot, tracking disabled; normal gate request at ward readiness',staged:'contract generated and accepted at origin berth',events:result.events,experience:result.experience}));
  await t.test('flies to gate readiness',()=>{
    assert.equal(result.events.find(e=>e.event==='undocked')?.docked,false,'normal undock');
    assert.ok(result.events.some(e=>e.event==='joined'),'ward joined');
    assert.ok(result.events.some(e=>e.event==='ward-ready'),'ward reached the gate');
    assert.ok(result.events.some(e=>e.event==='request'&&e.staging),'gate request staged');
    // This remains the escort marker, not a ready-to-jump instruction; the missing cue needs a design decision.
    assert.equal(result.events.find(e=>e.event==='ward-ready').cue.navigation?.systemId,result.def.contract.route[0]);
    assert.ok(result.experience.every(r=>r.nodes.every(n=>!n.unmarked&&n.worstStall<=20)),'objectives remain marked and ward does not stall');
  });
  await t.test('commits and continues after crossing',()=>{
    assert.ok(result.hops.some(h=>h.commit&&h.wardStarted),'gate committed and ward began crossing');
    const arrival=result.events.find(e=>e.event==='ward-arrived');
    assert.ok(arrival,'ward observed in destination');
    assert.equal(arrival.cue.navigation?.systemId,result.def.contract.route[1]);
    assert.equal(arrival.cue.navigation?.entityId,arrival.wardId,'destination marker points to the escorted ship');
    assert.ok(result.events.some(e=>e.event==='continued'&&e.wardJoined&&e.wardMoved>10),'both arrived and ward moved on for ten seconds');
  });
});

// The test pilot's own bot once kept turning the ship while the gate autopilot flew it, so it never lined up and every convoy timed out at the gate.
test('the test pilot leaves the helm to the gate autopilot and brings a convoy through',{timeout:240000},()=>{
  const def=generateMissionContracts('contracts-test',2260,0,{flags:{}}).find(d=>d.contract.variant==='convoy'&&d.contract.jumps===1);
  const definitions=[...sweepDefinitions.filter(item=>item.id!==def.id),def];
  const played=playFlown(def,{loadout:'meridian-courier',rank:0,level:0,definitions,pilot:{skill:'average',seed:1},path:{tracker:createExperienceTracker({definitions}),rank:0}});
  assert.ok(played.run().history.some(row=>row.node==='leg0'&&row.completed?.outcome!=='failure')&&played.run().groups.relief.systemId===def.contract.route[1],played.error??'the convoy is through the gate');
});

test('co-op convoy gate flight',{timeout:240000},()=>{
  const result=flyConvoy(1,'contracts-test',true);
  console.log('co-op convoy trace '+JSON.stringify({seed:17,boardSeed:'contracts-test',version:result.def.version,mission:result.def.id,fit:{ace:result.pilot.loadoutId,wing:result.wing.loadoutId},roles:{ace:'accompany ward',wing:'initiate crossing'},staged:'contract accepted at origin berth; no post-start reposition',events:result.events}));
  assert.ok(result.events.some(e=>e.event==='request'&&e.actor==='wing'&&e.staging));
  assert.equal(result.events.find(e=>e.event==='ward-crossing')?.actor,'wing');
  assert.equal(result.hops.length,1);assert.ok(result.hops[0].commit&&result.hops[0].wardStarted);
  const continued=result.events.find(e=>e.event==='continued');
  assert.ok(continued?.wardJoined&&continued.wardMoved>10);
  assert.equal(continued.wingSystem,result.def.contract.route[1]);
  assert.equal(continued.wingNavigation?.entityId,result.ward.id);
  assert.equal(result.events.find(e=>e.event==='ward-arrived')?.cue.navigation?.entityId,result.ward.id);
});
