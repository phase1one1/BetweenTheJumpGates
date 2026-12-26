import test from 'node:test';
import assert from 'node:assert/strict';
import {cancelCourse,createRegion,joinRegion,plotCourse,regionalState,tickRegion} from './regional.mjs';
import {stampWorldWar} from './faction-war.mjs';
import {advanceClashes} from './fleet-ops.mjs';
import {addPilot,removePilot,setInput} from './flight.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import {inHyper} from './hyperspace.mjs';
import {battleIntercept,routeMusterActive,routeMusterSeconds,routeVisualContactRange} from './route-battle-state.mjs';
import {seedSimRandom} from './sim-random.mjs';
import {strikeContact} from './combat-strike.mjs';
import {fleetWeapons} from './fleet-roster.mjs';

function fixture({watched=false}={}){
  const region=createRegion();
  const world=region.get('zagros'),home=region.get('epsilon');
  region.missionGraph={year:2261,flags:{'canon.ancientsDeparted':true,'canon.earthLiberated':true},
    resolved:['ch4-into-the-fire'],runs:[]};
  joinRegion(region,'scout','Scout');
  for(const local of region.values()){
    local.shadowWar=false;
    stampWorldWar(local,2261,{'canon.ancientsDeparted':true,'canon.earthLiberated':true},false);
  }
  seedSimRandom(world,123);
  region.clock=()=>1000;
  const read=()=>regionalState(region,'scout').battleIntel;
  const step=(dt=.1)=>advanceClashes(world,dt,{});
  step();
  if(watched){
    addPilot(world,'watcher','Watcher');
    Object.assign(world.pilots.get('watcher'),{docked:false,x:world.gate.x,y:world.gate.y,z:world.gate.z});
    world.watchSeconds=12;
  }
  world.clash.timer=0;
  step();
  return {region,world,read,step};
}

test('postwar Zagros is reported from another system, can be joined and never discloses the pilot',()=>{
  const {region,world,read,step}=fixture();
  readyScout(region);
  assert.equal(world.clash.phase,'abstract');
  const {duration}=world.clash;
  assert.ok(duration>=120&&duration<=180);
  assert.equal(fixture().world.clash.duration,duration,'same report has a deterministic window');
  const snapshot=regionalState(region,'scout');
  assert.equal(snapshot.battleIntel.zagros.state,'reported');
  assert.ok(Object.keys(snapshot.battleIntel).length<=8);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot.battleIntel))<1400);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<65536);
  assert.equal(read().zagros.state,'reported');
  const report=read().zagros;
  assert.ok(report.etaSeconds>29);
  assert.equal(report.canIntercept,true);
  step(.01);
  assert.deepEqual(read().zagros,report,'steady for snapshots in the same time bin');
  const prior=world.traffic;
  world.traffic=[...prior,...Array.from({length:80},(_,i)=>({id:'busy-'+i,hull:10}))];
  assert.equal(read().zagros.state,'risk','a full system cannot take the advertised ships');
  world.traffic=prior;
  world.clash.elapsed=duration-29;
  assert.equal(read().zagros.state,'risk','the travel ETA exceeds the time left');

  world.clash.elapsed=duration-1;
  addPilot(world,'visitor','Visitor');
  const visitor=world.pilots.get('visitor');
  Object.assign(visitor,{docked:true,x:world.gate.x,y:world.gate.y,z:world.gate.z});
  step();
  assert.equal(world.clash.phase,'abstract','a docked pilot does not consume the contact');
  visitor.docked=false;
  step();
  assert.equal(world.clash.phase,'live');
  assert.equal(read().zagros.state,'active');
  assert.equal(read().zagros.secondsLeft,undefined);
  assert.ok(!JSON.stringify(read()).includes('visitor'));

  const {duration:combatDuration,waveIds}=world.clash;
  assert.equal(world.clash.elapsed,0);
  const watched=fixture({watched:true}).world.clash;
  assert.equal(watched.phase,'live');
  assert.equal(watched.row,world.clash.row);
  assert.equal(combatDuration,watched.duration+routeMusterSeconds,'a late arrival gets the ordinary combat duration plus muster');
  addPilot(world,'second','Second');
  Object.assign(world.pilots.get('second'),{docked:false,x:world.gate.x,y:world.gate.y,z:world.gate.z});
  step(2);
  visitor.docked=true;
  read();
  step(2);
  visitor.docked=false;
  step(2);
  assert.equal(world.clash.elapsed,6);
  assert.equal(world.clash.duration,combatDuration);
  assert.deepEqual(world.clash.waveIds,waveIds);
  world.clash.endedAt=world.clash.elapsed;
  assert.notEqual(read().zagros.state,'active');
});

test('unclaimed reports expire offscreen once and distinguish aftermath from a forecast',()=>{
  const {region,world,read,step}=fixture();
  world.clash.elapsed=world.clash.duration-1;
  assert.equal(read().zagros.state,'risk');
  step(1);
  assert.equal(world.clash.phase,'idle');
  assert.equal(world.clash.log.length,1);
  assert.equal(world.clash.log[0].reason,'abstract');
  assert.ok(!world.fleetWaves.some(wave=>wave.clashId!==undefined));
  assert.equal(read().zagros.state,'recent');
  addPilot(world,'late','Late');
  world.pilots.get('late').docked=false;
  step();
  assert.equal(world.clash.phase,'idle');
  assert.equal(world.clash.log.length,1);
  region.clock=()=>100000;
  assert.equal(read().zagros.state,'risk');
  world.dockingClosed=true;
  assert.equal(read().zagros,undefined);
  region.trainingReplay=true;
  assert.equal(read(),undefined);
});

test('a permit gates a report and the first in-system activation',()=>{
  const {region,world,read,step}=fixture();
  readyScout(region);
  world.permit='haven';
  assert.equal(read().zagros,undefined);
  const scout=region.get('epsilon').pilots.get('scout');
  scout.account.patrons={haven:true};
  assert.equal(read().zagros.state,'reported');
  addPilot(world,'visitor','Visitor');
  const visitor=world.pilots.get('visitor');
  Object.assign(visitor,{docked:false,x:world.gate.x,y:world.gate.y,z:world.gate.z});
  step();
  assert.equal(world.clash.phase,'abstract');
  visitor.account.patrons={haven:true};
  step();
  assert.equal(world.clash.phase,'live');
});

function readyScout(region){
  region.measureFocus=true;
  seedSimRandom(region,123);
  const home=region.get('epsilon'),pilot=home.pilots.get('scout');
  Object.assign(pilot,gatePoint(home.gate,0,0,-1250),{docked:false,portId:undefined,yaw:gateYaw(home.gate,0)});
  return {home,pilot};
}

const request={destination:'zagros',intercept:true};
const dt=1/30;
const flown=(region,limit,until)=>{
  let t=0;
  for(;t<limit&&!until();t+=dt)tickRegion(region,dt);
  assert.ok(until(),'condition reached within '+limit+' s');
  return t;
};
const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('a plotted intercept flies through hyperspace and closes in before regular combat',t=>{
  const {region,world,read}=fixture();
  const {home,pilot}=readyScout(region);
  const report=read().zagros;
  assert.equal(report.canIntercept,true);
  assert.equal(plotCourse(home,pilot.id,request),true);
  const {elapsed}=world.clash;
  const gateTime=flown(region,55,()=>inHyper(pilot));
  assert.ok(gateTime>4);
  assert.equal(world.clash.elapsed,elapsed);
  assert.equal(read().zagros.reserved,true);
  const travelTime=flown(region,190,()=>world.clash.phase==='live');
  assert.ok(travelTime>15);
  assert.equal(world.pilots.get(pilot.id),pilot);
  assert.ok(routeMusterActive(world));
  assert.ok(separation(pilot,world.clash.center)<=14000,'the ships are there from the edge of sight');
  const waves=world.fleetWaves.filter(wave=>world.clash.waveIds.includes(wave.id));
  assert.ok(waves.flatMap(wave=>wave.members).every(ship=>separation(pilot,ship)>=3000));
  const contact=read().zagros;
  assert.ok(contact.position);
  tickRegion(region,dt);
  assert.ok(regionalState(region,pilot.id).pilots.find(ship=>ship.id===pilot.id).interceptStage);
  const ships=waves.flatMap(wave=>wave.members);
  const assemblyDuration=world.clash.duration;
  const {elapsed:opening}=world.clash;
  flown(region,120,()=>!routeMusterActive(world));
  assert.ok(ships.some(ship=>ship.npcTarget),'the two sides are already fighting');
  assert.ok(world.clash.elapsed-opening<routeMusterSeconds,'the battle waits for the pilot on the way');
  assert.ok(ships.every(ship=>!ship.destroyed&&!ship.disabled),'and nobody was lost before he came');
  assert.ok(ships.some(ship=>separation(pilot,ship)<=routeVisualContactRange+10),'plotted approach brings the pilot into close visual range');
  assert.equal(routeMusterActive(world),false);
  assert.ok(world.clash.duration<assemblyDuration&&world.clash.duration-world.clash.elapsed>=90,'an ordinary combat window is left');
  tickRegion(region,dt);
  assert.ok(!battleIntercept(pilot)?.helm,'released helm does not turn back to the pending stand-off');
  t.diagnostic('Planned '+report.etaSeconds+' s. Reached contact in '+(gateTime+travelTime).toFixed(1)+' s and opened combat '+world.clash.elapsed.toFixed(1)+' s later.');
});

test('a second pilot shares first contact and a stalled, cancelled or disconnected scout stops holding it',()=>{
  for(const release of ['stalled','cancelled','disconnect']){
    const {region,world,read}=fixture();
    const {home,pilot}=readyScout(region);
    addPilot(world,'observer','Docked observer');
    if(release==='stalled'){
      pilot.docked=true;
      world.clash.duration=180;
    }
    assert.equal(plotCourse(home,pilot.id,request),true);
    const {elapsed}=world.clash;
    tickRegion(region,dt);
    assert.equal(world.clash.elapsed,elapsed);
    if(release==='cancelled')assert.equal(cancelCourse(home,pilot.id),true);
    if(release==='disconnect')removePilot(home,pilot.id);
    flown(region,26,()=>world.clash.elapsed>elapsed);
    if(release!=='disconnect')assert.equal(read().zagros.reserved,undefined);
  }

  const {region,world,read}=fixture();
  const {home,pilot}=readyScout(region);
  assert.equal(plotCourse(home,pilot.id,request),true);
  addPilot(world,'wing','Wing');
  const wing=world.pilots.get('wing');
  Object.assign(wing,gatePoint(world.gate,0,0,-460),{docked:false,portId:undefined,yaw:gateYaw(world.gate,Math.PI)});
  const local=()=>regionalState(region,wing.id).battleIntel.zagros;
  assert.equal(local().reserved,undefined);
  flown(region,2,()=>world.clash.phase==='live');
  assert.equal(read().zagros.reserved,undefined);
  const {waveIds}=world.clash;
  const [target]=world.fleetWaves.find(wave=>wave.id===waveIds[0]).members;
  const damage=.18*(target.maxHull+target.maxArmor+target.maxShield);
  strikeContact(world,target,wing.id,{...fleetWeapons.furyPulse,damage},0,{},target,wing.account,wing.legalId);
  tickRegion(region,dt);
  assert.equal(routeMusterActive(world),false,'an attack ends muster on the next sim step');
  assert.deepEqual(world.clash.waveIds,waveIds);
});

test('a battle opened by a pilot who then leaves still waits for the one coming through the gate',()=>{
  const {region,world}=fixture();
  const {home,pilot}=readyScout(region);
  assert.equal(plotCourse(home,pilot.id,request),true);
  addPilot(world,'wing','Wing');
  const wing=world.pilots.get('wing'),{count}=world.clash;
  Object.assign(wing,gatePoint(world.gate,0,0,-460),{docked:false,portId:undefined,yaw:gateYaw(world.gate,Math.PI)});
  flown(region,5,()=>world.clash.phase==='live');
  assert.ok(routeMusterActive(world));
  removePilot(world,wing.id);
  flown(region,40,()=>world.clash.phase==='abstract');
  assert.equal(world.clash.count,count,'the same battle');
  assert.ok(!world.fleetWaves.some(wave=>wave.clashId===count));
  flown(region,190,()=>world.pilots.get(pilot.id)===pilot&&world.clash.phase==='live');
  assert.equal(world.clash.count,count);
  assert.equal(regionalState(region,pilot.id).battleIntel.zagros.state,'active');
});

test('manual steering ends the autopilot of a local approach and keeps its reservation',()=>{
  const {region,world}=fixture();
  region.measureFocus=true;
  addPilot(world,'wing','Wing');
  const wing=world.pilots.get('wing');
  Object.assign(wing,gatePoint(world.gate,0,0,-460),{docked:false,portId:undefined});
  // Existing positioned reports open from a real route shoulder.
  const center=gatePoint(world.gate,0,0,-6500);
  world.clash.center=center;
  assert.equal(plotCourse(world,wing.id,request),true);
  tickRegion(region,dt);
  assert.ok(regionalState(region,wing.id).pilots.find(ship=>ship.id===wing.id).interceptStage);
  for(let i=0;i<10;i++)tickRegion(region,dt);
  setInput(world,wing.id,{seq:1,turn:.35});
  tickRegion(region,dt);
  const view=regionalState(region,wing.id);
  assert.equal(view.pilots.find(ship=>ship.id===wing.id).interceptStage,undefined);
  assert.equal(view.battleIntel.zagros.reserved,true);
});

test('local helm flies an outer Selari bearing from the gate approach',t=>{
  const region=createRegion(),world=region.get('selari_crossing');
  region.measureFocus=true;
  seedSimRandom(region,123);
  advanceClashes(world,0,{});
  world.clash.timer=0;
  advanceClashes(world,0,{});
  assert.equal(world.clash.phase,'abstract');
  Object.assign(world.clash,{center:{x:9076.327,y:696.231,z:-21867.72},duration:180});
  world.frontierClock=-500;
  addPilot(world,'scout','Scout');
  const pilot=world.pilots.get('scout');
  Object.assign(pilot,gatePoint(world.gate,0,170,-1850),{docked:false,portId:undefined,yaw:0,speed:0});
  const initial=separation(pilot,world.clash.center);
  assert.equal(plotCourse(world,pilot.id,{destination:world.systemId,intercept:true}),true);
  const elapsed=world.clash.elapsed;
  let seconds=0,seq=0;
  for(;seconds<160&&world.clash.phase==='abstract';seconds+=dt){
    // The chart sends assisted modal braking until the first stage snapshot.
    setInput(world,pilot.id,{seq:++seq,brake:seconds<.15});
    tickRegion(region,dt);
    if(world.clash.phase==='abstract'){
      assert.equal(world.clash.elapsed,elapsed);
      assert.ok(battleIntercept(pilot));
    }
  }
  assert.equal(world.clash.phase,'live');
  assert.ok(separation(pilot,world.clash.center)<=14000);
  assert.ok(routeMusterActive(world));
  for(;seconds<200&&routeMusterActive(world);seconds+=dt)tickRegion(region,dt);
  assert.ok(separation(pilot,world.clash.center)<=4000);
  t.diagnostic('Reached the contact from '+(initial/1000).toFixed(2)+' km in '+seconds.toFixed(1)+' s.');
});
