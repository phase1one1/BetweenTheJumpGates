// The contract board is deterministic and is never saved: a save keeps accepted contracts (in their runs), localEffects and
// contractsDone, and a reload rebuilds the same board from seed, epoch, year and flags.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from '../../packages/sim/regional.mjs';
import {newRegion} from '../../packages/sim/mission-autoplay-support.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {missionOrder,missionSystemView} from '../../packages/sim/mission-system.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {attachMissionEngine} from './mission-engine.mjs';
import {recordIncidentEffect} from '../../packages/sim/local-effects.mjs';
import {activeIncidentRelief,receiveIncidentRelief} from '../../packages/sim/incident-relief.mjs';

const room=region=>({region,onMessage(){},commsLog:undefined});
test('a save round-trip keeps an accepted contract and rebuilds the same board',()=>{
  const region=newRegion();attachMissionEngine(room(region),missionDefinitions,()=>{});
  const world=region.get('epsilon');addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';Object.assign(pilot,{docked:true,portId:'station'});
  const seed=world.incidentSeed||'epsilon',board=generateMissionContracts(seed,2258,0,{flags:{}});
  const defs=[...missionDefinitions,...board],graph=region.missionGraph;
  assert.ok(!('generated' in graph),'the board is not stored on the graph');
  const mine=missionSystemView(region,pilot,defs).contracts[0];
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:mine.id,offerRevision:mine.offerRevision},defs),region.missionGraph.notice);
  region.missionGraph.localEffects=[{type:'security',systemId:'epsilon',level:1,untilEpoch:4}];
  const saved=JSON.stringify(region.missionGraph);
  assert.ok(saved.length<120000,'graph save is small: '+saved.length+' bytes');
  const loaded=createRegion();loaded.missionGraph=JSON.parse(saved);
  const engine=attachMissionEngine(room(loaded),missionDefinitions,()=>{});
  assert.ok(engine);
  const run=loaded.missionGraph.runs.at(-1);
  assert.equal(run.definitionId,mine.id);assert.equal(run.stage,'active');assert.equal(run.definitionSnapshot.id,mine.id);
  assert.deepEqual(loaded.missionGraph.localEffects,region.missionGraph.localEffects);
  assert.deepEqual(generateMissionContracts(seed,2258,0,{flags:{}}),board);
  assert.ok(!('generated' in loaded.missionGraph));
});

test('the live board posts and clears emergency orders within an epoch without revising unrelated bids',()=>{
  const region=createRegion(),world=region.get('ragesh'),engine=attachMissionEngine(room(region),missionDefinitions,()=>{});
  addPilot(world,'ragesh','Ragesh pilot');
  const pilot=world.pilots.get('ragesh');Object.assign(pilot,{docked:true,portId:'ragesh-port'});
  const graph=region.missionGraph;
  const board=()=>generateMissionContracts('board-relief',graph.year,graph.contractEpoch??0,{graph});
  const offers=()=>{const snapshot={systemId:world.systemId};engine.project(pilot,snapshot);return snapshot.missionSystem.contracts;};
  const second=()=>{for(let n=0;n<30;n++)engine.tick(1/30);};// a new board is built over several ticks
  const normal=board(),before=offers();
  assert.ok(!before.some(row=>row.id.endsWith('-relief')));
  const id='ragesh-seed-test';
  recordIncidentEffect(graph,world.systemId,{id,headline:'A shipment lost',body:'Test loss near Ragesh.'},
    {type:'price',commodityId:'preserved-food',commodityName:'Preserved food',multiplier:1.25,relief:{total:12,remaining:12,premium:.25}});
  const revision=graph.worldRevision;
  second();
  const during=offers(),emergency=during.find(row=>row.id.endsWith('-relief'));
  assert.ok(emergency?.offerRevision>revision);
  assert.equal(during.length,before.length);
  assert.deepEqual(board().filter(def=>def.contact.portId!=='ragesh-port'),normal.filter(def=>def.contact.portId!=='ragesh-port'));
  const active=()=>activeIncidentRelief(graph,world.systemId,'preserved-food');
  receiveIncidentRelief(graph,world,active(),4,'Trader');
  second();
  assert.equal(graph.worldRevision,emergency.offerRevision,'the bid stays the same while it can accept a full lot');
  receiveIncidentRelief(graph,world,active(),8,'Trader');
  second();
  assert.ok(graph.worldRevision>emergency.offerRevision);
  assert.equal(graph.contractEpoch??0,0);
  assert.deepEqual(offers().map(row=>row.id),before.map(row=>row.id));
});
