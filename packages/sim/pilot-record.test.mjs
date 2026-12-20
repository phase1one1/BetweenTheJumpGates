import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,removePilot,snapshot,tick} from './flight.mjs';
import {advanceShots,fireMount,trainingResponse} from './flight-combat.mjs';
import {combatRecord} from './pilot-record.mjs';

function encounter(loadout='meridian-courier') {
  const world=createWorld('new_harbor');
  addPilot(world,'gunner','Gunner',loadout);
  addPilot(world,'wing','Wing');
  const [gunner,wing]=world.pilots.values();
  for (const pilot of [gunner,wing]) Object.assign(pilot,{x:3100,y:100,z:3000});
  const enemy=world.targets[0];
  Object.assign(enemy,{x:3100,y:100,z:3180,shield:0,armor:0,hull:1,hp:1});
  return {world,gunner,wing,enemy};
}

test('rank boundaries use confirmed hostile kills and old saves retain the latest provable duel',()=>{
  assert.equal(combatRecord(undefined).rank,'Unrated');
  assert.equal(combatRecord({lastDuel:{won:false}}).duelLosses,1);
  assert.equal(combatRecord({lastDuel:{won:true}}).duelWins,1);
  for(const [kills,rank,nextAt] of [[0,'Unrated',1],[1,'Rookie',5],[4,'Rookie',5],[5,'Veteran',15],[15,'Ace',40],[40,'Elite',null]]){
    const record=combatRecord({combatRecord:{kills,civilianKills:80,duelWins:30}});
    assert.equal(record.rank,rank);assert.equal(record.nextAt,nextAt);
  }
});

test('two pilots firing on a named champion only credit the lethal hit; disabling does not promote',()=>{
  const {world,gunner,wing,enemy}=encounter();
  Object.assign(enemy,{hull:20,hp:20,maxHull:300});
  fireMount(world,gunner,'primary',.1);
  assert.ok(enemy.disabled && enemy.hull>0);
  assert.equal(combatRecord(gunner.account).kills,0);
  fireMount(world,wing,'primary',.1);
  gunner.energyCooldown=0;fireMount(world,gunner,'primary',.1);
  assert.equal(enemy.hull,0);
  assert.equal(combatRecord(wing.account).kills,1);
  assert.equal(combatRecord(gunner.account).kills,0);
});

test('armed neutral retaliation, transports and the protected tender cannot award combat rank',()=>{
  for(const kind of ['escort','freighter','tender']){
    const {world,enemy,gunner}=encounter();
    delete enemy.championKey;
    Object.assign(enemy,{kind,aggressor:gunner.id,alertSeconds:12,defendingWing:[gunner.id],faction:'centauri'});
    fireMount(world,gunner,'primary',.1);
    assert.equal(enemy.hull,0);
    assert.equal(combatRecord(gunner.account).civilianKills,1);
    assert.equal(combatRecord(gunner.account).kills,0);
  }
});

test('an opposing navy ship answering this pilot’s provocation gives no combat XP',()=>{
  const {world,enemy,gunner}=encounter();world.systemId='kar_desh_belt';delete enemy.championKey;
  Object.assign(enemy,{kind:'escort',fleetFaction:'centauri',provokedBy:gunner.id,aggressor:gunner.id,captainTier:'standard'});
  fireMount(world,gunner,'primary',.1);
  assert.equal(enemy.hull,0);assert.equal(combatRecord(gunner.account).kills,0);
  assert.equal(gunner.account.training?.xp??0,0);
});

test('real hostile formations and raiders count; training drones do not',()=>{
  for(const [attributes,system,count] of [
    [{kind:'escort',fleetFaction:'centauri'},'kar_desh_belt',1],
    [{kind:'escort',fleetFaction:'centauri'},'epsilon',0],
    [{kind:'raider'},'new_harbor',1],[{escortRaider:true},'epsilon',1],
    [{kind:'raider',trainingDrone:true},'new_harbor',0],
  ]){
    const {world,gunner,enemy}=encounter();
    world.systemId=system;delete enemy.championKey;Object.assign(enemy,attributes);
    fireMount(world,gunner,'primary',.1);
    assert.equal(enemy.hull,0);assert.equal(combatRecord(gunner.account).kills,count);
    if(attributes.trainingDrone)assert.equal(combatRecord(gunner.account).civilianKills,0);
  }
});

test('credited hostile kills award tier XP, while neutral and training drones do not',()=>{
  for(const [tier,kind,drone,xp] of [['green','raider',false,5],['standard','raider',false,10],['veteran','raider',false,15],['champion','raider',false,15],['standard','escort',false,0],['standard','raider',true,0]]){
    const {world,gunner,enemy}=encounter();delete enemy.championKey;
    Object.assign(enemy,{kind,captainTier:tier,trainingDrone:drone,faction:'centauri'});
    fireMount(world,gunner,'primary',.1);
    assert.equal(enemy.hull,0);assert.equal(gunner.account.training?.xp??0,xp);
  }
});

test('guided missiles and kinetic rounds credit the firing pilot after leaving the system',()=>{
  for(const fit of ['meridian-courier','kestrel-interceptor']){
    const {world,gunner,wing,enemy}=encounter(fit);
    for(let i=0;i<60 && !world.shots.length;i++)fireMount(world,gunner,'secondary',1/30);
    assert.equal(world.shots.length,1);
    assert.ok(!('shooterAccount' in snapshot(world).shots[0]));
    removePilot(world,gunner.id);
    for(let i=0;i<100 && world.shots.length;i++)advanceShots(world,1/30);
    assert.equal(enemy.hull,0);
    assert.equal(combatRecord(gunner.account).kills,1);
    assert.equal(combatRecord(wing.account).kills,0);
  }
});

test('a delayed raider kill reduces only local heat and records the firing pilot even after departure',()=>{
  const {world,gunner,wing,enemy}=encounter();
  gunner.account.localHeat={new_harbor:2,epsilon:3};
  delete enemy.championKey;enemy.kind='raider';
  fireMount(world,gunner,'secondary',.1);
  removePilot(world,gunner.id);
  for(let i=0;i<100 && world.shots.length;i++)advanceShots(world,1/30);
  assert.equal(enemy.hull,0);
  assert.deepEqual(gunner.account.localHeat,{new_harbor:1,epsilon:3});
  assert.deepEqual(gunner.account.combatRecord.localService,{new_harbor:1});
  assert.equal(wing.account.combatRecord?.localService,undefined);
});

test('ramming an enemy scores one victory while an enemy hitting a stationary pilot scores none',()=>{
  for(const stationary of [false,true]){
    const {world,gunner,wing,enemy}=encounter();
    removePilot(world,wing.id);world.targets=[];
    Object.assign(gunner,{flightAssist:false,vz:stationary?0:130});
    const from={x:gunner.x,y:gunner.y,z:gunner.z+36};
    const to={...from,z:from.z-(stationary?1500:0)};
    world.traffic.push(Object.assign(enemy,from,{kind:'raider',from,to,progress:0}));
    tick(world,.55);
    assert.equal(enemy.hull,0);
    assert.equal(combatRecord(gunner.account).kills,stationary?0:1);
  }
});

test('NPC crossfire can finish a hostile with two pilots present without crediting either observer',()=>{
  for(const hullId of ['omega','starfury']){
    const {world,gunner,wing,enemy}=encounter();
    world.targets=[];world.traffic.push(enemy);delete enemy.championKey;
    Object.assign(enemy,{kind:'raider'});
    const patrol={id:'patrol',name:'Patrol',kind:'patrol',hullId,x:enemy.x,y:enemy.y,z:enemy.z-450,
      yaw:0,pitch:0,npcTarget:enemy.id,responseDelay:0};
    world.traffic.push(patrol);
    trainingResponse(world,1/30);
    for(let i=0;i<100 && world.shots.length;i++)advanceShots(world,1/30);
    assert.equal(enemy.hull,0);
    assert.ok(world.impacts.some(hit=>hit.layer==='destruction' && hit.ownerId===patrol.id));
    for(const pilot of [gunner,wing])assert.equal(combatRecord(pilot.account).kills,0);
  }
});
