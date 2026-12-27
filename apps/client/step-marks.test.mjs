// The marker a pilot sees in steps whose place is a side goal, or that have no place at all: the real steps, through the real view and the real marks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {rig5,real} from '../../packages/sim/chapter5-fixture.mjs';
import {ships} from '../../packages/sim/fleet-battle-fixture.mjs';
import {missionSystemView} from '../../packages/sim/mission-system.mjs';
import {missionNavigationObjective} from '../../packages/sim/mission-navigation.mjs';
import {flightMarks,operationSite} from './flight-marks.mjs';

function startAt(id,start,systemId,at){
  const def=structuredClone(real(id));def.requirements={};def.start=start;delete def.policyVersion;delete def.rewards.pool;delete def.rewards.poolFrom;
  delete def.nodes[start].enterOnArrival;
  const seen=new Set(),walk=name=>{if(!def.nodes[name]||seen.has(name))return;seen.add(name);const n=def.nodes[name];
    for(const next of [n.onSuccess,n.onFailure,...[...(n.choices??[]),...(n.branches??[]),...(n.failureBranches??[])].map(row=>row.next)])walk(next);};
  walk(start);for(const name of Object.keys(def.nodes))if(!seen.has(name))delete def.nodes[name];
  const r=rig5(1,def,{systemId,at});
  r.marks=()=>{const active=missionSystemView(r.region,r.p,[def]).active,focus=missionNavigationObjective(active),place=operationSite(active,systemId);
    const sites=[...r.world.sites,...(place?[place]:[])];
    return flightMarks({state:{sites:r.world.sites,traffic:r.world.traffic,targets:[],pilots:[],routes:[],missionSystem:{active}},systemId,pilot:r.p,sites,focus});};
  return r;
}

test('5.3: the marker off the long pier is on the screen while the pilot waits for the lamp, and no dock takes its place afterwards',()=>{
  const place=real('ch5-ragged-edge').nodes.signal.optional.objective.position;
  const r=startAt('ch5-ragged-edge','signal','zagros',[place[0],place[1],place[2]+2500]);r.driver.step([[r.p,{}]]);
  const {destination,missionTarget}=r.marks();
  assert.equal(missionTarget?.name,'Wait at the marker off the long pier');
  assert.deepEqual([destination.x,destination.y,destination.z],place);
  Object.assign(r.p,{x:place[0],y:place[1],z:place[2]});r.driver.step([[r.p,{}]]);
  assert.equal(r.run.optionalProgress?.status,'complete');assert.equal(r.marks().destination,undefined,'he is there: nothing else to fly to');
});

test('4.5: when both centre platforms are down and only the wait is left, the marker does not lead back to a wreck or on to a port',()=>{
  const r=startAt('ch4-endgame','grid','sol',real('ch4-endgame').nodes.earth.objective.position);r.driver.step([[r.p,{}]]);
  const grid=()=>ships(r.region,r.run,'grid');
  assert.ok(grid().some(ship=>ship.id===r.marks().missionTarget?.id),'first the platforms');
  for(const ship of grid())Object.assign(ship,{hull:0,destroyed:true});r.driver.step([[r.p,{}]]);
  assert.equal(r.run.node,'grid');const {missionTarget,destination}=r.marks();assert.equal(missionTarget,undefined);assert.equal(destination,undefined);
});

test('a pilot without a mission is still pointed at the first charted site',()=>{
  const sites=[{id:'dock',kind:'port',name:'Dock',x:0,y:0,z:0,radius:100}];
  assert.equal(flightMarks({state:{sites,routes:[]},systemId:'here',pilot:{x:0,y:0,z:0},sites}).destination.id,'dock');
});
