// Regression (owner host log, lane h78): a trip that leaves a restricted system (Zhadum, Outer Veil...) has route[0] with no entry in the
// port list, so createWorld('zhadum') read localSites[0].name of nothing and the lane world was never made: the same error every tick.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {restrictedRecords} from './compact-routes.mjs';
import {createInstance,hyperLaneOfFit,hyperRatingOfFit} from './hyperspace.mjs';
import {describeLoadout} from './flight-content.mjs';
import {laneWorldOf} from './hyperspace-lane-world.mjs';
import './gate-pilot-transit.mjs';

test('createWorld survives every restricted system, which has no port of its own in the port list',()=>{
  for(const [,id] of restrictedRecords)assert.doesNotThrow(()=>createWorld(id),id);
});

test('a lane that starts in a restricted system gets its lane world and logs nothing',()=>{
  const region=createRegion(),home='zhadum';
  const world=createWorld(home);
  region.set(home,world);
  const fit=describeLoadout('meridian-courier'),{range,traits}=hyperLaneOfFit(fit),rating=hyperRatingOfFit(fit);
  addPilot(world,'p','Pilot',fit.id);
  const pilot=world.pilots.get('p');
  pilot.jump={phase:'hyperspace'};
  const instance=createInstance(region,{batch:'r',route:[home,'sigma_957','new_harbor'],entries:[{pilot,rating,range,traits}],tick:0});
  pilot.hyper.ship={};
  const errors=[],original=console.error;
  console.error=(...args)=>errors.push(args);
  try {for(let i=0;i<3;i++)tickRegion(region,1/30);} finally {console.error=original;}
  assert.deepEqual(errors.filter(e=>e[0]==='lane world'),[],'no lane world error');
  assert.ok(laneWorldOf(instance),'lane world exists');
});
