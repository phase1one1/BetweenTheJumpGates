import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addPilot,createWorld,snapshot} from './flight.mjs';
import {trainingResponse,advanceShots} from './flight-combat.mjs';
import {trafficWeapon,reactToAttack,moveAlertTraffic} from './flight-traffic.mjs';
import {commissionCaptain} from './npc-captains.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {advanceFrontierEncounters,launchFrontierEncounter} from './frontier-encounters.mjs';
import {crewShip} from './npc-pilots.mjs';
import rules from '../../content/systems/npc-captains.json' with {type:'json'};
import {boardPirate,advanceBoarding,resolvePrizeDamage,BOARDING_CHANNEL_MS} from './boarding.mjs';

const freighter=(hullId,id)=>{const fit=fleetFits[hullId];return {id,name:'Test carrier',kind:'freighter',hullId,x:3000,y:0,z:3000,yaw:0,pitch:0,hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};};

test('champion tier odds use configurable system traffic profile without rerolling existing crews',()=>{
 for(const role of ['civilian','smuggler','pirate']){
  const w=Object.values(rules.weights[role]),base=rules.weights[role].champion/w.reduce((a,b)=>a+b,0);
  const classify=(draw,system)=>{const ship=freighter('cargo',system+draw);commissionCaptain(ship,role,()=>draw,undefined,system);return ship;};
  assert.equal(classify(1-base/2,'epsilon').captainTier,'champion');
  assert.notEqual(classify(1-base*1.1,'epsilon').captainTier,'champion');
  assert.equal(classify(1-base*1.05,'wayfarer').captainTier,'champion','regional traffic increases champion chance');
  assert.notEqual(classify(1-base*.9,'sol').captainTier,'champion','capital traffic has lower chance');
  const prior=classify(.2,'epsilon');const saved=structuredClone(prior);commissionCaptain(saved,role,()=>.999,undefined,'wayfarer');assert.deepEqual(saved,prior);
 }
});

test('champion cargo and bulk freighters expose and fire their own actual defensive battery while civilian attacks remain crimes',()=>{
 for(const hull of ['cargo','bulk-freighter']){
  const world=createWorld('new_harbor');addPilot(world,'pilot','Pilot');const p=world.pilots.get('pilot');
  const ship=freighter(hull,hull);commissionCaptain(ship,'civilian',undefined,'champion','new_harbor');world.traffic=[ship];
  Object.assign(p,{docked:false,x:ship.x,y:ship.y,z:ship.z+500,speed:0});
  const weapon=trafficWeapon(ship);assert.equal(weapon.id,'championFreighterGun');assert.ok(weapon.damage>=15&&weapon.range>=1200);assert.equal(weapon.battery.length,2);
  assert.equal(snapshot(world).traffic.find(c=>c.id===ship.id).armed,true);
  reactToAttack(world,ship,p,1e6);assert.equal(p.account.localHeat.new_harbor,1);assert.equal(ship.legalRole,'civilian');assert.equal(ship.aggressor,p.id);ship.responseDelay=0;
  const before=p.shield+p.armor+p.hull,shots=new Map(),hits=new Set();
  for(let i=0;i<30*8;i++){
   world.tick++;trainingResponse(world,1/30);
   for(const shot of world.shots)if(shot.ownerId===ship.id)shots.set(shot.id,shot);
   advanceShots(world,1/30);
   for(const impact of world.impacts)if(impact.ownerId===ship.id&&impact.targetId===p.id&&['shield','armor','hull'].includes(impact.layer))hits.add(impact.id);
  }
  assert.ok(shots.size>=4,'the defensive battery fires repeatedly at its attacker');
  assert.ok([...shots.values()].every(shot=>shot.weaponId==='championFreighterGun'&&shot.damage===weapon.damage));
  assert.ok(hits.size>0,'at least one projectile in the sustained burst damages the attacker');
  assert.ok(p.shield+p.armor+p.hull<before,'repeated defensive fire causes real damage');
  assert.equal(p.account.localHeat.new_harbor,1,'defensive fire does not add another civilian crime');
  const plain=freighter(hull,'ordinary');commissionCaptain(plain,'civilian',undefined,'standard','new_harbor');assert.equal(trafficWeapon(plain),null);
 }
});

test('an attacked champion smuggler freighter defends instead of immediately withdrawing, without civilian heat',()=>{
 const world=createWorld('epsilon');addPilot(world,'p','Pilot');const p=world.pilots.get('p');Object.assign(p,{docked:false,x:3800,y:0,z:3800,speed:0});
 const event=launchFrontierEncounter(world,p,'smuggling',()=>.24);const ship=world.raiders.find(s=>s.id===event.freighterId);ship.captainTier='champion';
 Object.assign(p,{x:ship.x,y:ship.y,z:ship.z+350});reactToAttack(world,ship,p,1e6);assert.equal(p.account.localHeat?.epsilon??0,0);assert.equal(ship.legalRole,'smuggler');
 advanceFrontierEncounters(world,1/30,moveAlertTraffic,()=>.24);assert.notEqual(ship.withdrawal,'approach');ship.responseDelay=0;
 trainingResponse(world,1/30);assert.ok(world.shots.some(shot=>shot.ownerId===ship.id&&shot.weaponId==='championFreighterGun'));
});

test('disabled champion freighter retains cargo, champion loot odds and legal consequences when boarded',()=>{
 const world=createWorld('new_harbor');addPilot(world,'p','Pilot');const p=world.pilots.get('p'),ship=freighter('bulk-freighter','bulk-loot');
 crewShip(ship,'civilian');commissionCaptain(ship,'civilian',undefined,'champion','new_harbor');world.traffic=[ship];
 Object.assign(p,{docked:false,x:ship.x+50,y:ship.y,z:ship.z,speed:0});reactToAttack(world,ship,p,1e6);assert.equal(p.account.localHeat.new_harbor,1);
 let reward;world.sealLoot=(_pilot,event)=>{reward=event;};world.randomPrize=()=>0;
 const view=snapshot(world).traffic.find(c=>c.id===ship.id);assert.equal(view.boardingRarePercent,rules.tiers.champion.rarePercent);assert.equal(view.boardingUniquePercent,rules.tiers.champion.uniquePercent);assert.ok(ship.cargoStock>=18);
 const prior=ship.hull;ship.hull=ship.maxHull*.05;resolvePrizeDamage(world,ship,prior);boardPirate(world,p,{action:'plunder',targetId:ship.id},0);advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
 assert.equal(reward.captainTier,'champion');assert.equal(reward.salvageRole,'freighter');assert.equal(p.account.localHeat.new_harbor,1);
});
