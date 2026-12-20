// SRV-8: the per-seat snapshot carries a generated favour contract only for the berth the pilot is docked at. The client reads an offer
// row only where `here` is true (venue-offers.mjs), and docking changes the offer key, so the other ports' favours stay off the wire.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attachMissionEngine} from './mission-engine.mjs';
import {attachMissionRewardAdapter} from './mission-reward-adapter.mjs';
import {createRegion} from '../../packages/sim/regional.mjs';
import {addPilot} from '../../packages/sim/flight.mjs';
import {initializeMissionSystem} from '../../packages/sim/mission-system.mjs';

test('snapshot offers hold favour contracts only for the docked berth and stay under the full-snapshot budget',()=>{
  const region=createRegion(),world=region.get('epsilon');attachMissionRewardAdapter(region);
  addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');pilot.legalId='seat-p';Object.assign(pilot,{docked:false,portId:null});
  const engine=attachMissionEngine({region,onMessage(){}},[]);
  initializeMissionSystem(region,[]);
  const project=()=>{const snapshot={systemId:'epsilon'};engine.project(pilot,snapshot);return snapshot;};
  const flying=project();
  const favours=flying.missionSystem.offers.filter(row=>row.contract);
  assert.deepEqual(favours,[],'no favour row while undocked');
  assert.ok(Buffer.byteLength(JSON.stringify(flying))<65536,'full snapshot with real content under 64 KB');
  Object.assign(pilot,{docked:true,portId:'station'});
  const docked=project();
  const here=docked.missionSystem.offers.filter(row=>row.contract);
  assert.ok(here.length>0&&here.every(row=>row.here&&row.siteId==='station'&&row.systemId==='epsilon'),'docking re-sends the offer list with that berth\'s favour');
});

// The cost of the three fields on the wire is the delta on the full snapshot.
// A standalone JSON object would count two outer braces instead of a comma.
function checkBattleBytes(state,limit){
  const {battle,designated,designationLock,...rest}=state;
  assert.ok(battle && designated?.length && designationLock,'battle, marks and lock all present');
  const total=Buffer.byteLength(JSON.stringify(state));
  const added=total-Buffer.byteLength(JSON.stringify(rest));
  assert.ok(total<65536,'full snapshot at peak under 64 KB ('+total+' bytes)');
  assert.ok(added<limit,'battle rows under '+limit+' bytes ('+added+' bytes)');
}

// Chapter 4.3 (plan engine items 1 and 2): a fleet battle at peak keeps the full per-seat snapshot under the budget, and the battle rows are small.
test('a fleet battle at peak (about 12 hulls, marks and a lock) keeps the full snapshot under 64 KB',async()=>{
  const {rig,ships,hover}=await import('../../packages/sim/fleet-battle-fixture.mjs');
  const {MAX_SNAPSHOT_DESIGNATIONS}=await import('../../packages/sim/fleet-battle.mjs');
  const {regionalState}=await import('../../packages/sim/regional.mjs');
  const {region,p,run,driver}=rig(3);
  attachMissionRewardAdapter(region);
  const engine=attachMissionEngine({region,onMessage(){}},[]);
  for(let i=0;i<30*10;i++){const mark=ships(region,run,'hybrids')[0];hover(p,mark);driver.step([[p,{pdTarget:'traffic:'+mark.id,fire:true}]]);}
  const state=regionalState(region,p.id);
  engine.project(p,state);
  checkBattleBytes(state,200);

  // Stress the same fixture with all four marks, maximum hold times and
  // unrounded allied strength just below the failure boundary.
  engine.admit(p); // clear per-seat deltas to measure another full snapshot
  run.designations=ships(region,run,'hybrids').map(ship=>{
    ship.designatedSeconds=120;
    return {id:ship.id,systemId:'sol'};
  });
  for(const outcome of Object.values(run.groups.fleet.outcomes)){
    Object.assign(outcome,{shield:0,maxShield:0,hull:299.1234567890123,maxHull:1000});
  }
  const crowded=regionalState(region,p.id);
  engine.project(p,crowded);
  assert.equal(crowded.designated.length,MAX_SNAPSHOT_DESIGNATIONS);
  assert.ok(crowded.battle.allies<.3 && crowded.battle.allies>.299);
  checkBattleBytes(crowded,384);
});

// Chapter 5.4 (real `line` node, all groups spawned, the later drone wings in, a mark and a lock): the full per-seat snapshot stays under 64 KB.
test('the real 5.4 line at its peak (every group spawned, marks and a lock) keeps the full snapshot under 64 KB',async()=>{
  const {fallDefinition,rig5}=await import('../../packages/sim/chapter5-fixture.mjs');
  const {fallOrbit}=await import('../../content/missions/chapter5.mjs');
  const {ships,hover}=await import('../../packages/sim/fleet-battle-fixture.mjs');
  const {regionalState}=await import('../../packages/sim/regional.mjs');
  const m=fallOrbit.points.marker;
  const {region,p,run,driver}=rig5(3,fallDefinition(),{systemId:'centauri_prime',at:[m[0],m[1],m[2]-600],flags:{'ch5.conduct':'rangers','ch5.convoy':'clean'}});
  attachMissionRewardAdapter(region);
  const engine=attachMissionEngine({region,onMessage(){}},[]);
  for(let i=0;i<30*150;i++){
    const mark=['crewless','raiders','drones'].flatMap(group=>ships(region,run,group)).find(ship=>!ship.destroyed&&ship.hull>0);
    if(mark&&i>30*3){hover(p,mark);driver.step([[p,{pdTarget:'traffic:'+mark.id}]]);}else driver.step([[p,{}]]);
    if(run.stage!=='active'||run.node!=='line')break;
  }
  const state=regionalState(region,p.id);
  assert.ok(state.battle,'battle rows present');
  engine.project(p,state);
  const bytes=Buffer.byteLength(JSON.stringify(state));
  assert.ok(bytes<65536,'full snapshot at the 5.4 peak under 64 KB ('+bytes+' bytes, '+(region.get('centauri_prime').traffic.length)+' ships)');
});
