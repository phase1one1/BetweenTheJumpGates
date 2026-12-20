import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {addPilot,createWorld,snapshot} from '../../packages/sim/flight.mjs';
import {resolvePrizeDamage} from '../../packages/sim/boarding.mjs';
import {launchFrontierEncounter} from '../../packages/sim/frontier-encounters.mjs';
import {findNavigationContact,missionNavigationEntity,projectWaypointCue} from './mission-navigation.mjs';
import {openPrize} from './space-law.js';

function runnerContact(eligible){
  const world=createWorld('riftwatch');
  addPilot(world,'lead','Lead');
  const pilot=world.pilots.get('lead');
  Object.assign(pilot,{docked:false,x:8500,y:150,z:400,yaw:0});
  const event=launchFrontierEncounter(world,pilot,'smuggling',()=>.4);
  const state=snapshot(world);
  if(!eligible)return findNavigationContact(state,event.freighterId);
  const runner=world.raiders.find(ship=>ship.id===event.freighterId);
  runner.hull=runner.maxHull*.07;
  assert.ok(resolvePrizeDamage(world,runner,runner.maxHull));
  return findNavigationContact(snapshot(world),event.freighterId,eligible);
}

test('a selected frontier runner and boarding prize share their plotted contact identity',()=>{
  const selected=runnerContact();
  assert.equal(selected.group,'traffic');
  assert.match(selected.entity.name,/^Flagged runner \S/);
  const waypoint={...selected.entity,group:selected.group,radius:100};
  const doNotProject=()=>assert.fail('duplicate cue requested a position');
  assert.equal(projectWaypointCue(waypoint,null,selected,doNotProject),null);
  const objective=missionNavigationEntity(selected.entity,selected.group,'escort');
  assert.equal(projectWaypointCue(waypoint,objective,null,doNotProject),null);
  const prize=runnerContact(openPrize);
  assert.equal(prize.entity.id,selected.entity.id);
  assert.equal(prize.group,selected.group);
  assert.equal(projectWaypointCue(waypoint,null,prize,doNotProject),null);
});

test('a plotted ship follows its rendered contact and retains guidance outside render range',()=>{
  const selected=runnerContact();
  const waypoint={...selected.entity,group:selected.group,radius:210};
  const meshPoint={x:500,y:450},snapshotPoint={x:500,y:430};
  assert.equal(projectWaypointCue(waypoint,null,null,(target,group)=>{
    assert.equal(target.id,selected.entity.id);
    assert.equal(group,selected.group);
    return meshPoint;
  }),meshPoint);
  assert.equal(projectWaypointCue(waypoint,null,null,(_target,group)=>group?null:snapshotPoint),snapshotPoint);
});

test('an unrelated waypoint keeps its own cue, including a separate boarding scan position',()=>{
  const selected=runnerContact();
  const {id,x,y,z}=selected.entity;
  const sameName={id:'another-runner',name:selected.entity.name,group:selected.group,x,y,z};
  const site={id,x,y,z};
  const scan={id:'scan:'+id,x:x+130,y,z};
  const waypointPoint={x:600,y:420};
  for(const waypoint of [sameName,site,scan]){
    assert.equal(projectWaypointCue(waypoint,null,selected,()=>waypointPoint),waypointPoint);
  }
  assert.equal(projectWaypointCue(site,{...site},selected,()=>assert.fail('duplicate site cue')),null);
});
