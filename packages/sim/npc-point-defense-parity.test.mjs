import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {advanceShots,rechargeNpcs} from './flight-combat.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {npcGroupsFor,groupStates} from './npc-weapon-groups.mjs';

// SIM-7 (code review 2026-12-01): an NPC point-defense group rolls the same intercept chance, and needs the same acquire time, as a
// player's turret; its group cooldowns run in simulated time even on ticks nothing asked for them.
const dt=1/30;
function missileTrial(hullId,tickOffset,speed){
  const world=createWorld();world.tick=tickOffset;
  addPilot(world,'p','Meridian','meridian-courier');
  Object.assign(world.pilots.get('p'),{x:0,y:9000,z:0,docked:false});
  const fit=fleetFits[hullId];
  const ship={id:'r1',kind:'patrol',hullId,name:'Target',x:0,y:9000,z:2000,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,aggressor:null,alertSeconds:0};
  crewShip(ship,'outlaw');commissionCaptain(ship,'pirate',undefined,'standard','epsilon');
  world.traffic.push(ship);
  const missile={id:++world.serial,ownerId:'p',weaponId:'dagkarMissile',primitive:'guided_projectile',kind:'missile',x:0,y:9000,z:ship.z-1400,
    yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed,launchSpeed:speed,range:4000,traveled:0,life:0,lockId:ship.id,impact:false,birthTick:world.tick};
  world.shots.push(missile);
  return {world,missile,ship};
}
function intercepted(hullId,tickOffset,speed){
  const {world,missile}=missileTrial(hullId,tickOffset,speed);
  for(let i=0;i<20/dt;i++){world.tick++;rechargeNpcs(world,dt);advanceShots(world,dt);}
  return missile.interceptHealth<=0;
}

test('an NPC point-defense group misses fast missiles at the player turret chance instead of always hitting',()=>{
  const group=npcGroupsFor('artemis').find(entry=>entry.arc==='pd');
  assert.ok(group.weapon.interceptChance<1,'the Artemis point-defense weapon carries the player interceptChance');
  let kills=0;const trials=40;
  for(let i=0;i<trials;i++)if(intercepted('artemis',i*7,500))kills++;
  assert.ok(kills>trials*.3 && kills<trials,'a fast missile gets through some of the time ('+kills+'/'+trials+')');
});

test('an NPC point-defense group waits the weapon acquire time before its first shot',()=>{
  const {world,ship}=missileTrial('artemis',0,250);
  const group=npcGroupsFor('artemis').find(entry=>entry.arc==='pd');
  assert.ok(group.weapon.acquireSeconds>0.3,'the laser turret acquires slowly');
  // The missile starts 1400 m out; the group's 1000 m range opens after about 1.6 s at 250 m/s. Fewer ticks than the acquire time
  // after that, no shot can have left.
  let firstShotTick=null;
  for(let i=0;i<20/dt && firstShotTick===null;i++){
    world.tick++;rechargeNpcs(world,dt);advanceShots(world,dt);
    if(world.shots.some(shot=>shot.ownerId===ship.id && shot.weaponId===group.weapon.id))firstShotTick=world.tick;
  }
  const rangeOpenTick=Math.ceil((1400-group.weapon.range)/250/dt);
  assert.ok(firstShotTick!==null,'the group fires');
  assert.ok(firstShotTick-rangeOpenTick>=Math.floor(group.weapon.acquireSeconds/dt)-1,'not before the acquire time (shot at tick '+firstShotTick+', range opens at '+rangeOpenTick+')');
});

test('NPC weapon-group cooldowns advance by the ticks that passed, not by one',()=>{
  const world=createWorld();
  const craft={id:'c',hullId:'artemis'};
  const groups=npcGroupsFor('artemis');
  groupStates(world,craft,groups,dt);
  for(const state of craft.npcGroups)state.cooldown=3;
  world.tick=1+90; // ninety ticks (three seconds) pass without anything asking for the groups
  groupStates(world,craft,groups,dt);
  for(const state of craft.npcGroups)assert.ok(state.cooldown<1e-6,'three seconds of simulated time cooled the group (left '+state.cooldown+')');
});
