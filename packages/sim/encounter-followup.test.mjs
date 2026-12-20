import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,tick} from './flight.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {ensureStandingPatrols} from './fleet-ops.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {launchFrontierEncounter,releaseFrontierEncounter,advanceFrontierEncounters} from './frontier-encounters.mjs';
import {distressHail,distressHit,stepDistress} from './distress-rescue.mjs';
import {recordEncounterLoss,settleFleetEncounter} from './encounter-outcomes.mjs';
import {missionHailsFor} from './mission-hails.mjs';
import {patrolOrder} from './patrol-response.mjs';
import {landingNews} from './landing-news.mjs';
import {localPriceMultiplier} from './local-effects.mjs';
import {seasonIncidents} from './encounter-seasons.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {TICK_HZ} from './tick-rate.mjs';

const step=world=>tick(world,1/TICK_HZ);
const subject=id=>seasonIncidents.find(theme=>theme.id===id);
function setup(systemId='sol',year=2258){
  const region=createRegion(),world=region.get(systemId);
  initializeMissionSystem(region,[]);
  region.clock=()=>10000;
  seedSimRandom(region,44);
  stampWorldWar(world,year,{},false);
  ensureStandingPatrols(world);
  addPilot(world,'p','Kestrel');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:9000,y:5000,z:12000,docked:false,yaw:0,legalId:'seat'});
  const guards=world.fleetWaves.filter(wave=>wave.standing&&!wave.retired).flatMap(wave=>wave.members);
  function placePatrol(){
    guards.forEach((craft,i)=>Object.assign(craft,{x:pilot.x+(i+1)*100,y:pilot.y,z:pilot.z-1100,returningToRoute:true,yaw:0}));
  }
  placePatrol();
  return {region,world,pilot,guards,placePatrol};
}
const hail=(world,pilot,event,action)=>distressHail(world,pilot,{kind:'traffic',id:event.freighterId,eventId:event.id,action});
const ships=(world,event)=>world.raiders.filter(ship=>event.attackerIds.includes(ship.id));
function rescue(world,pilots,theme){
  const event=launchFrontierEncounter(world,pilots[0],'distress',undefined,false,theme);
  assert.ok(event);
  const raiders=ships(world,event);
  if(event.mode==='recovery'){
    const ship=world.raiders.find(s=>s.id===event.freighterId);
    Object.assign(pilots[0],{x:ship.x-180,y:ship.y,z:ship.z});
    hail(world,pilots[0],event,'rescue-accept');
  }else for(const pilot of pilots)distressHit(world,pilot,raiders[0]);
  for(const raider of raiders)raider.destroyed=true;
  if(event.mode==='breakout'){
    for(let i=0;i<1200&&!event.extracted;i++)advanceFrontierEncounters(world,.1,()=>false);
    assert.ok(event.extracted);
  }
  stepDistress(world,event,1);
  assert.equal(event.rescue.stage,'safe');
  return event;
}

const travelRun=(pilot,systemId)=>({id:'travel-run',stage:'active',members:[{id:pilot.legalId}],node:'flight',
  definitionSnapshot:{nodes:{flight:{objective:{type:'travel',systemId}}}}});

test('a rescued named captain returns the favour once with one real patrol ship even with a remote objective',()=>{
  const {region,world,pilot,guards,placePatrol}=setup();
  region.missionGraph.runs.push(travelRun(pilot,'epsilon'));
  const event=rescue(world,[pilot]);
  hail(world,pilot,event,'rescue-claim');
  const remembered=pilot.account.encounterHistory[0];
  assert.ok(remembered.followup.name.includes(event.rescue.shipName));
  releaseFrontierEncounter(world);
  const balance=pilot.account.credits,standing={...pilot.account.missionStanding};
  launchRaider(world,pilot);
  const foe=world.raiders.at(-1),initial=foe.shield;
  step(world);
  const defenders=guards.filter(ship=>patrolOrder(world,ship)?.foe===foe);
  assert.equal(defenders.length,1);
  const [message]=missionHailsFor(region,pilot);
  assert.equal(message.speaker,remembered.followup.name);
  assert.match(message.text,/breaking off patrol/);
  for(let i=0;i<10*TICK_HZ&&foe.shield===initial;i++)step(world);
  assert.ok(foe.shield<initial,'patrol scores a real hit');
  assert.equal(pilot.account.encounterHistory[0].followup.usedOn,foe.id);
  assert.deepEqual(missionHailsFor(region,pilot),[message]);
  assert.equal(pilot.account.credits,balance);
  assert.deepEqual(pilot.account.missionStanding,standing);

  foe.destroyed=true;
  step(world);
  assert.ok(guards.every(ship=>!patrolOrder(world,ship)));
  world.tick+=100*TICK_HZ;
  region.clock=()=>120000;
  placePatrol();
  launchRaider(world,pilot);
  step(world);
  assert.ok(guards.every(ship=>!patrolOrder(world,ship)));
  assert.deepEqual(missionHailsFor(region,pilot),[]);
});

test('earlier aid never spends a favour during replay, a local mission, a staged attack or a local conflict',()=>{
  for(const blocker of ['replay','mission','provoked','heat','different system','old receipt']){
    const {region,world,pilot,guards}=setup();
    const event=rescue(world,[pilot]);
    hail(world,pilot,event,'rescue-claim');
    releaseFrontierEncounter(world);
    const [receipt]=pilot.account.encounterHistory;
    launchRaider(world,pilot);
    if(blocker==='replay')region.trainingReplay=true;
    if(blocker==='mission')region.missionGraph.runs.push(travelRun(pilot,world.systemId));
    if(blocker==='provoked')world.raiders.at(-1).provokedBy=pilot.id;
    if(blocker==='heat')pilot.account.localHeat={[world.systemId]:2};
    if(blocker==='different system')receipt.systemId='proxima';
    if(blocker==='old receipt')delete receipt.followup;
    step(world);
    assert.ok(guards.every(ship=>!patrolOrder(world,ship)),blocker);
    assert.equal(pilot.encounterHail,undefined,blocker);
    assert.equal(pilot.account.encounterHistory[0].followup?.usedOn,undefined,blocker);
  }
});

test('cover expires in an ongoing fight and a second contact cannot answer the same attack',()=>{
  const {region,world,pilot,guards,placePatrol}=setup();
  for(let i=0;i<2;i++){
    const event=rescue(world,[pilot]);
    hail(world,pilot,event,'rescue-claim');
    releaseFrontierEncounter(world);
  }
  launchRaider(world,pilot);
  const foe=world.raiders.at(-1);
  step(world);
  assert.ok(guards.some(ship=>patrolOrder(world,ship)?.foe===foe));
  world.tick+=45*TICK_HZ;
  region.clock=()=>55000;
  step(world);
  assert.ok(guards.every(ship=>!patrolOrder(world,ship)));

  world.tick+=100*TICK_HZ;
  placePatrol();
  step(world);
  assert.equal(foe.aggressor,pilot.id);
  assert.ok(guards.every(ship=>!patrolOrder(world,ship)));
  assert.equal(pilot.account.encounterHistory.filter(row=>row.followup.usedOn===foe.id).length,1);
  assert.deepEqual(missionHailsFor(region,pilot),[]);
});

test('a confidential rescue leaves a specific private memory and an anonymous public story',()=>{
  const {region,world,pilot,placePatrol}=setup('sol',2260);
  const event=rescue(world,[pilot],subject('nightwatch-witness'));
  hail(world,pilot,event,'rescue-faction');
  const receipt=pilot.account.encounterHistory[0];
  assert.equal(receipt.followup.theme,'nightwatch-witness');
  const bulletin=landingNews(region,world,{routes:[]}).find(row=>row.source==='Regional dispatch');
  assert.match(bulletin.body,/drive|power/);
  assert.doesNotMatch(JSON.stringify(bulletin),/Kestrel|Nightwatch|witness|inspection/i);
  assert.ok(!bulletin.body.includes(event.rescue.shipName));
  releaseFrontierEncounter(world);placePatrol();
  launchRaider(world,pilot);step(world);
  assert.match(pilot.encounterHail.text,/inspection.*breaking off patrol/);
  assert.equal(pilot.encounterHail.speaker,receipt.followup.name);
});

test('credited fleets honour prior aid where their own patrols serve',()=>{
  for(const [year,reinforces] of [[2259,true],[2260,false]]){
    const {region,world,pilot,guards}=setup('narn',year);
    settleFleetEncounter(world,{id:'border-3',credits:[{pilotKey:pilot.legalId,beneficiary:'narn',rival:'centauri'}]});
    assert.match(pilot.encounterHail.text,/Kestrel.*Centauri.*Narn/);
    assert.equal(pilot.account.encounterHistory[0].followup.enemy,'centauri');
    assert.match(pilot.account.lawNotice,/Narn \+2.*Centauri -1/);
    region.clock=()=>45000;
    launchRaider(world,pilot);
    const foe=world.raiders.at(-1);
    step(world);
    const defenders=guards.filter(ship=>patrolOrder(world,ship)?.foe===foe);
    assert.equal(defenders.length,reinforces?1:0);
    assert.equal(missionHailsFor(region,pilot).length,reinforces?1:0);
    if(reinforces)assert.match(pilot.encounterHail.speaker,/Narn.*fleet command/);
  }
});

test('local referral and a wingmate claim preserve relief for an earlier commodity',()=>{
  const {region,world,pilot}=setup('narn',2259);
  const graph=region.missionGraph,price=commodity=>localPriceMultiplier(graph,'narn',commodity);
  addPilot(world,'wing','Wingmate');
  const wing=world.pilots.get('wing');
  Object.assign(wing,{x:pilot.x+100,y:pilot.y,z:pilot.z,docked:false});
  const clinic=rescue(world,[pilot,wing],subject('border-medical'));
  assert.equal(price('medical-supplies'),1);
  hail(world,wing,clinic,'rescue-faction');
  hail(world,pilot,clinic,'rescue-claim');
  assert.ok(price('medical-supplies')<1);
  assert.equal(world.security,0);
  assert.equal(graph.localEffects.filter(row=>row.incident?.id===clinic.id).length,1);
  releaseFrontierEncounter(world);

  stampWorldWar(world,2261,{'canon.narnFreed':true},false);
  const rebuilding=rescue(world,[pilot],subject('liberation-repairs'));
  hail(world,pilot,rebuilding,'rescue-faction');
  assert.ok(price('machine-spares')<1);
  assert.ok(price('medical-supplies')<1);
  assert.ok(landingNews(region,world,{routes:[]}).some(row=>row.body.includes('released spare parts')));
});

test('only an accepted, unspoiled loss changes the real local market',()=>{
  for(const [scenario,shortage] of [['accepted',true],['ignored',false],['attacked',false],['expired',false]]){
    const {region,world,pilot}=setup('narn',2259);
    const event=launchFrontierEncounter(world,pilot,'distress',undefined,false,subject('border-medical'));
    if(scenario!=='ignored')hail(world,pilot,event,'rescue-accept');
    const freighter=world.raiders.find(ship=>ship.id===event.freighterId);
    if(scenario==='attacked')distressHit(world,pilot,freighter);
    if(scenario==='expired')stepDistress(world,event,240);
    else{freighter.destroyed=true;stepDistress(world,event,1);}
    recordEncounterLoss(world,event);
    recordEncounterLoss(world,event);
    assert.equal(localPriceMultiplier(region.missionGraph,'narn','medical-supplies')>1,shortage,scenario);
    const effects=region.missionGraph.localEffects??[];
    assert.equal(effects.filter(row=>row.incident?.id===event.id).length,shortage?1:0,scenario);
    assert.equal(pilot.account.encounterHistory,undefined);
  }
});
