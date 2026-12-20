import assert from 'node:assert/strict';
import test from 'node:test';
import {weapons} from '../../packages/sim/flight-content.mjs';
import {addPilot,createWorld} from '../../packages/sim/flight.mjs';
import {createFlightMotion} from './flight-motion.mjs';
import {projectileLead} from './projectile-lead.mjs';
import {alreadyProjected,projectTargetToNow} from './target-projection.mjs';

const rapier=weapons.rapier;

test('projection advances the drawn pose by velocity times render lag and nothing else',()=>{
  const pose={x:10,y:-4,z:500,yaw:.3,pitch:0,roll:0,hull:80};
  const moved=projectTargetToNow(pose,[60,0,-30],200);
  assert.deepEqual([moved.x,moved.y,moved.z],[22,-4,494]);
  assert.equal(moved.yaw,.3);
  assert.equal(moved.hull,80);
  assert.equal(pose.x,10,'the source pose is not mutated');
});

test('projection is a no-op when the sample, lag or speed is unusable, or the contact is already projected',()=>{
  const pose={x:1,y:2,z:3};
  assert.equal(projectTargetToNow(pose,[NaN,0,0],200),pose);
  assert.equal(projectTargetToNow(pose,[1,2],200),pose);
  assert.equal(projectTargetToNow(pose,undefined,200),pose);
  assert.equal(projectTargetToNow(pose,[10,0,0],0),pose);
  assert.equal(projectTargetToNow(pose,[10,0,0],NaN),pose);
  assert.equal(projectTargetToNow(pose,[900,0,0],200),pose,'a rebase-speed sample is ignored');
  assert.equal(projectTargetToNow(pose,[10,0,0],200,{projected:true}),pose);
  assert.equal(projectTargetToNow(undefined,[10,0,0],200),undefined);
  // Lag is capped at the motion buffer ceiling.
  assert.equal(projectTargetToNow(pose,[100,0,0],5000).x,1+100*.35);
});

test('a pose flight-motion already advanced to the present is not advanced twice, for raiders and traffic alike',()=>{
  assert.equal(alreadyProjected({present:true}),true);
  assert.equal(alreadyProjected({kind:'raider'}),false,'the mark is on the drawn pose, not the kind of ship');
  assert.equal(alreadyProjected(undefined),false);
  const motion=createFlightMotion();
  const world=createWorld();addPilot(world,'me','Me');
  const own={...world.pilots.get('me'),ackSeq:0};
  const row=(id,kind,n)=>({id,kind,x:n*20,y:0,z:300,yaw:0,pitch:0});
  for(let n=0;n<6;n++)motion.ingest({tick:n*2,pilots:[own],traffic:[row('r','raider',n),row('f','freighter',n)],targets:[],shots:[]},'me',1000+n*66.7);
  const frame=motion.frame(1000+5*66.7+10);
  for(const id of ['r','f'])assert.equal(alreadyProjected(frame.remote('traffic',id)),true);
});

test('lead from the projected pose hits where the target really is; the stale pose misses by the lag error',()=>{
  const muzzle={x:0,y:0,z:0},pilot={vx:0,vy:0,vz:0};
  const velocity=[70,0,0],lagMs=250;
  const truth={x:0,y:0,z:800};
  // The ship is drawn 250 ms behind: 17.5 m back along its course.
  const drawn={x:truth.x-velocity[0]*lagMs/1000,y:0,z:800};
  const stale=projectileLead(muzzle,pilot,drawn,velocity,rapier);
  const fixed=projectileLead(muzzle,pilot,projectTargetToNow(drawn,velocity,lagMs),velocity,rapier);
  const intercept=lead=>{
    const time=lead.boreDistance/rapier.speed;
    return {x:truth.x+velocity[0]*time,y:truth.y,z:truth.z+velocity[2]*time};
  };
  const error=lead=>Math.hypot(lead.x-intercept(lead).x,lead.y-intercept(lead).y,lead.z-intercept(lead).z);
  assert.ok(error(fixed)<1e-6,'projected lead is exact against the true position');
  // The stale solution is displaced by about the 17.5 m lag error.
  assert.ok(error(stale)>15 && error(stale)<20,String(error(stale)));
});

test('the frame exposes how far behind remote ships are drawn, between 100 and 350 ms',()=>{
  const motion=createFlightMotion();
  const world=createWorld();addPilot(world,'me','Me');
  const own={...world.pilots.get('me'),ackSeq:0};
  const ship=(z)=>({id:'t1',x:0,y:0,z,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:60});
  for(let n=0;n<6;n++)motion.ingest({tick:n*2,pilots:[own],traffic:[ship(100+n*4)],targets:[],shots:[]},'me',1000+n*66.7);
  const lag=motion.frame(1000+5*66.7+10).renderLagMs;
  assert.ok(lag>=100 && lag<=350,String(lag));
});
