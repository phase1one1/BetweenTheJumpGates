// 2.x "One missing person", the last leg, flown: the pilot comes out of the Procyon gate as a gate jump leaves a ship and flies the real
// controls to the dock marker. Straight at the marker the Corps cutter scans them; a wide way round it does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion,tickRegion} from './regional.mjs';
import {addPilot,setInput} from './flight.mjs';
import {initializeMissionSystem,missionOrder,advanceMissionSystem} from './mission-system.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {createBot} from './combat-bot.mjs';
import {arrivalPose} from './gate-run.mjs';
import {gateSlots,gateExitDistance,gateExitSpeed} from './jump-timing.mjs';
import {interactionPoint,interactionRadius} from './site-range.mjs';
import {attachMissionRewardAdapter} from '../../apps/server/mission-reward-adapter.mjs';
import {attachRewardLedger} from '../../apps/server/reward-ledger.mjs';

// `aside` (m): fly first to a point this far to one side of the cutter (negative: the other side), then to the dock.
function flyLastLeg(aside=0){
  const region=createRegion();attachMissionRewardAdapter(region);attachRewardLedger(region,Buffer.alloc(32,9));region.missionOnline=new Set(['seat']);
  addPilot(region.get('copper_exchange'),'p','Pilot');const pilot=region.get('copper_exchange').pilots.get('p');pilot.legalId='seat';
  const state=initializeMissionSystem(region,missionDefinitions);state.year=2259;state.resolved=['ch1-firing-line','ch1-mind-war','ch1-chrysalis'];
  const move=(systemId,fields)=>{for(const world of region.values())world.pilots.delete(pilot.id);region.get(systemId).pilots.set(pilot.id,pilot);Object.assign(pilot,fields);advanceMissionSystem(region,.05,missionDefinitions);};
  const dockAt=(systemId,portId)=>{const site=region.get(systemId).sites.find(row=>row.id===portId);move(systemId,{docked:true,portId,x:site.x,y:site.y,z:site.z});};
  dockAt('copper_exchange','copper_exchange-port');
  assert.ok(missionOrder(region,pilot,{action:'accept',missionId:'side-missing',offerRevision:state.worldRevision},missionDefinitions),state.notice);
  const run=state.runs.at(-1),choose=choiceId=>assert.ok(missionOrder(region,pilot,{action:'choose',runId:run.id,runRevision:run.revision,choiceId},missionDefinitions),state.notice);
  choose('fixer');dockAt('epsilon','station');choose('toTau CetiB');dockAt('wayfarer','wayfarer-port');choose('fled');
  assert.equal(run.node,'ferry');
  const world=region.get('farpoint_relay'),station=world.sites.find(row=>row.id==='farpoint_relay-port'),dock=interactionPoint(station);
  const pose=arrivalPose(world.gate,...gateSlots[0],1,gateExitDistance);
  move('farpoint_relay',{...pose,docked:false,portId:null,roll:0,speed:gateExitSpeed,vx:Math.sin(pose.yaw)*gateExitSpeed,vy:0,vz:Math.cos(pose.yaw)*gateExitSpeed});
  const [cutter]=findMissionEntities(region,run,'corps-cutter'),post={x:cutter.x,y:cutter.y,z:cutter.z};
  const reach=Math.hypot(dock.x-pose.x,dock.z-pose.z),side={x:-(dock.z-pose.z)/reach,z:(dock.x-pose.x)/reach};
  const way=aside?[{x:post.x+side.x*aside,y:post.y,z:post.z+side.z*aside},dock]:[dock];
  const bot=createBot(),heard=new Map(),dt=1/30;let seq=pilot.seq??0,time=0,leg=0,scanned=0;
  for(;time<60&&run.node==='ferry';time+=dt){
    const goal=way[leg],gap=Math.hypot(goal.x-pilot.x,goal.y-pilot.y,goal.z-pilot.z);
    if(leg<way.length-1&&gap<200){leg++;continue;}
    if(leg===way.length-1&&gap<=interactionRadius(station))break;
    setInput(world,pilot.id,{seq:++seq,...bot.step(pilot,{goal,dt}),thrust:1,brake:false});
    advanceMissionSystem(region,dt,missionDefinitions);tickRegion(region,dt);
    scanned=Math.max(scanned,run.scanProgress??0);
    for(const event of run.hailEvents??[])if(!heard.has(event.id))heard.set(event.id,{text:event.text,at:time});
  }
  return {run,time,scanned,heard:[...heard.values()]};
}
const at=(flight,words)=>flight.heard.filter(line=>words.test(line.text));

test('straight at the dock marker, the cutter scans the ship, and its call is heard as the ship comes out',()=>{
  const flight=flyLastLeg(),[call,...again]=at(flight,/heave to/),[warning]=at(flight,/scanning us/);
  assert.equal(flight.run.node,'ferryLost');
  assert.ok(call&&!again.length,'one call');
  assert.ok(call.at<.5,'called on arrival, not when the ring is already there');
  assert.ok(warning&&warning.at>call.at+1.5,'then Sera, with the ship still short of the scan');
  assert.ok(flight.time>warning.at+1.5);
});

test('a wide way round the cutter is not scanned, on either side, and Sera says when it is past',()=>{
  for(const aside of [900,-900]){
    const flight=flyLastLeg(aside);
    assert.equal(flight.run.node,'ferry','not caught, '+aside+' m aside');
    assert.equal(flight.scanned,0);
    assert.equal(at(flight,/scanning us/).length,0);
    assert.equal(at(flight,/stopped scanning/).length,1,'heard before the dock, '+aside+' m aside');
  }
});
