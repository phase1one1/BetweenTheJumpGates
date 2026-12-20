// Combat telemetry sees every ship a player can fight (everyShip): fleet battle ships and frontier encounter ships, not only traffic.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot} from './flight.mjs';
import {launchFrontierEncounter} from './frontier-encounters.mjs';
import {member} from './fleet-roster.mjs';
import {everyShip} from './flight-traffic.mjs';
import {createCombatTelemetry} from './combat-telemetry.mjs';
import {BEAM_SPARK_TICKS} from './combat-strike.mjs';

function rig(){
  const world=createWorld('riftwatch');
  addPilot(world,'one','Lead');
  const pilot=world.pilots.get('one');
  Object.assign(pilot,{x:8500,y:150,z:400,docked:false});
  const region={missionGraph:{runs:[],year:2258},get:()=>world,values:()=>[world],[Symbol.iterator]:()=>[['riftwatch',world]][Symbol.iterator]()};
  return {world,pilot,region,telemetry:createCombatTelemetry({only:'one'})};
}
const place=(ship,pilot,dx)=>Object.assign(ship,{x:pilot.x+dx,y:pilot.y,z:pilot.z});
let serial=1000;
// One tick: the pilot's beam (or shot) hits `ship` and the ship loses `loss` health.
function hit(world,pilot,ship,loss,{beam=true,also=false}={}){
  const n=++serial;
  ship.hull-=loss;
  if(ship.hull<=0){ship.hull=0;ship.destroyed=true;}
  world.shots=[{id:'s'+n,ownerId:pilot.id,weaponId:'lumen',kind:'shot',primitive:beam?'beam':undefined,impact:true}];
  world.impacts=[...(also?world.impacts:[]),{id:'i'+n,ownerId:pilot.id,weaponId:'lumen',targetId:ship.id}];
}
const idle=(telemetry,region,world,ticks)=>{world.shots=[];world.impacts=[];for(let i=0;i<ticks;i++)telemetry.sample(region,1/30);};
function standingFleet(world,pilot){
  const friend=member('fl-friend','white-star','White Star'),foe=member('fl-foe','omega-hybrid','Hybrid'),bystander=member('fl-by','omega-hybrid','Hybrid 2');
  Object.assign(friend,{fleetFaction:'minbari',faction:'minbari'});Object.assign(foe,{fleetFaction:'shadow',faction:'shadow',captainTier:'veteran',aggressor:pilot.id});Object.assign(bystander,{fleetFaction:'shadow',faction:'shadow'});
  place(friend,pilot,300);place(foe,pilot,900);place(bystander,pilot,1200);
  world.fleetWaves=[{id:'fleet-test',standing:true,seconds:0,members:[friend,foe,bystander]}];
  return {friend,foe,bystander};
}

test('everyShip lists fleet battle ships, frontier ships and traffic once, and keeps a ship destroyed this tick when asked',()=>{
  const {world,pilot}=rig();
  const {foe}=standingFleet(world,pilot);
  launchFrontierEncounter(world,pilot,'smuggling',()=>.4);
  const ids=everyShip(world).map(ship=>ship.id);
  assert.ok(ids.includes('fl-foe')&&world.raiders.every(ship=>ids.includes(ship.id)));
  assert.equal(new Set(ids).size,ids.length,'no ship listed twice');
  foe.destroyed=true;
  assert.ok(!everyShip(world).includes(foe));
  assert.ok(everyShip(world,{wrecks:true}).includes(foe));
});

test('a fleet battle fight names the ship that shot the pilot, credits damage and the kill, and leaves friends and bystanders out',()=>{
  const {world,pilot,region,telemetry}=rig();
  const {friend,foe,bystander}=standingFleet(world,pilot);
  idle(telemetry,region,world,3);
  const before=foe.hull;
  for(let t=0;t<24;t++){
    pilot.damageLog=[{tick:t,attackerId:foe.id,weapon:'plasma',kind:'shot',ship:'Hybrid',shield:0,armor:0,hull:4}];
    hit(world,pilot,foe,Math.min(foe.hull,Math.ceil(before/20)));
    hit(world,pilot,bystander,0,{also:true});// the beam passes through both hulls in one tick
    telemetry.sample(region,1/30);
  }
  // the friendly ship is hit once by the pilot (friendly fire): never an enemy
  hit(world,pilot,friend,5);telemetry.sample(region,1/30);
  // an ally (not the pilot) finishes the bystander: no kill for the pilot
  world.shots=[];world.impacts=[];bystander.hull=0;bystander.destroyed=true;telemetry.sample(region,1/30);
  const [fight]=telemetry.finish();
  assert.ok(fight,'a fight was recorded');
  assert.deepEqual(fight.enemies.map(row=>row.hull),['omega-hybrid'],'only the hybrid that shot the pilot');
  assert.equal(fight.enemies[0].count,1);
  assert.equal(fight.enemies[0].faction,'shadow');
  assert.equal(fight.enemies[0].tier,'veteran');
  assert.ok(fight.weapons.lumen.damage>0,'damage dealt to a fleet ship is credited');
  assert.equal(fight.taken.bySource.Hybrid>0,true,'damage taken by source');
  assert.equal(fight.kills,1,'only the pilot\'s own kill counts');
  assert.ok(fight.movement.minRange!==null,'range to a fleet enemy is measured');
  assert.equal(fight.noShipHit,undefined);
  assert.ok(Object.values(fight).every(value=>value!==undefined));
});

test('a fleet ship the pilot only hit is a bystander, not an enemy',()=>{
  const {world,pilot,region,telemetry}=rig();
  const {bystander}=standingFleet(world,pilot);
  idle(telemetry,region,world,2);
  for(let t=0;t<10;t++){hit(world,pilot,bystander,2);telemetry.sample(region,1/30);}
  const [fight]=telemetry.finish();
  assert.equal(fight.enemies.length,0);
  assert.equal(fight.bystanders.count,1);
});

test('a smuggler escort from a real frontier encounter is an enemy with damage, range and a disable-level health drop',()=>{
  const {world,pilot,region,telemetry}=rig();
  launchFrontierEncounter(world,pilot,'smuggling',()=>.4);
  const escort=world.raiders[1];
  place(escort,pilot,700);escort.aggressor=pilot.id;
  idle(telemetry,region,world,3);
  const start=escort.hull+escort.armor+escort.shield;
  for(let t=0;t<30;t++){
    escort.hull=Math.max(1,escort.hull-start/60);
    world.shots=[{id:'b'+(++serial),ownerId:pilot.id,weaponId:'lumen',kind:'shot',primitive:'beam',impact:true}];world.impacts=[{id:'i'+serial,ownerId:pilot.id,weaponId:'lumen',targetId:escort.id}];
    telemetry.sample(region,1/30);
  }
  const [fight]=telemetry.finish();
  assert.ok(fight.enemies.length>=1&&fight.enemies[0].hull===escort.hullId,'the escort is listed');
  assert.ok(fight.weapons.lumen.damage>0&&fight.weapons.lumen.hit>0,'beam damage on a raider-list ship is credited');
  assert.ok(fight.movement.minRange!==null&&fight.movement.minRange<1000);
  assert.equal(fight.noShipHit,undefined);
});

test('shooting ore (no ship hit, nothing taken) is marked noShipHit, and a miss is not',()=>{
  const {world,pilot,region,telemetry}=rig();
  idle(telemetry,region,world,2);
  for(let t=0;t<15;t++){world.shots=[{id:'r'+(++serial),ownerId:pilot.id,weaponId:'lumen',kind:'shot',primitive:'beam',impact:true}];world.impacts=[];telemetry.sample(region,1/30);}
  const [ore]=telemetry.finish();
  assert.equal(ore.noShipHit,true);
  assert.equal(ore.enemies.length,0);
  const second=createCombatTelemetry({only:'one'});
  for(let t=0;t<15;t++){world.shots=[{id:'m'+(++serial),ownerId:pilot.id,weaponId:'lumen',kind:'shot',primitive:'beam',impact:false}];world.impacts=[];second.sample(region,1/30);}
  assert.equal(second.finish()[0].noShipHit,undefined);
});

test('in a battle only the ship the beam is on is credited: others that lose health or die in the same ticks are not',()=>{
  const {world,pilot,region,telemetry}=rig();
  const {foe,bystander,friend}=standingFleet(world,pilot);
  idle(telemetry,region,world,3);
  const beam={id:'held',ownerId:pilot.id,weaponId:'lumen',kind:'energy',primitive:'beam',sustained:true,impact:true};
  let dealt=0;
  for(let t=0;t<24;t++){
    world.tick++;world.shots=[beam];
    // a held beam strikes every tick and records its contact only now and then (BEAM_SPARK_TICKS)
    world.impacts=t%BEAM_SPARK_TICKS===0?[{id:'c'+(++serial),ownerId:pilot.id,weaponId:'lumen',targetId:foe.id}]:[];
    foe.hull-=1;dealt+=1;friend.hull-=2;
    bystander.hull=Math.max(0,bystander.hull-40);if(!bystander.hull)bystander.destroyed=true;// the rest of the fleet kills it
    telemetry.sample(region,1/30);
  }
  assert.ok(bystander.destroyed);
  const [fight]=telemetry.finish();
  assert.equal(fight.weapons.lumen.damage,dealt);
  assert.equal(fight.kills,0);
  assert.equal(fight.bystanders.count,0);
  assert.deepEqual(fight.enemies.map(row=>row.count),[1]);
});
