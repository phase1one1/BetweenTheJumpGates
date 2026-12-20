import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceBoarding,boardPirate,BOARDING_CHANNEL_MS,resolvePrizeDamage,restorePrizeRunners} from './boarding.mjs';
import {damageTypes,weapons} from './flight-content.mjs';
import {strikeNpcResponse} from './combat-strike.mjs';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {trafficSnapshot} from './flight-traffic.mjs';
import {definitions as catalog,newRegion,place,prepare} from './mission-autoplay-support.mjs';
import {generateMissionContracts} from './mission-contracts.mjs';
import {applyMissionEffect,stepWaves} from './mission-effects.mjs';
import {findMissionEntities} from './mission-scenarios.mjs';
import {advanceMissionSystem,missionOrder} from './mission-system.mjs';

const position=({x,y,z})=>[x,y,z];
const velocity=({vx,vy,vz})=>[vx,vy,vz];
const weapon=Object.values(weapons).find(w=>w.damage>0&&damageTypes[w.damageType]);

for(const {level,hz} of [{level:0,hz:30},{level:20,hz:60}]){
  test(`level ${level} contracts retain raider momentum and settle at ${hz} Hz`,()=>{
    const definition=generateMissionContracts('rank-test',2258,0).find(d=>d.id==='contract-intercept-station-0');
    const definitions=[...catalog,definition],region=newRegion(),{systemId,portId}=definition.contact,world=region.get(systemId);
    addPilot(world,'ace','Ace');
    const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';pilot.account.contractLevel=level;
    prepare(region,definition,pilot);
    place(region,pilot,systemId,{portId});
    assert.ok(missionOrder(region,pilot,{action:'accept',missionId:definition.id,offerRevision:region.missionGraph.worldRevision},definitions));
    const run=region.missionGraph.runs.at(-1);
    for(const wave of run.waves??[])wave.due=0;
    stepWaves(region,run);
    const [ship]=findMissionEntities(region,run,'toll-collectors');
    place(region,pilot,systemId,{position:[ship.x,ship.y,ship.z-2000]});
    Object.assign(pilot,{hull:99999,maxHull:99999,shield:99999,maxShield:99999});
    let seq=0;
    const step=dt=>{setInput(world,pilot.id,{seq:++seq});advanceMissionSystem(region,dt,definitions);tick(world,dt);};
    for(let i=0;i<300;i++)step(1/30);
    const origin=position(ship),incoming=velocity(ship),speed=ship.speed;
    assert.ok(speed>20,'the raider entered combat and built up speed');
    Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.30});
    strikeNpcResponse(world,pilot.id,ship,ship,{...weapon,damage:ship.maxHull*.13/damageTypes[weapon.damageType].hull},0,ship);
    assert.ok(ship.disabled&&ship.boardable);
    if(level===20)applyMissionEffect(region,region.missionGraph,run,{type:'ceaseFire',groups:['toll-collectors']},'test-cease-fire');
    assert.deepEqual(velocity(ship),incoming);
    let stopTime,previous=speed;
    for(let i=1;i<=8*hz;i++){
      step(1/hz);
      assert.ok(ship.speed<=previous+1e-8,'the coast slows monotonically');
      if(i===1){
        const delta=position(ship).map((component,axis)=>component-origin[axis]);
        assert.ok(delta.reduce((sum,component,axis)=>sum+component*incoming[axis],0)>0,'the first step follows the incoming vector');
        const row=trafficSnapshot(world).find(row=>row.id===ship.id);
        assert.deepEqual(position(row),position(ship));
        assert.ok(row.disabled&&row.boardable);
      }
      if(ship.speed===0){stopTime=i/hz;break;}
      previous=ship.speed;
    }
    assert.ok(stopTime>=5&&stopTime<=8,`level ${level} stopped after ${stopTime}s from ${speed}m/s`);
    assert.deepEqual(velocity(ship),[0,0,0]);
    const stopped=position(ship);
    for(let i=0;i<hz;i++)step(1/hz);
    assert.deepEqual(position(ship),stopped,'mission AI does not move a settled ship');
    if(level===0){
      Object.assign(pilot,{x:ship.x,y:ship.y,z:ship.z-65,speed:25});
      const order={action:'plunder',targetId:ship.id,attempt:1};
      boardPirate(world,pilot,order,1000);
      assert.equal(ship.boardingState,'disabled','the existing approach speed limit still applies');
      pilot.speed=0;world.randomPrize=()=>0;
      boardPirate(world,pilot,order,1000);
      advanceBoarding(world,undefined,1000+BOARDING_CHANNEL_MS);
      assert.equal(ship.boardingState,'plundered');
    }
  });
}

test('a restored moving prize settles, while an authored stationary prize and a destroyed hull stay put',()=>{
  const world=createWorld('new_harbor'),[target]=world.targets;
  const [restored]=restorePrizeRunners([target],[{...target,x:3000,y:3000,z:3000,disabled:true,hull:10,hp:10,vx:-8,vy:0,vz:0,speed:8}]);
  const derelict={...restored,id:'stationary-prize',x:4000,vx:0,speed:0},wreck={...restored,id:'destroyed',x:5000,destroyed:true,hull:0,hp:0};
  world.targets=[restored,derelict,wreck];
  tick(world,.5);
  assert.ok(restored.x<3000&&restored.speed>0&&restored.speed<8);
  for(let i=0;i<14;i++)tick(world,.5);
  assert.deepEqual(velocity(restored),[0,0,0]);
  assert.equal(derelict.x,4000);
  assert.equal(wreck.x,5000);
});

test('a disabled ambient patrol coasts off its route and holds where it stops',()=>{
  const world=createWorld('epsilon');
  for(let i=0;i<8;i++)tick(world,1/30);
  const patrol=world.ambientTraffic.find(ship=>ship.id==='epsilon-patrol'),before=patrol.hull;
  assert.ok(Math.hypot(...velocity(patrol))>0);
  patrol.hull=patrol.maxHull*.15;
  assert.ok(resolvePrizeDamage(world,patrol,before));
  const moving=position(patrol);
  tick(world,.5);
  assert.notDeepEqual(position(patrol),moving);
  for(let i=0;i<14;i++)tick(world,.5);
  assert.deepEqual(velocity(patrol),[0,0,0]);
  const stopped=position(patrol);
  tick(world,1);
  assert.deepEqual(position(patrol),stopped);
});

test('a disabled pilot coasts through a collision and regains helm after emergency repairs',()=>{
  const world=createWorld('new_harbor'),[target]=world.targets;
  addPilot(world,'pilot','Pilot');
  const pilot=world.pilots.get('pilot');
  Object.assign(target,{x:3200,y:3000,z:3000});
  Object.assign(pilot,{x:3130,y:3000,z:3000,vx:100,vy:0,vz:0,speed:100,hull:pilot.maxHull*.18});
  assert.ok(resolvePrizeDamage(world,pilot,pilot.maxHull));
  assert.equal(pilot.vx,100);
  setInput(world,pilot.id,{seq:1,thrust:1});
  tick(world,.7);
  assert.equal(pilot.lastCollision?.name,target.name);
  assert.ok(pilot.vx<0,'the collision deflects the disabled pilot');
  const afterCollision=pilot.x;
  tick(world,.2);
  assert.ok(pilot.x<afterCollision,'the drift follows the collision impulse');
  for(let i=0;i<14;i++)tick(world,.5);
  assert.deepEqual(velocity(pilot),[0,0,0]);
  assert.ok(pilot.disabled);
  pilot.disableSeconds=.25;
  setInput(world,pilot.id,{seq:2,thrust:1});
  tick(world,.25);
  assert.ok(!pilot.disabled&&pilot.speed>0);
});
