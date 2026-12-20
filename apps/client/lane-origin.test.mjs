import assert from 'node:assert/strict';
import {test} from 'node:test';
import {impactsInLaneFrame,laneOriginOf,toLaneFrame} from './lane-origin.mjs';
import {laneRenderPosition} from './hyperspace-lane-math.mjs';

// The weapons bug (owner 2026-12-04): the hull is drawn at lane z 0 but shots were drawn at raw lane z, so a shot appeared thousands of
// metres ahead of the ship after a few seconds on the beam. A shot fired from the ship must land beside the drawn hull at any lane z.
test('a shot beside the ship in lane metres is drawn beside the hull at z 0, however far down the lane',()=>{
  for(const laneZ of [0,10369,12251,48000,-300]) {
    const local={laneFlight:true,x:12,y:-4,z:laneZ};
    const shot={x:12,y:-4,z:laneZ+30};
    const origin=laneOriginOf(local),drawn=toLaneFrame(shot,origin);
    assert.equal(origin,laneZ);
    assert.equal(drawn.z,30,'30 m ahead of the hull at z 0');
    assert.equal(drawn.x,12);assert.equal(drawn.y,-4);
    assert.equal(shot.z,laneZ+30);
  }
});

test('outside a lane nothing moves: the origin is 0 and the same object comes back',()=>{
  const shot={x:1,y:2,z:3};
  assert.equal(laneOriginOf({laneFlight:false,z:5000}),0);
  assert.equal(laneOriginOf(undefined),0);
  assert.equal(laneOriginOf({laneFlight:true,z:NaN}),0);
  assert.equal(toLaneFrame(shot,0),shot);
});

test('the lane origin is the same shift the lane geometry slides by (hull at world 0, geometry moved by minus the lane z)',()=>{
  for(const travelZ of [250,10369,48000]) {
    const placed=laneRenderPosition({controlMode:'flight'},travelZ/4000,4000,travelZ,true);
    assert.equal(placed.worldZ,0,'the ship is drawn at z 0');
    assert.equal(placed.shiftZ,-laneOriginOf({laneFlight:true,z:travelZ}));
  }
});

// The death bug (owner 2026-12-05): a ship shot on the lane was hidden when its blast went off, but the blast was drawn at raw lane z.
test('impacts are drawn in the lane frame: a ship blast beside the hull at z 0 on the lane, unchanged outside it',()=>{
  const blast={id:7,layer:'destruction',targetId:'g',x:3,y:1,z:12000+400,detonateTick:9};
  const lane={pilots:[{id:'p',laneFlight:true,x:0,y:0,z:12000}],impacts:[blast],tick:5};
  const drawn=impactsInLaneFrame(lane,'p');
  assert.equal(drawn.impacts[0].z,400);
  assert.equal(drawn.impacts[0].x,3);
  assert.equal(blast.z,12400,'the snapshot itself is not changed');
  const space={pilots:[{id:'p',x:0,y:0,z:12000}],impacts:[blast]};
  assert.equal(impactsInLaneFrame(space,'p'),space);
});
