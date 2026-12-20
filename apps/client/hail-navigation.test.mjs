import test from 'node:test';
import assert from 'node:assert/strict';
import {hailWaypoint,hailContactDistance} from './hail-navigation.mjs';

test('a Hail waypoint resolves current radio contact identity, position, and response distance',()=>{
  const ship={id:'one',name:'MV Aster Vale',x:1500,y:0,z:0};
  const state={traffic:[ship],pilots:[{...ship,x:100}],distress:{
    freighterId:ship.id,stage:'under-fire',respondRange:600,
  }};
  const contact={kind:'traffic',id:ship.id},pilot={x:0,y:0,z:0};
  let waypoint=hailWaypoint(state,contact);
  assert.equal(hailContactDistance(pilot,waypoint),'1.5 km');
  assert.equal(waypoint.hailRange,600);
  ship.x=440;
  waypoint=hailWaypoint(state,contact);
  assert.equal(hailContactDistance(pilot,waypoint),'440 m');
  assert.equal(waypoint.group,'traffic');
  state.distress.stage='safe';
  assert.equal(hailWaypoint(state,contact).hailRange,undefined);
  ship.departed=true;
  assert.equal(hailWaypoint(state,contact),undefined);
});
