// Owner save 2026-11-28 (captain-v7): hundreds of destroyed mission raiders from ended runs, and plundered hulks still wearing a red Target
// mark, sat in world.traffic. Leftovers are pruned (also from a loaded version 7 world); ships of a live run stay.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMissionContracts} from './mission-contracts.mjs';
import {addPilot} from './flight.mjs';
import {missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {WAVE_LEVEL} from './mission-waves.mjs';
import {tickRegion} from './regional.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {definitions as sweepDefinitions,place,prepare,newRegion} from './mission-autoplay-support.mjs';

const contracts=[2258,2259,2260,2261,2262].flatMap(year=>[0,1].flatMap(epoch=>generateMissionContracts('rank-test',year,epoch)));
const definition=contracts.find(entry=>entry.id==='contract-intercept-station-0');
const definitions=[...sweepDefinitions,definition];

function accept(region,world,pilot){
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  return region.missionGraph.runs.at(-1);
}
const leftover=(run,n,extra={})=>({id:run.id+':toll-collectors:'+n,name:'Raider interceptor flagship',hullId:'tloth',kind:'raider',x:4700,y:130,z:2800,yaw:0,pitch:0,
  hull:0,maxHull:600,armor:0,maxArmor:300,shield:0,maxShield:100,missionEntity:true,missionRun:run.id,missionGroup:'toll-collectors',missionRole:'target',
  missionHostile:true,status:'Waiting for the operation wing',destroyed:true,disabled:true,boardable:true,boardingState:'destroyed',respawnSeconds:60,...extra});

test('wrecks and plundered hulks of an ended run, and plain destroyed traffic, leave a loaded world; a live run keeps its ships',()=>{
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
  prepare(region,definition,pilot);
  place(region,pilot,contact.systemId,{portId:contact.portId});
  const ended=accept(region,world,pilot);
  advanceMissionSystem(region,definition.nodes.intercept.timeout+5,definitions);// the contract times out: the run is over
  assert.notEqual(ended.stage,'active');
  // Leftovers as the version 7 save carried them.
  const dead=[leftover(ended,90),leftover(ended,91)];
  const hulk=leftover(ended,92,{destroyed:false,hull:52,boardingState:'plundered'});
  const prize=leftover(ended,93,{destroyed:false,hull:40,boardingState:'disabled'});
  const cooperative=leftover(ended,95,{destroyed:false,hull:40,boardingState:'disabled',missionCooperativePayload:true});
  const recovered=leftover(ended,96,{destroyed:false,hull:40,boardingState:'recovered',missionCooperativePayload:true});
  const orphan=leftover({id:'mission-gone-run'},94);
  const plain={id:'old-freighter',kind:'freighter',hullId:'cargo',name:'Freighter',x:0,y:0,z:0,hull:0,destroyed:true,disabled:true,respawnSeconds:60};
  world.traffic.push(...dead,hulk,prize,cooperative,recovered,orphan,plain);
  advanceMissionSystem(region,1/30,definitions);
  for(let i=0;i<400;i++)tickRegion(region,1/30);// ordinary traffic clears by its own wreck timer
  const ids=new Set(world.traffic.map(ship=>ship.id));
  for(const ship of [...dead,hulk,cooperative,recovered,orphan])assert.ok(!ids.has(ship.id),ship.id+' was pruned');
  assert.ok(!ids.has(plain.id),'plain destroyed traffic was pruned');
  assert.ok(ids.has(prize.id),'a disabled prize still open to boarding stays');
  assert.equal(prize.missionRole,undefined,'and loses its red Target mark');
  assert.ok(!trafficSnapshot(world).some(entry=>entry.destroyed||entry.id===hulk.id),'the client is never sent a wreck');
});

test('ships of a live run are never pruned; its destroyed ship goes only after the outcome is recorded and the wreck time has passed',()=>{
  const region=newRegion(),{contact}=definition,world=region.get(contact.systemId);
  addPilot(world,'ace','Ace');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
  prepare(region,definition,pilot);
  place(region,pilot,contact.systemId,{portId:contact.portId});
  pilot.account.contractLevel=WAVE_LEVEL-1;// several hostiles in one wing (from WAVE_LEVEL the first wing is half the pack)
  const run=accept(region,world,pilot);
  const ships=findMissionEntities(region,run,'toll-collectors'),victim=ships[0];
  assert.ok(ships.length>1);
  Object.assign(victim,{hull:0,destroyed:true,disabled:true});
  advanceMissionSystem(region,1/30,definitions);
  assert.ok(world.traffic.includes(victim),'still there at once');
  for(let i=0;i<30*12;i++)advanceMissionSystem(region,1/30,definitions);
  if(ships.length>1){
    assert.equal(run.stage,'active','one kill of several does not end the run');
    assert.ok(!world.traffic.includes(victim),'the wreck left after its wreck time');
    assert.equal(run.groups['toll-collectors'].outcomes[victim.id].destroyed,true,'its outcome is still on record');
    for(const other of ships.slice(1))assert.ok(world.traffic.includes(other),'the live ship stays');
  }else assert.notEqual(run.stage,'failure');
});
