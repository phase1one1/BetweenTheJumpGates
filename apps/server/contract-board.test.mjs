// The Contracts board after the campaign state changes: built a few ports a tick, never shown half done, and complete for any order.
import assert from 'node:assert/strict';
import test from 'node:test';
import {attachMissionEngine} from './mission-engine.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {generateMissionContracts} from '../../packages/sim/mission-contracts.mjs';
import {contractSite} from '../../packages/sim/contract-sites.mjs';
import {missionDefinitions} from '../../content/missions/index.mjs';

function docked(){
  const region=createRegion(),world=region.get('epsilon'),handlers={};
  region.missionOnline=new Set();addPilot(world,'p','Pilot');
  const pilot=world.pilots.get('p');Object.assign(pilot,{docked:true,portId:'station',legalId:'seat'});region.missionOnline.add('seat');
  const engine=attachMissionEngine({region,onMessage(type,handler){handlers[type]=handler;}},missionDefinitions,()=>{});
  const board=()=>{engine.resend(pilot);const snapshot={systemId:'epsilon',traffic:[]};engine.project(pilot,snapshot);return snapshot.missionSystem.contracts.map(row=>row.id).sort();};
  const expected=()=>{const graph=region.missionGraph;return generateMissionContracts(world.incidentSeed||'epsilon',graph.year,graph.contractEpoch??0,{flags:graph.flags,graph})
    .filter(row=>row.contact.portId==='station'&&row.contact.systemId==='epsilon'&&!row.contract.favour).map(row=>row.id);};
  return {region,engine,handlers,board,expected};
}
const turn=region=>{region.missionGraph.contractEpoch=(region.missionGraph.contractEpoch??0)+1;region.missionGraph.contractRefresh=true;};

test('a new epoch brings the whole new board within a second, and the old board stands until then',()=>{
  const {region,engine,board,expected}=docked(),before=board(),revision=region.missionGraph.worldRevision;
  assert.ok(before.length>=3);turn(region);
  let ticks=0;
  while(region.missionGraph.contractRefresh&&ticks<30){assert.deepEqual(board(),before);engine.tick(1/30);ticks++;}
  assert.ok(ticks>1&&ticks<30,'spread over '+ticks+' ticks');
  assert.equal(region.missionGraph.worldRevision,revision+1);
  const after=board();assert.notDeepEqual(after,before);assert.ok(after.every(id=>expected().includes(id)));
});

test('a second change while the board is being built starts it again: nothing of the first one is left',()=>{
  const {region,engine,board,expected}=docked();
  turn(region);for(let n=0;n<3;n++)engine.tick(1/30);turn(region);
  for(let n=0;n<40;n++)engine.tick(1/30);
  assert.equal(region.missionGraph.contractRefresh,undefined);
  const after=board();assert.ok(after.length>=3&&after.every(id=>expected().includes(id)));
});

test('a posting of the old board cannot be taken while the new one is built; other orders do not wait for it',()=>{
  const {region,handlers,board,expected}=docked(),[old]=board(),offerRevision=region.missionGraph.worldRevision;turn(region);
  handlers.missionOrder({sessionId:'p'},{action:'track',runId:'none'});
  assert.equal(region.missionGraph.contractRefresh,true);
  handlers.missionOrder({sessionId:'p'},{action:'accept',missionId:old,offerRevision});
  assert.equal(region.missionGraph.runs.length,0);assert.equal(region.missionGraph.contractRefresh,undefined);
  const after=board();assert.ok(!after.includes(old)&&after.every(id=>expected().includes(id)));
});

test('a kept contract site is the site found the first time, and callers cannot change it',()=>{
  const first=contractSite('epsilon','lair','seed:1'),want=structuredClone(first);
  first.position[0]+=1000;
  assert.deepEqual(contractSite('epsilon','lair','seed:1'),want);
});
