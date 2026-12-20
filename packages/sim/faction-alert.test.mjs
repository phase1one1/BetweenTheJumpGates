import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegion} from './regional.mjs';
import {addPilot} from './flight.mjs';
import {member,fleetWeapons} from './fleet-roster.mjs';
import {strikeContact} from './combat-strike.mjs';
import {trainingResponse} from './flight-combat.mjs';
import {alertFaction,recentPilotAttack,reactToAttack,trafficWeapon} from './flight-traffic.mjs';
import {acquirePilotTarget} from './npc-engagement.mjs';
import {TICK_HZ} from './tick-rate.mjs';

function rig(){
  const region=createRegion(),world=region.get('epsilon');addPilot(world,'p','Pilot');const pilot=world.pilots.get('p');
  Object.assign(pilot,{x:8000,y:1000,z:8000,docked:false,legalId:'seat-p'});
  const ship=member('test-centauri','maximus','Centauri defense frigate');
  Object.assign(ship,{x:8200,y:1000,z:8000,fleetFaction:'centauri',faction:'centauri',legalRole:'civilian',kind:'escort'});
  const wave={id:'incident-test',faction:'centauri',members:[ship],standing:false,seconds:30};world.fleetWaves.push(wave);
  return {region,world,pilot,ship,wave};
}

test('sustained real hits on a Centauri frigate cause it alone to defend itself during an unrelated mission fight',t=>{
  const {world,pilot,ship,wave}=rig();
  world.traffic.push({id:'enemy',missionEntity:true,missionHostile:true,aggressor:pilot.id,hull:100});
  assert.ok(trafficWeapon(ship));const before=ship.shield+ship.armor+ship.hull;
  strikeContact(world,ship,pilot.id,fleetWeapons.furyPulse,0,{},ship,pilot.account,pilot.legalId);
  assert.ok(ship.shield+ship.armor+ship.hull<before);assert.notEqual(ship.aggressor,pilot.id);
  world.tick+=TICK_HZ+1;
  strikeContact(world,ship,pilot.id,fleetWeapons.furyPulse,0,{},ship,pilot.account,pilot.legalId);
  assert.equal(ship.aggressor,pilot.id);assert.equal(ship.provokedBy,pilot.id);
  const taken=before-(ship.shield+ship.armor+ship.hull);
  assert.ok(taken/before<.25,'the frigate defends before the fleet stray-fire threshold');
  t.diagnostic('two real hits removed '+taken.toFixed(1)+' of '+before.toFixed(1)+' health');
  assert.equal(wave.stance,undefined,'a merely repeated light hit does not alert the formation');
  assert.equal(recentPilotAttack(world,ship).pilotId,pilot.id);
  for(let i=0;i<90&&!world.shots.some(shot=>shot.ownerId===ship.id);i++){world.tick++;trainingResponse(world,1/30);}
  assert.ok(world.shots.some(shot=>shot.ownerId===ship.id),'the real frigate fit fires back');
});

test('a faction broadcast is local, expires, respects sensors and never alerts unrelated ships',()=>{
  const {region,world,pilot,ship}=rig(),otherWorld=region.get('narn');
  const earth=member('earth-guard','starfury','Earth patrol');Object.assign(earth,{kind:'patrol',faction:'earth',x:ship.x,y:ship.y,z:ship.z});
  assert.ok(alertFaction(world,'centauri',pilot,ship));
  assert.equal(acquirePilotTarget(world,earth,1000),null);
  assert.equal(acquirePilotTarget(otherWorld,ship,1000),null);
  Object.assign(ship,{x:pilot.x+5000});assert.equal(acquirePilotTarget(world,ship,1000),null,'outside sensors');
  Object.assign(ship,{x:pilot.x+500});assert.equal(acquirePilotTarget(world,ship,1000),pilot);
  assert.equal(ship.provokedBy,pilot.id);
  Object.assign(ship,{aggressor:null,alertSeconds:0});world.tick+=181*TICK_HZ;
  assert.equal(acquirePilotTarget(world,ship,1000),null,'expired');
});

test('hit observation is damage-only, expires and survives a disabling hit',()=>{
  const {world,pilot,ship}=rig();reactToAttack(world,ship,pilot,0,true);assert.equal(recentPilotAttack(world,ship),null);
  reactToAttack(world,ship,pilot,1,true);assert.equal(recentPilotAttack(world,ship).legalId,pilot.legalId);
  assert.equal(recentPilotAttack(world,{...ship}).pilotId,pilot.id,'transaction rollback can replace the ship object');
  world.tick+=3*TICK_HZ;assert.equal(recentPilotAttack(world,ship),null);
});

test('a deliberate attack alerts only nearby idle military of the same faction',()=>{
  const {world,pilot,ship}=rig();
  const make=(id,faction,x,extra={})=>Object.assign(member(id,'maximus',id),{kind:'escort',faction,fleetFaction:faction,x,y:1000,z:8000,legalRole:'civilian'},extra);
  const near=make('near','centauri',8500),far=make('far','centauri',14000),other=make('other','earth',8500),mission=make('mission','centauri',8500,{missionEntity:true});
  world.traffic.push(near,far,other,mission);
  reactToAttack(world,ship,pilot,10000);
  assert.equal(near.aggressor,pilot.id);assert.equal(near.provokedBy,pilot.id);
  for(const untouched of [far,other,mission])assert.notEqual(untouched.aggressor,pilot.id,untouched.id);
});

test('real sustained damage alerts nearby military when it crosses the deliberate threshold after solo retaliation',()=>{
  const {world,pilot,ship}=rig(),ally=member('centauri-ally','sentri','Ally');
  Object.assign(ally,{kind:'patrol',faction:'centauri',fleetFaction:'centauri',x:8300,y:1000,z:8000});world.traffic.push(ally);
  const hit=()=>strikeContact(world,ship,pilot.id,fleetWeapons.furyPulse,0,{},ship,pilot.account,pilot.legalId);
  hit();world.tick+=TICK_HZ+1;hit();assert.equal(ship.aggressor,pilot.id);assert.notEqual(ally.aggressor,pilot.id);
  for(let i=0;i<100&&!ally.aggressor&&ship.hull>0;i++){world.tick++;hit();}
  assert.equal(ally.aggressor,pilot.id,'threshold crossing alerts the nearby ally despite an existing solo response');
});

test('a lethal real hit still alerts nearby same-faction military',()=>{
  const {world,pilot,ship}=rig(),ally=member('centauri-ally','sentri','Ally');
  Object.assign(ally,{kind:'patrol',faction:'centauri',fleetFaction:'centauri',x:8300,y:1000,z:8000});world.traffic.push(ally);
  strikeContact(world,ship,pilot.id,{...fleetWeapons.furyPulse,damage:100000},0,{},ship,pilot.account,pilot.legalId);
  assert.equal(ship.hull,0);assert.equal(ally.aggressor,pilot.id);assert.equal(recentPilotAttack(world,ship).pilotId,pilot.id);
});

test('a real disabling hit also alerts the nearby faction and records the attacker',()=>{
  const {world,pilot,ship}=rig(),ally=member('centauri-ally','sentri','Ally');
  Object.assign(ally,{kind:'patrol',faction:'centauri',fleetFaction:'centauri',x:8300,y:1000,z:8000});world.traffic.push(ally);
  Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.21});
  strikeContact(world,ship,pilot.id,fleetWeapons.furyPulse,0,{},ship,pilot.account,pilot.legalId);
  assert.ok(ship.disabled&&ship.hull>0);assert.equal(ally.aggressor,pilot.id);assert.equal(recentPilotAttack(world,ship).pilotId,pilot.id);
});
