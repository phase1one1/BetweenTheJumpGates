// Engine rule: whatever a mission presents as damaged wears the shared burn marks, with no marks authored in the mission (battle-damage.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {initializeMissionSystem} from './mission-system.mjs';
import {applyMissionEffect} from './mission-effects.mjs';
import {crippleShip} from './mission-cripple.mjs';
import {shroudRow} from './mission-shroud.mjs';
import {applyHit} from './combat-strike.mjs';
import {fleetFits,fleetWeapons,currentHullId} from './fleet-roster.mjs';
import {battleDamageScars,DISABLED_DAMAGE} from './battle-damage.mjs';

const walk=(value,visit)=>{if(!value||typeof value!=='object')return;visit(value);for(const child of Object.values(value))walk(child,visit);};
const spawns=[],cripples=[];
for(const definition of missionDefinitions)walk(definition.nodes,row=>{
  if(row.type==='spawn')for(const ship of row.ships??[])spawns.push({mission:definition.id,group:row.group,ship});
  if(row.type==='cripple')cripples.push({mission:definition.id,group:row.group,hullShown:row.hullShown,fatal:row.fatal});
});
const craft=(hullId,extra={})=>{const fit=fleetFits[currentHullId(hullId)];return {id:'ship-'+hullId,hullId:currentHullId(hullId),x:0,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,
  hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,...extra};};

test('every hull that missions disable or cripple can wear the marks',()=>{
  const hulls=new Set(spawns.filter(row=>row.ship.disabled||row.ship.battleDamage||row.ship.scriptedHullFloor||cripples.some(c=>c.mission===row.mission&&c.group===row.group)).map(row=>currentHullId(row.ship.hullId)));
  assert.ok(hulls.size>=5,'real content is covered');
  for(const hull of hulls)for(let i=0;i<60;i++)assert.ok(battleDamageScars(hull,DISABLED_DAMAGE,'seed-'+i).length>=3,hull+' seed '+i);
});

test('a ship named as damaged is disabled, crippled or carries battleDamage',()=>{
  for(const {mission,group,ship} of spawns)if(/\b(damaged|crippled|burned|burning|wreck|stricken|derelict)\b/i.test(ship.name??''))
    assert.ok(ship.disabled||ship.battleDamage>0||cripples.some(c=>c.mission===mission&&c.group===group),mission+': '+ship.name+' would be drawn pristine');
});

test('a real disabled spawn arrives marked; an undamaged one does not',()=>{
  const region=createRegion(),world=region.get('epsilon');addPilot(world,'p0','Pilot');const state=initializeMissionSystem(region,missionDefinitions);
  const ship=spawns.find(row=>row.ship.disabled).ship,run={id:'run-x',title:'Marks',groups:{},receipts:[],members:[]};
  const effect=disabled=>({type:'spawn',group:disabled?'hurt':'whole',systemId:'epsilon',position:[900,0,900],ships:[{...ship,count:1,disabled}],hostile:false,formation:'loose'});
  for(const disabled of [true,false])applyMissionEffect(region,state,run,effect(disabled),'test:'+disabled);
  const hurt=world.traffic.find(c=>c.missionGroup==='hurt'),whole=world.traffic.find(c=>c.missionGroup==='whole');
  assert.ok(hurt.battleDamage>0&&hurt.hullScars.length>=2);
  assert.equal(whole.battleDamage,undefined);assert.equal(whole.hullScars,undefined);
});

test('a scripted cripple marks mortal and invulnerable ships, keeps recent hits and never re-marks',()=>{
  const mortal=craft('omega',{hullScars:[7,8,9].map(id=>({id,point:[id,0,0],size:2}))}),canon=craft('omega',{id:'canon',invulnerable:true}),hull=canon.hull;
  crippleShip(mortal,.2);crippleShip(canon,.5);
  assert.equal(canon.hull,hull,'cosmetic on an invulnerable ship');
  for(const ship of [mortal,canon]){
    assert.ok(ship.battleDamage>0&&ship.hullScars.length>=2&&ship.hullScars.length<=8);
    assert.equal(new Set(ship.hullScars.map(s=>s.id)).size,ship.hullScars.length,'unique ids');
  }
  assert.ok(mortal.battleDamage>canon.battleDamage,'less hull shown looks worse');
  assert.ok(mortal.hullScars.some(s=>s.id===9),'the last real hit is still there');
  const before=structuredClone(mortal.hullScars);crippleShip(mortal,.2);assert.deepEqual(mortal.hullScars,before);
  Object.assign(mortal,{hull:mortal.maxHull,armor:0,shield:0});
  for(let i=0;i<20;i++)applyHit(mortal,Object.values(fleetWeapons)[0],0,{x:i*7,y:20,z:60-i*9});
  assert.ok(mortal.hullScars.length<=10,'bounded through any number of hits');
  for(const mark of before)assert.ok(mortal.hullScars.some(s=>s.id===mark.id));
});

test('an unidentified shrouded contact does not reveal its damage',()=>{
  const ship=craft('omega',{shrouded:true}),row=shroudRow(ship,{id:ship.id,battleDamage:.5,hullScars:[{id:1}]});
  if(row.shrouded)assert.equal(row.battleDamage,undefined);
});
