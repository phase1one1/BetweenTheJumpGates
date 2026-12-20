import test from 'node:test';
import assert from 'node:assert/strict';
import {strikeMuzzle} from './strike-presentation.mjs';
import {planetKillerFocus} from '../../packages/sim/vorlon-ships.mjs';
import {chapterFourMissions} from '../../content/missions/chapter4.mjs';
import bodies from '../../content/systems/system-bodies.json' with {type:'json'};

test('the Vorlon emitter follows its hull and stays outside the planet',()=>{
  const from=[0,0,-10000],body={x:0,y:0,z:0,radius:3800};
  const ship={hullId:'vorlon-planet-killer',x:0,y:0,z:-10000,yaw:0,pitch:0};
  assert.deepEqual(strikeMuzzle(from,[ship],body,planetKillerFocus[2]),[0,0,-10000+planetKillerFocus[2]]);
  const near=[0,0,-4000],nearShip={...ship,z:-4000};
  assert.ok(strikeMuzzle(near,[nearShip],body,planetKillerFocus[2])[2]<-3800);
  assert.equal(strikeMuzzle(from,[],body,planetKillerFocus[2]),from);
});

test('the Ventari strike has room to start at the scaled weapon focus',()=>{
  const mission=chapterFourMissions.find(mission=>mission.id==='ch4-apotheosis');
  const spawn=mission.nodes.burn.enter.find(effect=>effect.group==='pk');
  const body=bodies.systems.find(system=>system.id===spawn.systemId).bodies.find(body=>body.primary);
  const [x,y,z]=spawn.route.destination;
  const ship={hullId:spawn.ships[0].hullId,x,y,z,yaw:.5,pitch:-.2};
  const [mx,my,mz]=strikeMuzzle([x,y,z],[ship],body,planetKillerFocus[2]);
  assert.ok(Math.abs(Math.hypot(mx-x,my-y,mz-z)-planetKillerFocus[2])<1e-6);
  assert.ok(Math.hypot(mx-body.x,my-body.y,mz-body.z)>body.radius+body.clearance);
});
