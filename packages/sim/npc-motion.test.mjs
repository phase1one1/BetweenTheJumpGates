import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {moveAlertTraffic} from './flight-traffic.mjs';
import {applyMissionEffect,findMissionEntities,moveMissionEntities} from './mission-scenarios.mjs';
import {npcLimits} from './npc-performance.mjs';

const dt=1/30;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const velocityGap=(a,b)=>Math.hypot(a.vx-b.vx,a.vy-b.vy,a.vz-b.vz);

function exerciseFighter(vx,vz){
  const world={tick:0,pilots:new Map(),traffic:[],ambientTraffic:[],raiders:[],sites:[],systemId:'test',fleetWaves:[]};
  const pilot={id:'p',account:{},x:0,y:0,z:1800,vx,vy:0,vz:0,hull:100};
  world.pilots.set(pilot.id,pilot);
  const fighter={id:'f',kind:'patrol',hullId:'starfury',captainTier:'standard',x:0,y:0,z:0,vx:0,vy:0,vz,
    yaw:vz<0?Math.PI:0,pitch:0,hull:100,maxHull:100,aggressor:pilot.id,alertSeconds:60};
  const limits=npcLimits(fighter);
  let closest=Infinity,earlyX=0;
  for(let tick=0;tick<30*20;tick++){
    const {vx,vy,vz,yaw,pitch}=fighter;
    assert.ok(moveAlertTraffic(world,fighter,dt));
    assert.ok(velocityGap(fighter,{vx,vy,vz})<=limits.accel*dt+1e-6);
    assert.ok(fighter.speed<=limits.speedLimit+1e-6);
    assert.ok(Math.abs(Math.atan2(Math.sin(fighter.yaw-yaw),Math.cos(fighter.yaw-yaw)))<=limits.yaw*dt+1e-6);
    assert.ok(Math.abs(fighter.pitch-pitch)<=limits.pitch*dt+1e-6);
    if(tick===0)earlyX=fighter.vx;
    closest=Math.min(closest,distance(pilot,fighter));
    world.tick++;
    pilot.x+=pilot.vx*dt;
  }
  return {earlyX,closest,passes:fighter.strafe.passes};
}

test('fighters anticipate a crossing contact and recover from a direct reversal within their drive limits',()=>{
  const crossing=exerciseFighter(100,0),reverse=exerciseFighter(0,-200);
  assert.ok(crossing.earlyX>0,'started cutting across before the target crossed the sight');
  assert.ok(crossing.passes>0&&reverse.passes>0,JSON.stringify({crossing,reverse}));
});

test('a 4.4 White Star closes from behind and keeps its moving slot between contacts',()=>{
  const definition=missionDefinitions.find(d=>d.id==='ch4-endgame');
  const region=createRegion(),world=region.get('sol');
  const run={id:'formation',stage:'active',title:definition.title,members:[{id:'p'}],groups:{},receipts:[],definitionSnapshot:definition};
  addPilot(world,'p','Escort');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:20000,y:20000,z:20000,docked:false,vx:220,vy:0,vz:0});
  const spawn=definition.nodes.grid.enter.find(effect=>effect.group==='alliance');
  applyMissionEffect(region,{},run,spawn,spawn.group);
  const [ship]=findMissionEntities(region,run,'alliance');
  Object.assign(ship,{x:pilot.x-1200,y:pilot.y,z:pilot.z});
  const limits=npcLimits(ship);
  for(let tick=0;tick<20*30;tick++){
    const {vx,vy,vz}=ship;
    pilot.x+=pilot.vx*dt;
    moveMissionEntities(region,run,dt);
    assert.ok(velocityGap(ship,{vx,vy,vz})<=limits.accel*dt+1e-6);
    assert.ok(ship.speed<=limits.speedLimit+1e-6);
  }
  assert.ok(distance(ship,pilot)<550,'caught up to the wing');
  assert.ok(velocityGap(ship,pilot)<5,'matches the pilot’s velocity while nearby');
  assert.ok(distance(ship,pilot)>80,'keeps a distinct slot');
});
