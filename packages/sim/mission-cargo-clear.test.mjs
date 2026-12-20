import assert from 'node:assert/strict';
import {test} from 'node:test';
import {missionDefinitions as authored} from '../../content/missions/index.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {occupiedHold} from './cargo.mjs';

// Delivered mission cargo leaves the hold on success; the pilot's own goods of the same commodity stay.
function setup(def,seats=1){
  const region=createRegion(),world=region.get(def.contact.systemId);attachMissionRewardAdapter(region);region.missionOnline=new Set();
  const pilots=[];
  for(let i=0;i<seats;i++){
    addPilot(world,'p'+i,'Pilot'+i);const pilot=world.pilots.get('p'+i);pilot.legalId='seat-'+i;region.missionOnline.add(pilot.legalId);
    Object.assign(pilot,{docked:true,portId:def.contact.portId,x:0,y:0,z:0,speed:0});pilot.account.credits=100;pilots.push(pilot);
  }
  const defs=authored.includes(def)?[...authored]:[...authored,def],state=initializeMissionSystem(region,defs);
  return {region,world,pilots,defs,state};
}
function accept(c,def,pilot=c.pilots[0]){
  assert.ok(missionOrder(c.region,pilot,{action:'accept',missionId:def.id,offerRevision:c.state.worldRevision},c.defs),c.state.notice);
  return c.state.runs.at(-1);
}
function move(c,pilot,systemId,portId){
  for(const world of c.region.values())world.pilots.delete(pilot.id);
  c.region.get(systemId).pilots.set(pilot.id,pilot);
  Object.assign(pilot,{x:0,y:0,z:0,docked:true,portId,speed:0});
}
const clinic=authored.find(def=>def.id==='convoy-clinic-stock');
const decks=[];
for(const seed of ['guide','cargo-a','cargo-b'])for(let epoch=0;epoch<12;epoch++)decks.push(...generateMissionContracts(seed,2258,epoch));

test('Cargo for the Front: delivery consumes exactly the four crates and keeps the pilot\'s other goods',()=>{
  const c=setup(clinic),[pilot]=c.pilots;
  pilot.account.commodityCargo={'medical-supplies':6,'machine-spares':2};
  const run=accept(c,clinic);advanceMissionSystem(c.region,.1,c.defs);
  assert.equal(run.node,'load');
  move(c,pilot,'narn','narn-port');advanceMissionSystem(c.region,.1,c.defs);
  assert.ok(['receipt','success'].includes(run.node)||run.stage==='success');assert.equal(pilot.account.commodityCargo['medical-supplies'],2);assert.equal(pilot.account.commodityCargo['machine-spares'],2);
  assert.ok(missionOrder(c.region,pilot,{action:'choose',runId:run.id,choiceId:'send',runRevision:run.revision},c.defs),c.region.missionGraph.notice);
  assert.equal(run.stage,'success');assert.equal(pilot.account.commodityCargo['medical-supplies'],2);
});

test('Cargo for the Front exactly four crates leaves the hold empty of them',()=>{
  const c=setup(clinic),[pilot]=c.pilots;
  pilot.account.commodityCargo={'medical-supplies':4};
  const run=accept(c,clinic);advanceMissionSystem(c.region,.1,c.defs);
  move(c,pilot,'narn','narn-port');advanceMissionSystem(c.region,.1,c.defs);
  assert.ok(missionOrder(c.region,pilot,{action:'choose',runId:run.id,choiceId:'send',runRevision:run.revision},c.defs),c.region.missionGraph.notice);
  assert.equal(run.stage,'success');assert.ok(!(pilot.account.commodityCargo['medical-supplies']>0));assert.equal(occupiedHold(pilot.account),0);
});

test('co-op: the pilot carrying the full order delivers it; the partner\'s goods stay',()=>{
  const c=setup(clinic,2),[a,b]=c.pilots;
  a.account.commodityCargo={'medical-supplies':2};b.account.commodityCargo={'medical-supplies':5};
  const run=accept(c,clinic,a);
  assert.ok(run.members.length>=1);
  if(!run.members.some(m=>m.id==='seat-1'))assert.ok(missionOrder(c.region,b,{action:'join',runId:run.id},c.defs),c.state.notice);
  advanceMissionSystem(c.region,.1,c.defs);
  move(c,a,'narn','narn-port');move(c,b,'narn','narn-port');advanceMissionSystem(c.region,.1,c.defs);
  if(run.members.some(m=>m.id==='seat-1')){assert.equal(b.account.commodityCargo['medical-supplies'],1);assert.equal(a.account.commodityCargo['medical-supplies'],2);}
  else assert.fail('the partner never joined');
});

test('a generated supply order consumes only the ordered quantity',()=>{
  const def=decks.find(d=>d.id.startsWith('contract-supply-')&&d.nodes.supply.objective.commodityId!=='ore'),item=def.nodes.supply.objective;
  const c=setup(def),[pilot]=c.pilots;
  pilot.account.commodityCargo={[item.commodityId]:item.quantity+2};
  const run=accept(c,def);advanceMissionSystem(c.region,.1,c.defs);
  assert.equal(run.stage,'success');assert.equal(pilot.account.commodityCargo[item.commodityId],2);
});

test('a generated delivery contract takes its package out of the hold on success, and the pilot\'s own goods stay',()=>{
  const def=decks.find(d=>d.id.startsWith('contract-delivery-'));assert.ok(def);
  const item=def.nodes.carry.objective;
  const c=setup(def),[pilot]=c.pilots;
  pilot.account.commodityCargo={'machine-spares':3};
  const run=accept(c,def);advanceMissionSystem(c.region,.1,c.defs);
  assert.equal(pilot.account.missionCargo?.runId,run.id);
  move(c,pilot,item.systemId,item.portId);advanceMissionSystem(c.region,.1,c.defs);
  assert.equal(run.stage,'success');assert.equal(pilot.account.missionCargo,undefined);assert.equal(pilot.account.commodityCargo['machine-spares'],3);
});

test('the load-time cleanup removes only tagged cargo of ended runs, and is idempotent',async()=>{
  const {clearEndedRunCargo,migrateSave}=await import('../../apps/server/save-migrations.mjs');
  const payload={missionGraph:{runs:[{id:'r-live',stage:'active'},{id:'r-done',stage:'success'}]},seats:{
    a:{account:{missionCargo:{id:'x',runId:'r-done',quantity:2},commodityCargo:{'medical-supplies':3}}},
    b:{account:{missionCargo:{id:'x',runId:'r-live',quantity:2}}},
    c:{account:{missionCargo:{id:'x',runId:'r-gone',quantity:1}}},
    d:{account:{missionCargo:{id:'x',quantity:1}}}}};
  assert.equal(clearEndedRunCargo(payload),2);
  assert.equal(payload.seats.a.account.missionCargo,undefined);assert.equal(payload.seats.a.account.commodityCargo['medical-supplies'],3);
  assert.ok(payload.seats.b.account.missionCargo);assert.equal(payload.seats.c.account.missionCargo,undefined);assert.ok(payload.seats.d.account.missionCargo,'untagged cargo is left alone');
  assert.equal(clearEndedRunCargo(payload),0);
  assert.ok(migrateSave({seats:{},missionGraph:{runs:[]}}).includes('2026-12-05-ended-run-mission-cargo'));
});
