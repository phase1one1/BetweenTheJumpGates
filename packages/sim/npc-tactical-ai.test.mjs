import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,tick} from './flight.mjs';
import {combatPursuitRange,moveAlertTraffic,npcTacticalPolicy,trafficWeapon} from './flight-traffic.mjs';
import npcTactics from '../../content/systems/npc-tactics.json' with {type:'json'};
import {fleetFits} from './faction-fleet.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';

function encounter({hullId='omega',range=7000,pilotPosition={x:18000,y:0,z:18000}}={}){
  const world=createWorld('new_harbor');
  addPilot(world,'target','Target');
  const pilot=world.pilots.get('target');Object.assign(pilot,pilotPosition);
  const craft={id:'hostile',name:'Hostile '+hullId,kind:'escort',hullId,maxHull:680,hull:680,
    x:pilot.x,y:pilot.y,z:pilot.z-range,aggressor:pilot.id,alertSeconds:15,responseDelay:0};
  world.ambientTraffic.push(craft);
  return {world,pilot,craft,weapon:trafficWeapon(craft)};
}

test('tactical configuration has bounded profiles and only maps known fleet hulls',()=>{
  assert.ok(npcTactics.disengageSeconds>0 && npcTactics.disengageSeconds<=30);
  assert.equal(npcTactics.hulls.gquan,'lineCapital');
  assert.notEqual(npcTactics.hulls['white-star'],'lineCapital');
  for(const [id,policy] of Object.entries(npcTactics.profiles)){
    assert.ok(policy.preferred>=0 && policy.preferred<=1,id);
    assert.ok(policy.minimum>=0 && policy.maximum>=policy.minimum,id);
    assert.ok(policy.band>0 && policy.band<=1 && policy.lateral>=0,id);
    assert.equal(policy.speed,undefined,id+' carries no speed: NPC speed comes from the ship (owner 2026-11-29)');
    assert.ok(policy.pursuit>=1 && policy.pursuit<=4,id);
  }
  for(const [hullId,profile] of Object.entries(npcTactics.hulls)){
    assert.ok(fleetFits[hullId],hullId);
    assert.ok(npcTactics.profiles[profile],`${hullId} references ${profile}`);
  }
});

test('line capitals close from beyond primary range into their fitted weapon band and hold standoff',()=>{
  const {world,pilot,craft,weapon}=encounter({range:7000});
  const policy=npcTacticalPolicy(craft,weapon),start=Math.hypot(craft.x-pilot.x,craft.y-pilot.y,craft.z-pilot.z);
  for(let i=0;i<2000;i++)moveAlertTraffic(world,craft,.1);
  const range=Math.hypot(craft.x-pilot.x,craft.y-pilot.y,craft.z-pilot.z);
  assert.ok(range<start-1000,`capital should aggressively close: ${start} -> ${range}`);
  assert.ok(range>=policy.inner-350 && range<=policy.outer+350,
    `capital should settle near its configured standoff (${policy.inner}-${policy.outer}), got ${range}`);
});

test('interceptors close more tightly than line capitals',()=>{
  const capital=encounter({range:1000}),fighter=encounter({hullId:'starfury',range:1000});
  const capitalPolicy=npcTacticalPolicy(capital.craft,capital.weapon),fighterPolicy=npcTacticalPolicy(fighter.craft,fighter.weapon);
  assert.ok(fighterPolicy.preferred<capitalPolicy.preferred,
    `fighter preferred range ${fighterPolicy.preferred} should be closer than capital ${capitalPolicy.preferred}`);
});

test('hostile pursuit survives the 15 second alert while the target remains in bounded local range',()=>{
  const {world,pilot,craft}=encounter({range:2400});
  for(let i=0;i<220;i++)moveAlertTraffic(world,craft,.1);
  assert.equal(craft.alertSeconds,0);
  assert.equal(craft.aggressor,pilot.id);
  assert.ok(craft.combatDisengageSeconds===0);
});

test('finite carrier fighters retain pursuit across the configured wing envelope, then disengage outside it',()=>{
  const {world,pilot,craft,weapon}=encounter({hullId:'starfury',range:4900});
  craft.launchedComplement=true;
  craft.alertSeconds=0;
  const range=combatPursuitRange(craft,weapon);
  assert.equal(range,npcTactics.defendingWingPursuitRange);
  for(let i=0;i<200;i++)moveAlertTraffic(world,craft,.1);
  assert.equal(craft.aggressor,pilot.id);
  craft.x=pilot.x;craft.y=pilot.y;craft.z=pilot.z-range-4000;// far enough that the fighter's own top speed (owner 2026-11-29: from the hull) cannot bring it back inside in 8 s
  for(let i=0;i<npcTactics.disengageSeconds*10+1;i++){
    pilot.x+=60;
    moveAlertTraffic(world,craft,.1);
  }
  assert.equal(craft.aggressor,null);
});

test('movement velocities match each deterministic position step',()=>{
  const a=encounter({range:5000}),b=encounter({range:5000});
  const trajectory=state=>{
    const positions=[];
    for(let i=0;i<300;i++){
      const before={x:state.craft.x,y:state.craft.y,z:state.craft.z};
      moveAlertTraffic(state.world,state.craft,1/10);
      assert.ok(Math.abs(state.craft.vx-(state.craft.x-before.x)*10)<1e-8);
      assert.ok(Math.abs(state.craft.vy-(state.craft.y-before.y)*10)<1e-8);
      assert.ok(Math.abs(state.craft.vz-(state.craft.z-before.z)*10)<1e-8);
      positions.push([state.craft.x,state.craft.y,state.craft.z]);
    }
    return positions;
  };
  assert.deepEqual(trajectory(a),trajectory(b));
});

test('flight tick preserves the swept position and velocity for hostile traffic',()=>{
  const world=createWorld('new_harbor');addPilot(world,'target','Target');
  const pilot=world.pilots.get('target');Object.assign(pilot,{x:12000,y:0,z:12000});
  const before={x:12000,y:0,z:7000},dt=.1;
  const craft={id:'omega-contact',name:'Omega contact',kind:'escort',hullId:'omega',maxHull:680,hull:680,
    ...before,from:{...before},to:{...before},progress:0,
    aggressor:pilot.id,alertSeconds:15,responseDelay:30};
  world.traffic.push(craft);
  for(const ship of [pilot,craft])assert.ok(Math.hypot(ship.x,ship.y,ship.z)<SYSTEM_RADIUS-9,'the sweep fixture starts clear of the chart boundary');
  tick(world,dt);
  assert.ok(Math.abs(craft.vx-(craft.x-before.x)/dt)<1e-8);
  assert.ok(Math.abs(craft.vy-(craft.y-before.y)/dt)<1e-8);
  assert.ok(Math.abs(craft.vz-(craft.z-before.z)/dt)<1e-8);
  const displacement=Math.hypot(craft.x-before.x,craft.y-before.y,craft.z-before.z);
  assert.ok(displacement>0&&displacement<9,'the pursuing ship moved through a single short sweep');
});

test('hostility disengages after a bounded out-of-range grace period',()=>{
  const {world,pilot,craft}=encounter({range:15000});
  craft.alertSeconds=0;
  for(let i=0;i<81;i++)moveAlertTraffic(world,craft,.1);
  assert.equal(craft.aggressor,null);
  assert.equal(craft.alertSeconds,0);
  assert.equal(craft.combatDisengageSeconds,0);
  assert.ok(world.pilots.has(pilot.id));
});

test('safe port proximity clears combat hostility before movement or fire can persist',()=>{
  const world=createWorld('new_harbor');
  addPilot(world,'target','Target');
  const pilot=world.pilots.get('target'),port=world.sites.find(site=>site.kind==='port');
  Object.assign(pilot,{x:port.x,y:port.y,z:port.z});
  const craft={id:'hostile',kind:'escort',hullId:'omega',x:port.x,y:port.y,z:port.z-1200,
    aggressor:pilot.id,alertSeconds:0,maxHull:680,hull:680};
  assert.equal(moveAlertTraffic(world,craft,.1),false);
  assert.equal(craft.aggressor,null);
});

test('disabled, docked and jumping targets clear stale pursuit',()=>{
  const cases=[{disabled:true},{docked:true},{jump:{destination:'epsilon',remaining:3}}];
  for(const state of cases){
    const {world,pilot,craft}=encounter({range:1800});
    Object.assign(pilot,state);
    assert.equal(moveAlertTraffic(world,craft,.1),false);
    assert.equal(craft.aggressor,null);
  }
});

test('warrant hunters keep their legacy movement and withdrawing ships stay with route control',()=>{
  const world=createWorld('new_harbor');addPilot(world,'target','Target');
  const pilot=world.pilots.get('target');
  for(const override of [{bountyContract:'warrant-1'},{withdrawal:'approach'}]){
    const craft={id:'override-'+Object.keys(override)[0],kind:'escort',hullId:'starfury',x:pilot.x,y:pilot.y,z:pilot.z-900,
      aggressor:pilot.id,alertSeconds:10,...override};
    const before=[craft.x,craft.y,craft.z];
    const moved=moveAlertTraffic(world,craft,.1);
    if(override.bountyContract){
      assert.equal(moved,true);
      assert.notDeepEqual([craft.x,craft.y,craft.z],before);
    } else {
      assert.equal(moved,false);
      assert.deepEqual([craft.x,craft.y,craft.z],before);
    }
  }
});
