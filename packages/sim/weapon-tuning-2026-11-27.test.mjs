import test from 'node:test';
import assert from 'node:assert/strict';
import {getFittingOutfit,weapons} from './flight-content.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {SYSTEM_RADIUS} from './outer-asteroids.mjs';
import {acceleratorRange,railgunRange,rateAccelerator,slugTravelLimit} from './accelerator-rating.mjs';
import {damageAtRange,launch} from './combat-strike.mjs';
import {createWorld} from './flight.mjs';
import {createDrone} from './flight-combat.mjs';
import {npcGroupsFor} from './npc-weapon-groups.mjs';
import {batteriesOf,stepStationFire} from './station-combat.mjs';

// Owner weapon tuning, 2026-11-27 (spec 7.3).
const gradeWeapon=id=>weapons[getFittingOutfit(id).weapon];

test('Cordon ranges are doubled in every grade',()=>{
  assert.deepEqual([weapons.minigunPointDefense.range,weapons.minigunPointDefense.fullRange],[420,240]);
  assert.deepEqual(['_r1','_r2','_r3','_u'].map(s=>gradeWeapon('defenseMinigun'+s).range),[476,504,532,640]);
});

test('Guardian ranges are about 22 percent longer in every grade',()=>{
  assert.deepEqual([weapons.laserPointDefense.range,weapons.laserPointDefense.fullRange],[490,270]);
  assert.deepEqual(['_r1','_r2','_r3','_u'].map(s=>gradeWeapon('defenseLaser'+s).range),[519,534,549,612]);
});

test('Tungsten railguns reach 11.25 km at full damage and retain their muzzle speeds',()=>{
  const rail=weapons.tungstenRail;
  assert.deepEqual([rail.range,rail.fullRange,rail.endDamage,rail.speed],[11250,11250,1,8625]);
  for(const suffix of ['_r1','_r2','_r3']){
    const grade=gradeWeapon('railgun'+suffix);
    assert.deepEqual([grade.range,grade.fullRange,grade.speed],[rail.range,rail.range,8625],suffix);
  }
  const unique=gradeWeapon('railgun_u');
  assert.deepEqual([unique.range,unique.fullRange,unique.speed],[rail.range,rail.range,9900]);
  assert.equal(gradeWeapon('railgun_e').range,rail.range);
  assert.ok(unique.speed/rail.speed>1.14 && unique.speed/rail.speed<1.16);
});

test('the coilgun keeps 5 km and Artemis and Omega rails extend their original reach',()=>{
  assert.equal(weapons.rail.range,acceleratorRange);
  assert.equal(weapons.rail.speed,6375);
  assert.equal(fleetWeapons.artemisRail.range,7500);
  assert.equal(fleetWeapons.artemisRail.speed,7690);
  for(const id of ['omega','omega-hybrid']){
    const {weapon}=npcGroupsFor(id).find(group=>group.id==='hull-railguns');
    assert.equal(weapon.range,4800);
    assert.equal(damageAtRange(weapon,weapon.range),weapon.damage);
  }
  assert.equal(rateAccelerator({damage:10,range:1440}).range,acceleratorRange);
});

test('a slug aimed outward is clamped to the rim, not to a shorter reach than the railgun has',()=>{
  const world=createWorld(),axis={x:0,y:0,z:1},rail=weapons.tungstenRail;
  const fire=z=>launch(world,{x:0,y:0,z},axis,'tungstenRail','pilot',rail.speed,rail.range);
  const start=SYSTEM_RADIUS-1000,rim=fire(start);
  assert.equal(fire(0).range,railgunRange);
  assert.equal(rim.range,slugTravelLimit({x:0,y:0,z:start},axis));
  assert.ok(rim.range<=1000);
});

test('laser reach extends after the same full-power and falloff knee points',()=>{
  for(const [laser,maximum,full,knee,atKnee,atLimit] of [
    [weapons.lumen,4500,360,1080,.38,.15],
    [gradeWeapon('laserHead_e'),5250,465,1150,.38,.28],
    [fleetWeapons.omegaLaser,7050,1880*.55,1880,.45,.1],
  ]){
    assert.deepEqual([laser.range,laser.fullRange,laser.falloffRange],[maximum,full,knee]);
    assert.equal(damageAtRange(laser,full),laser.damage);
    assert.ok(Math.abs(damageAtRange(laser,knee)-laser.damage*atKnee)<1e-9);
    assert.ok(Math.abs(damageAtRange(laser,maximum)-laser.damage*atLimit)<1e-9);
  }
  assert.equal(weapons.lance.range,4200);
  assert.equal(fleetWeapons.hybridSpinal.range,4950);
});

test('Babylon 5 fires its six laser batteries beyond its pulse batteries',()=>{
  const world=createWorld('epsilon'),station=world.sites.find(site=>site.id==='station');
  const lasers=batteriesOf('epsilon','station').filter(battery=>battery.weapon.includes('Laser'));
  assert.equal(lasers.length,6);
  for(const battery of lasers)assert.deepEqual([battery.range,battery.fullRange],[6150,3100]);
  const target=createDrone('target','Target',station.x,station.y,station.z+5000,10000,10);
  assert.equal(stepStationFire(world,{portId:'station'},[target],1/30),lasers.length);
  assert.deepEqual(new Set(world.shots.map(shot=>shot.weaponId)),new Set(lasers.map(laser=>laser.weapon)));
});

test('guided missiles retain full damage across their extended range',()=>{
  for(const [missile,maximum] of [
    [weapons.seeker,5320],[weapons.lightGuided,6118],[weapons.mediumGuided,8113],[weapons.heavyGuided,10640],
    [gradeWeapon('heavyLauncher_e'),14896],[weapons.laneMissile,4256],[fleetWeapons.dagkarMissile,6384],
    [fleetWeapons.capitalMissile,4788],[fleetWeapons.gridMissile,5320],
  ]){
    assert.equal(missile.range,maximum,missile.name);
    assert.equal(damageAtRange(missile,maximum),missile.damage,missile.name);
  }
});
