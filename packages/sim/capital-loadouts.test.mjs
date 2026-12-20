import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {advanceShots,rechargeNpcs,trainingResponse} from './flight-combat.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {crewShip} from './npc-pilots.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {npcGroupsFor} from './npc-weapon-groups.mjs';

const dt=1/30;
// Sustained damage per second against a player at standard crew (multiplier 1): main gun salvo, missile racks, non-pd groups.
const sustained=id=>{
  const fit=fleetFits[id],weapon=fleetWeapons[fit.weapon];
  const main=weapon.damage*(fit.salvoSize ?? 1)/weapon.cooldown;
  const rack=fit.secondaryRack ? fleetWeapons[fit.secondaryRack.weapon].damage*fit.secondaryRack.mounts.length/fit.secondaryRack.cooldown : 0;
  const groups=npcGroupsFor(id).filter(g=>g.arc!=='pd').reduce((sum,g)=>sum+g.weapon.damage*g.mounts.length/g.weapon.cooldown,0);
  return main+rack+groups;
};
// DPS of the capitals before the loadout pass (main gun salvo + missile rack, measured at the old stats).
const before={omega:19.25,gquan:17.78,sharlin:16.90,octurion:18.08};

function duel(hullId,z,yaw=Math.PI){
  const world=createWorld();
  addPilot(world,'p','Meridian','meridian-courier');
  const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:0,y:9000,z:0,docked:false});
  const fit=fleetFits[hullId];
  const ship={id:'r1',kind:'raider',hullId,name:'Raider',x:0,y:9000,z,yaw,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    aggressor:'p',alertSeconds:3600,responseDelay:0};
  crewShip(ship,'outlaw');
  commissionCaptain(ship,'pirate',undefined,'standard','epsilon');
  world.raiders.push(ship);
  return {world,pilot,ship};
}
function run(world,ship,seconds){
  const fired=new Map();
  for(let i=0;i<seconds/dt;i++){
    world.tick++;
    const known=new Set(world.shots.map(shot=>shot.id));
    rechargeNpcs(world,dt);trainingResponse(world,dt);
    for(const shot of world.shots)if(!known.has(shot.id) && shot.ownerId===ship.id)fired.set(shot.weaponId,(fired.get(shot.weaponId) ?? 0)+1);
    advanceShots(world,dt);
    world.pilots.get('p').shield=world.pilots.get('p').maxShield;
  }
  return fired;
}

test('every capital has point defence, and Sharlin has beams only',()=>{
  for(const id of Object.keys(before))assert.ok(npcGroupsFor(id).some(g=>g.arc==='pd'),id+' has a point-defence group');
  assert.equal(fleetFits.sharlin.secondaryRack,undefined,'Minbari use no guided missiles');
  const heavy=npcGroupsFor('sharlin').find(g=>g.arc==='forward');
  assert.ok(heavy && heavy.weapon.primitive==='beam','Sharlin has a forward heavy neutron beam group');
  for(const id of ['omega','gquan','octurion'])
    assert.ok(npcGroupsFor(id).some(g=>g.arc==='turret'),id+' has a flank gun group');
});

test('capital sustained DPS stays within 15 percent of the pre-loadout figure',()=>{
  for(const [id,old] of Object.entries(before)){
    const now=sustained(id);
    // owner 2026-11-29: Omega railguns. The Omega's hull railguns lift its sustained DPS to about 25 (+30% over 19.25).
    const cap=id==='omega' ? 1.32 : 1.16; // 1.32 x 19.25 = 25.4: main laser + capital rack + flank guns + railgun pair
    assert.ok(now<=old*cap,id+' DPS '+now.toFixed(2)+' vs '+old);
  }
  const omega=sustained('omega');
  assert.ok(omega>=19.25*1.2 && omega<=19.25*1.32,'Omega DPS '+omega.toFixed(2)+' is about +30% with its railguns');
});

test("a Dag'Kar launches exactly 8 missiles, then only its turrets fire",()=>{
  const {world,ship}=duel('dagkar',900);
  const fired=run(world,ship,60);
  assert.equal(fired.get('dagkarMissile'),8);
  assert.equal(ship.mainAmmo,0);
  const before=fired.get('sentriParticle') ?? 0;
  const later=run(world,ship,15);
  assert.equal(later.get('dagkarMissile') ?? 0,0,'no missile after the magazine is empty');
  assert.ok((later.get('sentriParticle') ?? 0)>=5,'turrets keep firing: '+before+' then '+(later.get('sentriParticle') ?? 0));
});

test("the Dag'Kar turrets stay silent while its magazine is not empty",()=>{
  const {world,ship}=duel('dagkar',900);
  const fired=run(world,ship,6);
  assert.ok(fired.get('dagkarMissile')>=1);
  assert.equal(fired.get('sentriParticle') ?? 0,0);
});

test('no fleet main gun is a guided missile without a magazine',()=>{
  for(const [id,fit] of Object.entries(fleetFits)){
    if(!fit.weapon || fleetWeapons[fit.weapon].primitive!=='guided_projectile')continue;
    assert.ok(Number.isInteger(fit.mainMagazine) && fit.mainMagazine>0,id+' fires a guided missile main gun without a mainMagazine');
  }
});
