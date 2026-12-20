import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,confirmRecovery,createWorld,tick} from './flight.mjs';
import {applyHit,createDrone,detonateShip} from './flight-combat.mjs';
import {weapons} from './flight-content.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {enqueueShipBlast} from './ship-blast.mjs';
import {DAMAGE_LOG_MAX,deathReportView,weaponSourceKind} from './damage-log.mjs';

const frame=1/30;
function flight(){
  const world=createWorld();
  world.targets=[];world.traffic=[];
  return world;
}
function pilotAt(world,id='pilot',x=0){
  addPilot(world,id,id);
  const pilot=world.pilots.get(id);
  Object.assign(pilot,{x,y:0,z:0});
  return pilot;
}
const gun={...fleetWeapons.fraziParticle,id:'fraziParticle',fullRange:0,range:900,endDamage:1,falloffRange:undefined};

test('a raider gun hit lands in the log with its layers, attacker and weapon',()=>{
  const world=flight(),pilot=pilotAt(world);
  const raider=createDrone('r1','Frazi raider',900,0,0,50,6);
  raider.hullId='frazi';world.targets.push(raider);
  pilot.shield=5;pilot.armor=20;
  applyHit(pilot,{...gun,damage:17},0,undefined,{world,attackerId:'r1'});
  const [entry]=pilot.damageLog;
  assert.equal(entry.kind,'weapon');
  assert.equal(entry.attacker,'Frazi raider');assert.equal(entry.ship,'Frazi fighter');
  assert.equal(entry.weapon,'Frazi particle gun');
  assert.ok(entry.shield>0 && entry.shield<=5 && entry.armor>0 && entry.hull>=0);
  assert.ok(Math.abs(entry.shield+entry.armor+entry.hull-17)<5,'layers sum to roughly the incoming damage');
  assert.equal(entry.outcome,'');
});

test('weapon kinds distinguish beams, missiles and ordinary guns',()=>{
  assert.equal(weaponSourceKind({primitive:'beam'}),'beam');
  assert.equal(weaponSourceKind({primitive:'guided_projectile'}),'missile');
  assert.equal(weaponSourceKind({primitive:'projectile'}),'weapon');
  const world=flight(),pilot=pilotAt(world);
  applyHit(pilot,{...gun,primitive:'beam',name:'Test beam',damage:3},0,undefined,{world,attackerId:'x'});
  applyHit(pilot,{...gun,primitive:'guided_projectile',name:'Test missile',damage:30},0,undefined,{world,attackerId:'y'});
  assert.deepEqual(pilot.damageLog.map(e=>e.kind),['beam','missile']);
});

test('a ship explosion is recorded as a blast with the wreck as its source',()=>{
  const world=flight(),pilot=pilotAt(world,'pilot',5000);
  const wreck={id:'wreck',name:'Vorchan wreck',x:5030,y:0,z:0,hullId:'vorchan',kind:'escort'};
  const event=enqueueShipBlast(world,wreck,'pilot');
  detonateShip(world,event);
  assert.equal(pilot.damageLog.length,1);
  const [entry]=pilot.damageLog;
  assert.equal(entry.kind,'blast');assert.equal(entry.attacker,'Vorchan wreck');assert.equal(entry.weapon,'Ship explosion');
  assert.ok(entry.shield+entry.armor+entry.hull>0);
});

test('a ship collision is recorded with the other ship and the damage it did',()=>{
  const world=createWorld(),drone=world.targets[0];
  Object.assign(drone,{x:0,y:0,z:300});
  addPilot(world,'captain','Captain');
  const pilot=world.pilots.get('captain');
  pilot.flightAssist=false;
  Object.assign(pilot,{z:drone.z-40,vz:130});
  tick(world,.6);
  assert.equal(pilot.damageLog?.length,1,'the collision produced one entry');
  const [entry]=pilot.damageLog;
  assert.equal(entry.kind,'collision');assert.equal(entry.attacker,drone.name);
  assert.ok(entry.shield+entry.armor+entry.hull>0);
});

test('the log keeps the newest entries, merges bursts, and drops hits older than ten seconds',()=>{
  const world=flight(),pilot=pilotAt(world);
  const hit=id=>applyHit(pilot,{...gun,damage:1},0,undefined,{world,attackerId:id});
  // A sustained source merges into one entry instead of flooding the ring.
  for(let i=0;i<10;i++){world.tick+=1;hit('beam-ship');}
  assert.equal(pilot.damageLog.length,1);assert.equal(pilot.damageLog[0].count,10);
  // Ten distinct sources: only the newest DAMAGE_LOG_MAX survive, in order.
  pilot.damageLog.length=0;
  for(let i=0;i<10;i++){world.tick+=20;hit('s'+i);}
  assert.equal(pilot.damageLog.length,DAMAGE_LOG_MAX);
  assert.deepEqual(pilot.damageLog.map(e=>e.attackerId),['s2','s3','s4','s5','s6','s7','s8','s9']);
  const ticks=pilot.damageLog.map(e=>e.tick);
  assert.deepEqual([...ticks].sort((a,b)=>a-b),ticks);
  // Ten seconds on, older hits are trimmed when the next one lands.
  world.tick+=400;hit('late');
  assert.deepEqual(pilot.damageLog.map(e=>e.attackerId),['late']);
});

test('the death report is newest first, summarises the last five seconds and flags the final blow',()=>{
  const world=flight(),pilot=pilotAt(world);
  assert.equal(deathReportView(pilot),null);
  const hit=(id,damage)=>applyHit(pilot,{...gun,damage},0,undefined,{world,attackerId:id});
  pilot.shield=0;pilot.armor=0;pilot.hull=pilot.maxHull;
  hit('old',4);world.tick+=200;hit('a',10);world.tick+=20;hit('b',10);world.tick+=20;hit('a',pilot.maxHull);
  const report=deathReportView(pilot);
  assert.equal(pilot.hull,0);
  assert.equal(report.hits[0].outcome,'destroyed');
  assert.deepEqual(report.hits.map(h=>h.hull>0),[true,true,true,true]);
  assert.equal(report.hits.length,4);
  assert.equal(report.attackers,2,'only a and b hit within five seconds of the end');
  assert.ok(report.recentTotal>20);
  assert.ok(report.hits[0].ago===0 && report.hits[1].ago>0);
});

test('invulnerable ships and non-pilots record nothing, and a new ship clears the log',()=>{
  const world=flight(),pilot=pilotAt(world),drone=createDrone('d','Drone',0,0,0,50,6);
  applyHit(drone,{...gun,damage:5},0,undefined,{world,attackerId:'x'});
  assert.equal(drone.damageLog,undefined);
  applyHit(pilot,{...gun,damage:5},0,undefined,{world,attackerId:'x'});
  assert.equal(pilot.damageLog.length,1);
  applyHit(pilot,{...gun,damage:5},0);
  assert.equal(pilot.damageLog.length,1,'a hit without a source is not logged');
  pilot.hull=0;pilot.trainingRecoverySeconds=1/30;pilot.docked=false;
  confirmRecovery(world,pilot.id,pilot.account.shipGeneration ?? 0);
  assert.equal(pilot.damageLog.length,0);
});
