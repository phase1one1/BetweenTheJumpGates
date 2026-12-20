import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,snapshot} from './flight.mjs';
import {trainingResponse} from './flight-combat.mjs';
import {reactToAttack,trafficWeapon} from './flight-traffic.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {captainTiers,commissionCaptain} from './npc-captains.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {advanceBoarding,boardPirate,resolvePrizeDamage,boardingCredits,BOARDING_CHANNEL_MS} from './boarding.mjs';
import {recordNpcDestruction} from './pilot-record.mjs';

function fighter(id='traffic-test'){
  const fit=fleetFits.starfury;
  return {id,name:'Garnet',kind:'escort',hullId:'starfury',hull:fit.hull,maxHull:fit.hull,
    shield:fit.shield,maxShield:fit.shield,armor:fit.armor,maxArmor:fit.armor,
    x:3400,y:350,z:1000,yaw:0,pitch:0};
}

test('commissioning generates a tier once and the veteran or champion field battery fires its actual damage',()=>{
  const world=createWorld('new_harbor');
  addPilot(world,'lead','Lead');
  const lead=world.pilots.get('lead');
  Object.assign(lead,{x:3400,y:350,z:1160});
  for(const [tier,draw,multiplier] of [['standard',.25,1],['veteran',.75,1.12],['champion',.97,1.3]]){
    const ship=fighter(tier);
    const baseGun=trafficWeapon(ship);
    commissionCaptain(ship,'pirate',()=>draw);
    assert.equal(ship.captainTier,tier);
    assert.ok(ship.maxHull>=fleetFits.starfury.hull);
    assert.equal(trafficWeapon(ship).damage,baseGun.damage*multiplier);
    ship.hull-=8;
    const saved=structuredClone(ship);
    commissionCaptain(saved,'civilian',()=>{throw Error('re-rolled on revisit');});
    assert.deepEqual(saved,ship);
    Object.assign(ship,{aggressor:lead.id,alertSeconds:15,responseDelay:0});
    world.traffic=[ship];
    trainingResponse(world,1/30);
    assert.equal(world.shots.find(shot=>shot.ownerId===ship.id)?.damage,baseGun.damage*multiplier);
  }
});

test('legal status and tier are independent: attacking and then boarding a civilian stays on record',()=>{
  const world=createWorld('new_harbor');
  addPilot(world,'lead','Lead');
  const pilot=world.pilots.get('lead');
  const ship=fighter();commissionCaptain(ship,'civilian',()=>.99);
  world.traffic=[ship];
  Object.assign(pilot,{x:ship.x+15,y:ship.y,z:ship.z,speed:0});
  // A deliberate attack (owner 2026-11-28 tolerance rule): sustained fire past 25% of the ship's health.
  const health=(ship.maxHull??ship.hull)+(ship.maxArmor??ship.armor??0)+(ship.maxShield??ship.shield??0);
  reactToAttack(world,ship,pilot,health*.15);reactToAttack(world,ship,pilot,health*.15);
  assert.equal(pilot.account.localHeat.new_harbor,1);
  let quote;
  world.sealLoot=(_pilot,event)=>{quote=event;};
  const contact=snapshot(world).traffic.find(row=>row.id===ship.id);
  assert.equal(contact.legalRole,'civilian');
  assert.equal(contact.boardingRarePercent,captainTiers.champion.rarePercent);
  ship.hull=ship.maxHull*.05;resolvePrizeDamage(world,ship,ship.maxHull);
  boardPirate(world,pilot,{action:'plunder',targetId:ship.id},0);
  const purse=boardingCredits(ship),credits=pilot.account.credits;
  world.randomPrize=()=>0;
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(quote.captainTier,'champion');
  assert.equal(pilot.account.credits,credits+purse);
  assert.equal(pilot.account.localHeat.new_harbor,1);
  ship.hull=0;recordNpcDestruction(world,pilot.account,ship,1);
  assert.equal(pilot.account.combatRecord.civilianKills,1);
});

test('a confirmed smuggler and pirate have independent, lawful resolutions',()=>{
  const world=createWorld('riftwatch');addPilot(world,'one','Lead');
  const pilot=world.pilots.get('one');
  Object.assign(pilot,{x:8200,y:100,z:300,speed:0});
  pilot.account.localHeat={riftwatch:2};
  launchFrontierEncounter(world,pilot,'smuggling',()=>.24);
  const runner=world.raiders.find(s=>s.frontierRole==='smuggler');
  assert.equal(runner.legalRole,'smuggler');reactToAttack(world,runner,pilot);
  assert.equal(pilot.account.localHeat.riftwatch,2);
  runner.hull=1;resolvePrizeDamage(world,runner,runner.maxHull);
  Object.assign(pilot,{x:runner.x,y:runner.y,z:runner.z});
  boardPirate(world,pilot,{action:'plunder',targetId:runner.id},0);
  world.randomPrize=()=>0;
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(pilot.account.localHeat.riftwatch,1);
  const pirate=fighter();commissionCaptain(pirate,'pirate',()=>.99);
  pirate.hull=0;recordNpcDestruction(world,pilot.account,pirate,1);
  assert.equal(pilot.account.localHeat.riftwatch,0);
  assert.equal(pilot.account.combatRecord.kills,1);
});
