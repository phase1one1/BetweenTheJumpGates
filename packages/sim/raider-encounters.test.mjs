import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,snapshot,tick} from './flight.mjs';
import {advanceRaiders,raiderProbability} from './raider-encounters.mjs';
import {moveAlertTraffic,reactToAttack} from './flight-traffic.mjs';
import {createRegion} from './regional.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {recordIncidentEffect} from './local-effects.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {addLocalMissionTraffic} from './fixtures/local-mission-traffic.mjs';

test('frontier interceptions depend on cargo value and eligible travel time',()=>{
  const rich={commodityCargo:{'selari-silks':4}};
  assert.ok(raiderProbability(rich)>raiderProbability({commodityCargo:{'preserved-food':4}}));
  for(const [system,cargo,appears] of [['sol',rich,false],['riftwatch',{},false],['riftwatch',rich,true]]) {
    const world=createWorld(system);
    addPilot(world,'pilot','Carrier');
    const pilot=world.pilots.get('pilot');
    Object.assign(pilot.account,cargo);
    Object.assign(pilot,{x:3200,y:900,z:-600,speed:90});
    advanceRaiders(world,44,moveAlertTraffic,()=>.25);
    assert.equal(world.raiders.length,0);
    advanceRaiders(world,1,moveAlertTraffic,()=>.25);
    assert.equal(world.raiders.length,Number(appears));
    if(!appears)continue;
    const shield=pilot.shield;
    for(let i=0;i<100;i++)tick(world,.05);
    assert.ok(pilot.shield<shield);
    assert.equal(snapshot(world).traffic.find(c=>c.kind==='raider').aggressor,pilot.id);
    const heat=structuredClone(pilot.account.localHeat);
    const wingmate={id:'escort',account:{localHeat:{}}};
    reactToAttack(world,world.raiders[0],wingmate);
    assert.deepEqual(wingmate.account.localHeat,{});
    assert.deepEqual(pilot.account.localHeat,heat);
    pilot.docked=true;
    tick(world,.05);
    assert.equal(world.raiders[0].withdrawal,'approach');
    assert.equal(world.raiders[0].aggressor,null);
    for(let i=0;i<400 && world.raiders.length;i++)tick(world,.25);
    assert.equal(world.raiders.length,0,'the interceptor leaves via the gate');
  }
});

test('a local incident changes actual interceptor rolls without adding pressure to a scripted fight',()=>{
  const region=createRegion(),graph=initializeMissionSystem(region,[]),world=region.get('riftwatch');
  addPilot(world,'pilot','Carrier');
  const pilot=world.pilots.get('pilot');
  pilot.account.commodityCargo={'selari-silks':4};
  Object.assign(pilot,{x:3200,y:900,z:-600,speed:90});
  const sample=level=>{
    graph.localEffects=[];
    if(level)recordIncidentEffect(graph,world.systemId,{id:'test-security'}, {type:'security',level});
    let total=0;
    for(let seed=0;seed<64;seed++){
      seedSimRandom(world,seed);
      world.raiders=[];pilot.raiderTravelSeconds=0;
      advanceRaiders(world,45,moveAlertTraffic);
      total+=world.raiders.length;
    }
    return total;
  };
  const [loss,ordinary,aid]=[-1,0,1].map(sample);
  assert.ok(loss>ordinary&&ordinary>aid,JSON.stringify({loss,ordinary,aid}));
  addLocalMissionTraffic(world,pilot,{hull:1});
  assert.equal(sample(-1),ordinary);
  world.tradeRestricted=true;
  assert.equal(sample(-3),0);
});
