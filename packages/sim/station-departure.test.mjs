import assert from 'node:assert/strict';
import test from 'node:test';
import {distressView} from './distress-rescue.mjs';
import {pendingAuthoredFleetEncounter} from './encounter-locations.mjs';
import {eligibleSeasonIncidents} from './encounter-seasons.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {npcShipCount,shipBudgetFor} from './faction-fleet.mjs';
import {addPilot,createWorld,interactionPoint,setInput,tick} from './flight.mjs';
import {callGapSeconds} from './call-variety.mjs';
import {advanceFrontierEncounters,frontierContactView,releaseFrontierEncounter} from './frontier-encounters.mjs';
import {addLocalMissionTraffic} from './fixtures/local-mission-traffic.mjs';

function berth(systemId='zagros',id='pilot',world=createWorld(systemId)){
  const port=world.sites.find(site=>site.kind==='port'&&!site.surface);
  stampWorldWar(world,2261,{'canon.ancientsDeparted':true,'canon.earthLiberated':true},false);
  addPilot(world,id,id);
  const pilot=world.pilots.get(id),at=interactionPoint(port);
  // A loaded v7 berth has no record of the new launch opportunity.
  Object.assign(pilot,{x:at.x,y:at.y,z:at.z,docked:true,portId:port.id});
  return {world,pilot,port};
}

function interact({world,pilot}){
  assert.ok(setInput(world,pilot.id,{seq:pilot.seq+1}));
  assert.ok(setInput(world,pilot.id,{seq:pilot.seq+1,interact:true}));
  tick(world,1/30);
}

function clearApproach({pilot,port},side=1){
  Object.assign(pilot,{x:port.x+side*(port.radius+760),y:port.y,z:port.z,yaw:side*Math.PI/2});
}

const advance=(world,roll)=>advanceFrontierEncounters(world,1/30,()=>{},roll);

test('an actual station launch offers a fresh wing-visible recovery across the approach, even on cooldown',()=>{
  const run=berth(),{world,pilot,port}=run;
  world.frontierClock=-59;
  interact(run);
  assert.equal(pilot.docked,false);
  assert.ok(Math.hypot(pilot.x-port.x,pilot.y-port.y,pilot.z-port.z)<port.radius+650);
  advance(world,()=>assert.fail('the pilot is still within the protected approach'));

  clearApproach(run,-1);
  addPilot(world,'wing','Wing');
  const wing=world.pilots.get('wing');
  Object.assign(wing,{x:pilot.x,y:pilot.y+80,z:pilot.z});
  advance(world,()=>.05);
  const event=world.frontierEncounter;
  assert.equal(event?.theme?.kind,'passenger');
  assert.equal(event.mode,'recovery');
  assert.deepEqual(event.attackerIds,[]);
  assert.equal(distressView(world,pilot)?.id,event.id);
  assert.equal(distressView(world,wing)?.id,event.id);
  assert.ok(world.frontierClock<-58,'the departure leaves the shared cooldown clock alone');
  let later=0;
  world.clock=()=>Date.now()+later;

  releaseFrontierEncounter(world);
  for(let i=0;i<5;i++)advance(world,()=>assert.fail('remaining in flight cannot reroll'));
  const at=interactionPoint(port);
  Object.assign(pilot,{x:at.x,y:at.y,z:at.z});
  interact(run);
  assert.equal(pilot.docked,true);
  interact(run);
  assert.equal(pilot.docked,false);
  clearApproach(run);
  advance(world,()=>.1);
  assert.equal(world.frontierEncounter,null,'a launch soon after a call stays quiet');
  later=callGapSeconds*1000;
  Object.assign(pilot,{x:at.x,y:at.y,z:at.z});
  interact(run);
  interact(run);
  clearApproach(run);
  advance(world,()=>.1);
  assert.notEqual(world.frontierEncounter?.id,event.id);
  assert.notEqual(world.frontierEncounter?.theme?.id,event.theme.id,'and the next one tells another story');
  assert.deepEqual(world.frontierEncounter?.attackerIds,[]);
});

test('simultaneous takeoffs share a single offer and a miss cannot reroll near the gate',()=>{
  const lead=berth(),wing=berth('zagros','wing',lead.world),{world}=lead;
  for(const {pilot} of [lead,wing])setInput(world,pilot.id,{seq:0,interact:true});
  tick(world,1/30);
  for(const run of [lead,wing]){
    assert.equal(run.pilot.docked,false);
    clearApproach(run,run===lead?-1:1);
  }
  let rolls=0;
  const miss=()=>{rolls++;return .99;};
  advance(world,miss);
  assert.equal(rolls,1);
  const gate=world.gate;
  Object.assign(lead.pilot,{x:gate.x,y:gate.y,z:gate.z-2000});
  advance(world,miss);
  assert.equal(rolls,1);
});

test('takeoff leaves occupied worlds, queued mission fights and the traffic budget alone',()=>{
  for(const blocker of ['frontier','patrol','battle','queued','budget']){
    const run=berth(),{world,pilot,port}=run;
    let mission;
    interact(run);
    clearApproach(run);
    if(blocker==='frontier')world.frontierEncounter={id:'existing',type:'distress',mode:'recovery'};
    if(blocker==='patrol')world.raiders.push({kind:'raider',aggressor:pilot.id,withdrawal:false});
    if(blocker==='battle')world.clash={phase:'abstract',row:'ranger-counterpiracy'};
    if(blocker==='queued'){
      mission=addLocalMissionTraffic(world,pilot);
      world.traffic.pop();
      mission.definitionSnapshot.nodes.flight.events=[{id:'next',fleetEncounter:true,trigger:{group:'convoy'},
        hail:{systemId:world.systemId}}];
      assert.ok(pendingAuthoredFleetEncounter(world));
    }
    if(blocker==='budget'){
      for(let i=npcShipCount(world);i<shipBudgetFor(world.systemId,world.warLevel);i++)world.traffic.push({id:'traffic-'+i});
    }
    const before=world.frontierSequence;
    advance(world,()=>blocker==='budget'?.1:assert.fail('a blocked departure cannot roll'));
    assert.equal(world.frontierSequence,before,blocker);
    if(blocker==='frontier')releaseFrontierEncounter(world);
    world.traffic.length=0;
    world.raiders.length=0;
    world.clash=null;
    if(mission)mission.stage='resolved';
    Object.assign(pilot,{x:port.x+port.radius+900,y:port.y,z:port.z});
    advance(world,()=>assert.fail('the discarded takeoff cannot trigger later'));
  }
});

test('station departures without a theatre can still show a customs warrant',()=>{
  const run=berth('wayfarer'),{world,pilot}=run;
  interact(run);
  clearApproach(run);
  advance(world,()=>.2);
  assert.equal(world.frontierEncounter?.type,'smuggling');
  assert.deepEqual(world.frontierEncounter?.attackerIds,[]);
  assert.ok(frontierContactView(world,pilot)?.targetId);
  assert.ok(world.raiders.every(ship=>!ship.aggressor));
});

test('new passenger and cargo recoveries are limited to the post-Ancients League routes',()=>{
  const isLeagueRecovery=row=>row.id.startsWith('league-')&&row.mode==='recovery';
  for(const system of ['kar_desh_belt','zagros','zhabar','thorn_pass']){
    const world=createWorld(system);
    stampWorldWar(world,2260,{},true);
    assert.ok(!eligibleSeasonIncidents(world).some(isLeagueRecovery),system);
    stampWorldWar(world,2261,{},true);
    assert.ok(!eligibleSeasonIncidents(world).some(isLeagueRecovery),system);
    stampWorldWar(world,2261,{'canon.ancientsDeparted':true},false);
    assert.deepEqual(eligibleSeasonIncidents(world).filter(isLeagueRecovery).map(row=>row.kind).sort(),['cargo','passenger'],system);
  }
});
