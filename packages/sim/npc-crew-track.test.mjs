import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld} from './flight.mjs';
import {trainingResponse} from './flight-combat.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {crewHasContact} from './npc-crew-track.mjs';

const dt=1/30;
function fight(tier,hullId='starfury'){
  const w=createWorld('new_harbor'),fit=fleetFits[hullId];
  const ship={id:'observer',name:'Observer',kind:'raider',hullId,boardable:true,aggressor:'a',
    hull:fit.hull,maxHull:fit.hull,responseDelay:0,alertSeconds:60,
    x:0,y:9000,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0};
  commissionCaptain(ship,'pirate',undefined,tier,w.systemId);
  w.traffic=[ship];
  for(const id of ['a','b']){
    addPilot(w,id,id);
    Object.assign(w.pilots.get(id),{x:0,y:9000,z:600,vx:0,vy:0,vz:0,docked:false});
  }
  const step=()=>{w.tick++;trainingResponse(w,dt);};
  return {w,ship,step};
}

test('changing contacts clears tracking while fleet cooldowns keep running',()=>{
  const {ship,step}=fight('green','omega');
  step();
  for(const mount of ship.npcSecondaryMounts)mount.cooldown=1;
  ship.npcSecondaryLockTarget='a';
  ship.aggressor='b';
  step();
  assert.equal(ship.npcSecondaryLockTarget,null);
  assert.ok(ship.npcSecondaryMounts.every(m=>m.cooldown>0&&m.cooldown<1));
});

test('a stale mission order cannot fire through a ceasefire or a newly protected pilot',()=>{
  const {w,ship,step}=fight('standard','vorchan');
  ship.missionEntity=true;
  const target=w.pilots.get('a');
  w.sites.push({kind:'port',x:target.x,y:target.y,z:target.z,radius:100});
  step();
  assert.equal(w.shots.length,0);
  w.sites.pop();
  Object.assign(target,{missionEntity:true,missionCeased:true});
  step();
  assert.equal(w.shots.length,0);
  target.missionCeased=false;
  step();
  assert.ok(w.shots.some(s=>s.ownerId===ship.id));
});

test('commissioned crews reacquire contacts across all groups and keep the delay through reload',()=>{
  function elapsed(tier,save){
    const {w,ship,step}=fight(tier,'vorchan');
    step();
    assert.ok(w.shots.some(s=>s.ownerId===ship.id));
    w.shots.length=0;
    ship.aggressor='b';ship.responseDelay=0;
    for(const group of ship.npcGroups)group.cooldown=0;
    const start=w.tick;
    step();
    assert.equal(w.shots.length,0,'even ready independent turrets await identification');
    if(save)w.traffic[0]=JSON.parse(JSON.stringify(ship));
    while(w.tick-start<30&&!w.shots.length)step();
    assert.ok(w.shots.some(s=>s.ownerId===ship.id));
    return w.tick-start;
  }
  const green=elapsed('green',false);
  assert.equal(elapsed('green',true),green);
  assert.ok(elapsed('veteran',false)<green);
});

test('a boardable hull holds the main bank astern while turrets can fire without rotating the ship',()=>{
  const {w,ship,step}=fight('standard','vorchan');
  ship.yaw=Math.PI;
  for(let i=0;i<60;i++)step();
  assert.equal(ship.yaw,Math.PI);
  assert.ok(w.shots.some(s=>s.weaponId==='sentriParticle'));
  assert.ok(!w.shots.some(s=>s.weaponId===fleetFits.vorchan.weapon));
  ship.yaw=0;ship.capacitor=100;step();
  assert.ok(w.shots.some(s=>s.weaponId===fleetFits.vorchan.weapon));
});

test('crossing estimates change at crew cadence and lost contacts require another observation',()=>{
  function revise(tier){
    const {w,ship}=fight(tier),pilot=w.pilots.get('a');
    pilot.vx=100;
    assert.ok(crewHasContact(ship,pilot,1,dt));
    pilot.vx=-100;
    let tick=1;
    while(tick<30&&ship.npcTrack.vx===100)crewHasContact(ship,pilot,++tick,dt);
    assert.equal(ship.npcTrack.vx,-100);
    assert.equal(crewHasContact(ship,pilot,tick+2,dt),false);
    return tick;
  }
  assert.ok(revise('elite')<revise('green'));
});
