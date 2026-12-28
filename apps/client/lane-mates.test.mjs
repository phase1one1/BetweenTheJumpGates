// A friend in hyperspace on the screen (owner 2026-12-28): the lane marks, and the client's own prediction of the flight to them against the sim's.
import test from 'node:test';
import assert from 'node:assert/strict';
import {friendToFollow,laneMates} from './friend-chips.mjs';
import {createFlightMotion} from './flight-motion.mjs';
import {applyWingFlight} from '../../packages/sim/hyperspace-pull.mjs';

test('wingmates are placed in lane metres, and only a friend who left by this gate can be followed',()=>{
  const [mate]=laneMates({metresPerLu:4000,wing:[{id:'b',name:'Ivy',x:10,y:20,lu:1.5},{id:'c',lu:2}]});
  assert.deepEqual([mate.x,mate.y,mate.z,mate.laneContact],[10,20,6000,true]);
  assert.deepEqual(laneMates(null),[]);
  assert.equal(friendToFollow([{id:'a'},{id:'b',canFollow:true}]).id,'b');
  assert.equal(friendToFollow(undefined),undefined);
});

test('between two snapshots the drawn ship flies to the wingmate as the sim does',()=>{
  const lead={x:5000,y:0,z:9000,vx:0,vy:0,vz:0,yaw:0,pitch:0,order:1};
  const ship={x:0,y:0,z:8000,yaw:0,pitch:0,roll:0,vx:900,vy:0,vz:200,speed:920};
  const pilot={id:'p',...ship,laneFlight:true,jump:null,hull:100,loadoutId:'starfury',allocation:{engines:34,weapons:33,shields:33},input:{},maneuver:[0,0,0,0,0,0]};
  const motion=createFlightMotion();
  motion.ingest({tick:10,systemId:'epsilon',pilots:[pilot],traffic:[],targets:[],shots:[],hyper:{pull:{radiusM:150,cruiseMps:470,endM:50000,forced:false,cruiseMult:1},follow:{lead}}},'p',1000);
  const drawn=motion.frame(1200).local;
  // The client draws the moment the next snapshot will show, a tick or three past the clock.
  let best=Infinity;
  for(let i=0;i<9;i++){applyWingFlight(ship,lead,1/30);if(i>=5)best=Math.min(best,Math.hypot(drawn.x-ship.x,drawn.z-ship.z));}
  assert.ok(best<25,'drawn '+Math.round(drawn.x)+' '+Math.round(drawn.z)+' sim '+Math.round(ship.x)+' '+Math.round(ship.z));
});
