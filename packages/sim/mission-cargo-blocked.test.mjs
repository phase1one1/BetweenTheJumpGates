// Mission cargo: story items (records, cases, petitions) take no hold space, a blocked pickup is explained on the run, chapter content holds at most one unit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {addPilot} from './flight.mjs';
import {occupiedHold} from './cargo.mjs';
import {missionOrder,advanceMissionSystem,missionSystemView} from './mission-system.mjs';
import {newRegion,place,prepare} from './mission-autoplay-support.mjs';

const DT=1/30;
function lots(value,out=[]){
  if(Array.isArray(value))value.forEach(item=>lots(item,out));
  else if(value&&typeof value==='object'){if(value.type==='cargo'&&!value.register)out.push(value);Object.values(value).forEach(item=>lots(item,out));}
  return out;
}
// Real ch1-chrysalis, optionally with the record as a one-unit lot (what a run stored before this change carries in its snapshot).
function start(definitions){
  const definition=definitions.find(d=>d.id==='ch1-chrysalis');
  const region=newRegion(),world=region.get('epsilon');addPilot(world,'ace','Ace','meridian-courier');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';prepare(region,definition,pilot);region.missionGraph.year=2258;
  place(region,pilot,'epsilon',{portId:'station'});
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions),region.missionGraph.notice);
  const run=region.missionGraph.runs.at(-1);advanceMissionSystem(region,DT,definitions);assert.equal(run.node,'jammed');
  assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId:'go'},definitions),region.missionGraph.notice);
  return {region,pilot,run,definitions};
}
const arrive=c=>{place(c.region,c.pilot,'wayfarer',{portId:'wayfarer-port'});advanceMissionSystem(c.region,DT,c.definitions);};
const view=c=>missionSystemView(c.region,c.pilot,c.definitions,{run:c.run,raw:true}).active;
const oneUnit=()=>missionDefinitions.map(d=>d.id!=='ch1-chrysalis'?d:{...d,nodes:{...d.nodes,rusk:{...d.nodes.rusk,enter:d.nodes.rusk.enter.map(e=>e.id==='rusk-record'?{...e,quantity:1}:e)}}});

test('the customs record is carried aboard with a full hold',()=>{
  const c=start(missionDefinitions);c.pilot.account.crates=c.pilot.cargoCapacity;const held=occupiedHold(c.pilot.account);
  arrive(c);assert.equal(c.run.node,'rusk');
  assert.equal(c.pilot.account.missionCargo.id,'rusk-record');assert.equal(c.pilot.account.missionCargo.quantity,0);assert.equal(occupiedHold(c.pilot.account),held);
  assert.equal(view(c).blockedReason,undefined);
});

test('a one-unit pickup that cannot load says why on the run, and loads once space is free',()=>{
  const c=start(oneUnit());c.pilot.account.crates=c.pilot.cargoCapacity;const before=c.run.node;
  arrive(c);advanceMissionSystem(c.region,DT,c.definitions);
  assert.equal(c.run.node,before,'the scene waits for space');assert.equal(c.pilot.account.missionCargo,undefined);
  const row=view(c);assert.match(row.blockedReason,/^Free 1 hold unit to take Authenticated customs record \(your hold: 0 free\)\.$/);
  assert.ok(!JSON.stringify(c.run).includes('Free 1 hold unit'),'the reason is transient, not saved on the run');
  c.pilot.account.crates=0;advanceMissionSystem(c.region,DT,c.definitions);
  assert.equal(c.run.node,'rusk');assert.equal(c.pilot.account.missionCargo.quantity,1);assert.equal(view(c).blockedReason,undefined);
});

test('chapter and side-arc missions need at most one hold unit per cargo lot',()=>{
  const bad=[];
  for(const d of missionDefinitions)if(d.kind!=='contract')for(const lot of lots(d.nodes))if(!(lot.quantity<=1))bad.push(d.id+':'+lot.id+'='+lot.quantity);
  assert.deepEqual(bad,[]);
  const recoveries=missionDefinitions.flatMap(d=>d.kind==='contract'?[]:Object.values(d.nodes).flatMap(n=>JSON.stringify(n.objective??{}).match(/"cargo":\{[^}]*"quantity":(\d+)/g)??[]));
  for(const text of recoveries)assert.ok(Number(text.match(/(\d+)$/)[1])<=1,text);
});
