import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {applyMissionEffect,findMissionEntities} from './mission-scenarios.mjs';
import {applyHit,createDrone,detonateShip,rechargeNpcs} from './flight-combat.mjs';
import {enqueueShipBlast} from './ship-blast.mjs';
import {fleetFits,fleetWeapons} from './fleet-roster.mjs';
import {rechargeNpcShields} from './npc-shields.mjs';

function sanctuary(){
  const definition=missionDefinitions.find(d=>d.id==='ch2-twilight');
  const spawn=definition.nodes.sanctuaryBattle.enter.find(e=>e.group==='narn-cruiser');
  const region=createRegion(),world=region.get(spawn.systemId);
  const run={id:'rescue',node:'sanctuaryBattle',definitionSnapshot:definition,stage:'active',members:[],groups:{},receipts:[]};
  applyMissionEffect(region,{},run,spawn,'cruiser');
  const [ship]=findMissionEntities(region,run,spawn.group);
  return {world,ship};
}

test('the Sanctuary cruiser gets a slow shield refill only after a quiet interval',()=>{
  const {world,ship}=sanctuary();
  assert.ok(ship.maxShield>fleetFits[ship.hullId].shield,'uses the elite crew shield pool');
  const full=ship.maxShield;
  applyHit(ship,fleetWeapons.omegaLaser,0,null,{world,attackerId:'enemy'});
  const struck=ship.shield;
  assert.ok(struck<full);
  rechargeNpcs(world,9.75);
  assert.equal(ship.shield,struck);
  // Deflected pilot fire on a protected ward cannot postpone recovery.
  addPilot(world,'escort','Escort');
  applyHit(ship,fleetWeapons.omegaLaser,0,null,{world,attackerId:'escort'});
  rechargeNpcs(world,1.25);
  assert.ok(Math.abs(ship.shield-struck-full*.01)<1e-6,'only the second after the delay counts');
  rechargeNpcs(world,120);
  assert.equal(ship.shield,full);
  assert.equal(ship.maxShield,full);
});

test('regular traffic, ambient ships, raiders, active fleets and drones recharge outside missions',()=>{
  const ships=Array.from({length:5},(_,i)=>createDrone('npc-'+i,'Contact',0,0,0,100,10));
  const [traffic,ambient,raider,navy,drone]=ships;
  const world={traffic:[traffic],ambientTraffic:[ambient],raiders:[raider],
    fleetWaves:[{standing:true,members:[navy]}],targets:[drone]};
  for(const ship of ships)ship.shield=0;
  rechargeNpcs(world,11);
  for(const ship of ships)assert.ok(ship.shield>0&&ship.shield<ship.maxShield,ship.id);
  assert.equal(new Set(ships.map(ship=>ship.shield)).size,1);
});

test('a hit through depleted shields restarts the delay and cannot repair armor or hull',()=>{
  const ship=createDrone('target','Target',0,0,0,100,10);
  const world={traffic:[],targets:[ship]};
  ship.shield=0;ship.armor=1;
  rechargeNpcs(world,9);
  applyHit(ship,fleetWeapons.omegaLaser,0);
  const {hull,armor}=ship;
  assert.ok(hull<ship.maxHull&&armor===0);
  rechargeNpcs(world,10);
  assert.equal(ship.shield,0);
  rechargeNpcs(world,5);
  assert.ok(ship.shield>0);
  assert.deepEqual([ship.hull,ship.armor],[hull,armor]);
});

test('ship blast damage does not substitute the shorter pilot delay',()=>{
  const {world,ship}=sanctuary();
  const event=enqueueShipBlast(world,{kind:'escort',id:'wreck',name:'Wreck',hullId:'frazi',x:ship.x,y:ship.y,z:ship.z});
  detonateShip(world,event);
  const damaged=ship.shield;
  assert.ok(damaged<ship.maxShield);
  rechargeNpcs(world,9);
  assert.equal(ship.shield,damaged);
  rechargeNpcs(world,2);
  assert.ok(ship.shield>damaged);
});

test('legacy partial pools wait, longer suppression survives a hit, and inactive ships gain no shields',()=>{
  const base={hull:100,armor:40,shield:20,maxShield:100};
  const legacy={...base},suppressed={...base,shieldDelay:30};
  applyHit(suppressed,fleetWeapons.omegaLaser,0);
  const before=suppressed.shield;
  const inactive=[{maxShield:0,shield:0},{disabled:true},{destroyed:true},{hull:0},{inTransit:true},
    {crippled:true},{account:{}},{shieldRestartRemaining:1}].map(fields=>({...base,...fields}));
  const initial=structuredClone(inactive);
  rechargeNpcShields([legacy,suppressed,...inactive],10);
  assert.equal(legacy.shield,base.shield);
  const resumed=JSON.parse(JSON.stringify([legacy,suppressed]));
  rechargeNpcShields([...resumed,...inactive],1);
  assert.ok(resumed[0].shield>base.shield);
  assert.equal(resumed[1].shield,before);
  assert.deepEqual(inactive,initial);
});
