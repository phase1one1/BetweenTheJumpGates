import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {advanceShots,rechargeNpcs,trainingResponse} from './flight-combat.mjs';
import {moveAlertTraffic,usableWeaponRange,usableWeapons,trafficWeapon} from './flight-traffic.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';

const dt=1/30;
function ship(hullId,z=2500){
  const world=createWorld();
  addPilot(world,'p','Meridian','meridian-courier');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:0,y:9000,z:0,docked:false});
  const fit=fleetFits[hullId];
  const craft={id:'r1',kind:'raider',hullId,name:'Raider',x:0,y:9000,z,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    aggressor:'p',alertSeconds:3600,responseDelay:0};
  crewShip(craft,'outlaw');
  commissionCaptain(craft,'pirate',undefined,'standard','epsilon');
  world.raiders.push(craft);
  return {world,pilot,craft};
}

test("usableWeaponRange: a full Dag'Kar reaches missile range, an empty one only its turrets",()=>{
  const {craft}=ship('dagkar');
  assert.equal(usableWeaponRange(craft),fleetWeapons.dagkarMissile.range);
  craft.mainAmmo=0;
  assert.equal(usableWeaponRange(craft),1100,'turret range once the magazine is empty');
  assert.equal(usableWeapons(craft).length,1);
});

test('usableWeaponRange: a loadout group out of ammunition no longer counts',()=>{
  const {craft}=ship('hyperion');
  const full=usableWeapons(craft).length;
  craft.npcGroups=[{cooldown:0,ammo:0},{cooldown:0,ammo:null}];
  assert.equal(usableWeapons(craft).length,full-1,'the empty missile pair drops out; point defence never counts');
  assert.ok(usableWeaponRange(craft)>0);
});

test('usableWeaponRange: an empty capital rack drops out and the main gun stays',()=>{
  const {craft}=ship('omega');
  const rack=fleetWeapons[fleetFits.omega.secondaryRack.weapon];
  assert.ok(usableWeapons(craft).includes(rack));
  craft.npcSecondaryAmmo=0;
  assert.ok(!usableWeapons(craft).includes(rack));
  assert.equal(usableWeaponRange(craft),Math.max(...usableWeapons(craft).map(w=>w.range)));
  assert.ok(usableWeapons(craft).includes(trafficWeapon(craft)));
});

test("an empty Dag'Kar closes inside 1.1 km of the pilot, a full one holds missile standoff",()=>{
  const full=ship('dagkar',3600);
  const empty=ship('dagkar',3600);
  empty.craft.mainAmmo=0;
  for(const {world,craft} of [full,empty])for(let i=0;i<90*30;i++){
    world.tick++;
    moveAlertTraffic(world,craft,dt);
  }
  const distance=({craft,pilot})=>Math.hypot(craft.x-pilot.x,craft.y-pilot.y,craft.z-pilot.z);
  assert.ok(distance(empty)<1100,'empty magazine: inside turret range, got '+distance(empty).toFixed(0));
  assert.ok(distance(full)>1500,'full magazine: still standing off at missile range, got '+distance(full).toFixed(0));
});

test("a Dag'Kar fires its missiles, then closes in and uses its turrets",()=>{
  const {world,pilot,craft}=ship('dagkar',3000);
  let missiles=0,turretShots=0,closedAt=null;
  for(let i=0;i<150*30;i++){
    world.tick++;
    const known=new Set(world.shots.map(shot=>shot.id));
    rechargeNpcs(world,dt);trainingResponse(world,dt);moveAlertTraffic(world,craft,dt);
    for(const shot of world.shots)if(!known.has(shot.id) && shot.ownerId===craft.id){
      if(shot.weaponId==='dagkarMissile')missiles++;else turretShots++;
    }
    advanceShots(world,dt);
    pilot.shield=pilot.maxShield;pilot.hull=pilot.maxHull;
    if(closedAt===null && craft.mainAmmo===0 && Math.hypot(craft.x-pilot.x,craft.y-pilot.y,craft.z-pilot.z)<1100)closedAt=i/30;
  }
  assert.equal(missiles,8);
  assert.ok(closedAt!==null,'it closed inside 1.1 km after the magazine emptied');
  assert.ok(turretShots>0,'the turrets fired');
});
