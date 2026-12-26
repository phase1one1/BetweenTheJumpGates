// Fixture for chapter5-battle-mechanics.test.mjs: the real 5.3 `raid` and 5.6 `line` nodes, started at their node with the staging fleet in space (as
// chapter4-battle.test.mjs does for 4.3). Same shape as fleet-battle-fixture.mjs `rig`, but the pilot is placed in the battle's own system.
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem,missionOrder} from './mission-system.mjs';
import {createFlightDriver} from './mission-flight-driver.mjs';
import {seedSimRandom} from './sim-random.mjs';

export const real=id=>missionDefinitions.find(d=>d.id===id);
// 5.6: starts at `line` with `approach`'s fleet, flagship and bombardment spawned first.
export function fallDefinition(){
  const def=structuredClone(real('ch5-fall'));def.requirements={};def.start='line';delete def.policyVersion;delete def.rewards.pool;delete def.rewards.poolFrom;
  def.nodes.line.enter=[...def.nodes.approach.enter,...def.nodes.line.enter];
  for(const id of ['muster','conduct','approach'])delete def.nodes[id];
  return def;
}
// 5.3: starts at `raid` with `convoy`'s freighter and Rangers spawned first.
export function raidDefinition(){
  const def=structuredClone(real('ch5-ragged-edge'));def.requirements={};def.start='raid';delete def.policyVersion;delete def.rewards.pool;delete def.rewards.poolFrom;
  def.nodes.raid.enter=[...def.nodes.convoy.enter,...def.nodes.raid.enter];
  for(const id of ['raids','zagros','witness','signal','back','button','convoy'])delete def.nodes[id];
  return def;
}
export function rig5(seed,def,{systemId,at,pilots=1,flags={}}){
  const region=createRegion();seedSimRandom(region,seed);region.missionOnline=new Set();
  const home=region.get('epsilon'),all=[];
  for(let n=0;n<pilots;n++){
    addPilot(home,'p'+n,'Pilot '+n);const p=home.pilots.get('p'+n);p.legalId='seat-'+n;Object.assign(p,{docked:true,portId:'station'});region.missionOnline.add(p.legalId);all.push(p);
  }
  const state=initializeMissionSystem(region,[def]);
  Object.assign(state.flags,flags);
  assert.ok(missionOrder(region,all[0],{action:'accept',missionId:def.id},[def]),region.missionGraph.notice);
  const run=state.runs.at(-1);
  if(pilots>1)run.members.push({id:all[1].legalId,name:'Wing'});
  const world=region.get(systemId);
  all.forEach((p,n)=>{
    home.pilots.delete(p.id);world.pilots.set(p.id,p);
    Object.assign(p,{hull:9000,maxHull:9000,shield:3000,maxShield:3000,docked:false,portId:undefined,x:at[0]+n*60,y:at[1],z:at[2],yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0});
  });
  return {region,state,run,world,all,p:all[0],def,driver:createFlightDriver(region,[def],all,{dt:1/30})};
}
const clamp=value=>Math.max(-1,Math.min(1,value));
// Flies to a point and stays with it, as a player who parks does: turns to it, never faster than the ship can stop, and matches its speed (`drift`, m/s).
export function park(pilot,goal,drift=0){
  const x=goal.x-pilot.x,y=goal.y-pilot.y,z=goal.z-pilot.z,far=Math.max(0,Math.hypot(x,y,z)-70),turn=Math.atan2(x,z)-pilot.yaw,yaw=Math.atan2(Math.sin(turn),Math.cos(turn)),pitch=Math.atan2(y,Math.hypot(x,z))-pilot.pitch;
  const cs=Math.cos(pilot.roll||0),sn=Math.sin(pilot.roll||0),speed=Math.hypot(pilot.vx,pilot.vy??0,pilot.vz),wanted=Math.min(260,Math.sqrt(2*20*far)*.7)+drift,off=Math.hypot(yaw,pitch);
  if(!far&&!drift)return {brake:true};
  return {turn:clamp(yaw*2.6*cs-pitch*3*sn),look:clamp(pitch*3*cs+yaw*2.6*sn),thrust:off<.35&&speed<wanted?1:0,brake:speed>wanted+8||off>.6&&speed>12};
}
