import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createWorld} from './flight.mjs';
import {encounterPositionClear} from './encounter-locations.mjs';
import {gatePoint,gateStop} from './mission-routes.mjs';
import {releaseSpentMissionGroups} from './mission-scenarios.mjs';

test('Last Light takes a clear approach to the actual Gorash gate',()=>{
  const node=missionDefinitions.find(d=>d.id==='ch3-shadow-dancing').nodes.coverCivilians;
  const spawn=node.enter.find(e=>e.group==='last-light'),world=createWorld('gorash');
  assert.deepEqual(node.objective.destination,gatePoint('gorash'));
  assert.deepEqual(spawn.route.destination,gateStop('gorash'));
  assert.equal(spawn.route.gateDeparture,true);assert.equal(spawn.route.independent,true);
  // The final 10% deliberately enters the reserved gate approach and holding lane.
  for(let i=0;i<=18;i++){
    const point=spawn.position.map((v,j)=>v+(spawn.route.destination[j]-v)*i/20);
    assert.ok(encounterPositionClear(world,point,100),'clear approach sample '+i);
  }
});

test('a completed independent departure is retired on release, including after a saved return',()=>{
  const definition=missionDefinitions.find(d=>d.id==='ch3-shadow-dancing'),world=createWorld('gorash'),region=new Map([['gorash',world]]);
  const ship={id:'saved-ferry',missionGateDone:true},other={id:'other',missionGateDone:true};world.traffic=[ship,other];
  const spawn=definition.nodes.coverCivilians.enter.find(e=>e.group==='last-light');
  const run={stage:'active',node:'civiliansEscaped',groups:{'last-light':{systemId:'gorash',ids:[ship.id],config:spawn}},history:[{node:'coverCivilians',completed:{outcome:'failure'}},{node:'civiliansEscaped'}]};
  releaseSpentMissionGroups(region,run,definition);
  assert.ok(world.traffic.includes(ship),'an unproven success is not retired');
  run.history[0].completed.outcome='success';
  releaseSpentMissionGroups(region,run,definition);
  assert.deepEqual(world.traffic,[other],'only the completed ward is retired');
});
