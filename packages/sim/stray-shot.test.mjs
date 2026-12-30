// One stray shot does not turn a fleet on the pilot (owner 2026-12-05). Real Epsilon world, a real armed fleet wave, the real tolerance meter
// (npc-engagement.mjs deliberateAttack) and the real hit entry point (reactToAttack).
import test from 'node:test';
import assert from 'node:assert/strict';
import {addPilot} from './flight.mjs';
import {tickRegion} from './regional.mjs';
import {reactToAttack,trafficContacts} from './flight-traffic.mjs';
import {STRAY_RETALIATE_SECONDS,STRAY_WARNING_INTERVAL_SECONDS,GRUDGE_THRESHOLD} from './npc-engagement.mjs';
import {newRegion} from './mission-autoplay-support.mjs';
import {hullBound} from './compound-sweep.mjs';
import {shipBoxes} from './ship-boxes.mjs';

const DT=1/30;
function stage(){
  const region=newRegion(),world=region.get('epsilon');
  addPilot(world,'ace','Ace','aurora-standard');
  const pilot=world.pilots.get('ace');pilot.legalId='seat:ace';
  for(let i=0;i<300;i++)tickRegion(region,DT);
  const wave=world.fleetWaves.find(group=>!group.standing && !group.missionEntity && group.members.filter(m=>m.maxHull>0).length>=2 && group.members.some(m=>m.kind==='escort'));
  assert.ok(wave,'no armed ambient wave at Epsilon');
  const craft=wave.members.find(m=>m.kind==='escort' && m.maxHull>0);
  Object.assign(pilot,{docked:false,portId:null,x:craft.x+250,y:craft.y,z:craft.z,speed:0});
  return {region,world,pilot,wave,craft};
}
const full=craft=>(craft.maxHull ?? 0)+(craft.maxArmor ?? 0)+(craft.maxShield ?? 0);
const turned=(world,except)=>world.fleetWaves.flatMap(w=>w.members).filter(m=>m!==except && m.aggressor==='ace');
const tick=(region,world,seconds)=>{for(let t=0;t<seconds;t+=DT)tickRegion(region,DT);};

test('one stray hit: only a warning hail; the wave, patrols and freight stay out',()=>{
  const {region,world,pilot,wave,craft}=stage();
  const stance=wave.stance;
  reactToAttack(world,craft,pilot,full(craft)*GRUDGE_THRESHOLD*.3);
  assert.match(pilot.account.lawNotice,new RegExp(craft.name+': Watch your fire'));
  assert.notEqual(craft.aggressor,'ace');
  assert.equal(turned(world).length,0);
  assert.ok(!wave.freightDistress);
  assert.equal(wave.stance,stance);
  tick(region,world,3);
  assert.equal(turned(world).length,0);
  assert.ok(!world.traffic.some(ship=>ship.aggressor==='ace'),'a patrol turned on the pilot');
});

test('a second hit on the same ship soon after: that ship alone fights back',()=>{
  const {world,pilot,wave,craft}=stage();
  const small=full(craft)*GRUDGE_THRESHOLD*.2;
  reactToAttack(world,craft,pilot,small);
  world.tick+=Math.round(2/DT);
  reactToAttack(world,craft,pilot,small);
  assert.equal(craft.aggressor,'ace');
  assert.ok(craft.alertSeconds>0);
  assert.equal(turned(world,craft).length,0,'its group joined in');
  assert.ok(!wave.freightDistress);
  assert.ok(!world.traffic.some(ship=>ship.aggressor==='ace'));
});

test('a second hit after the window is a new stray hit, and warnings are rate limited',()=>{
  const {world,pilot,craft}=stage();
  const small=full(craft)*GRUDGE_THRESHOLD*.05;
  reactToAttack(world,craft,pilot,small);
  pilot.account.lawNotice='';
  world.tick+=Math.round((STRAY_RETALIATE_SECONDS+1)/DT);
  reactToAttack(world,craft,pilot,small);
  assert.notEqual(craft.aggressor,'ace');
  assert.equal(pilot.account.lawNotice,'','warned again inside the interval');
  world.tick+=Math.round(STRAY_WARNING_INTERVAL_SECONDS/DT);
  reactToAttack(world,craft,pilot,small);
  assert.match(pilot.account.lawNotice,/Watch your fire/);
});

test('deliberate damage brings the whole wave as before, also when it builds up over several hits',()=>{
  const one=stage();
  reactToAttack(one.world,one.craft,one.pilot,full(one.craft)*GRUDGE_THRESHOLD*1.5);
  assert.equal(one.craft.aggressor,'ace');
  assert.ok(turned(one.world,one.craft).length>0,'the wave did not answer a deliberate attack');
  const many=stage();
  const part=full(many.craft)*GRUDGE_THRESHOLD*.4;
  reactToAttack(many.world,many.craft,many.pilot,part);
  assert.equal(turned(many.world).length,0);
  reactToAttack(many.world,many.craft,many.pilot,part);reactToAttack(many.world,many.craft,many.pilot,part);
  assert.ok(turned(many.world,many.craft).length>0,'the grudge meter crossing the threshold did not bring the wave');
});

test('a ship already fighting the pilot keeps fighting on a stray hit',()=>{
  const {world,pilot,craft}=stage();
  craft.aggressor='ace';craft.alertSeconds=10;
  reactToAttack(world,craft,pilot,1);
  assert.equal(craft.aggressor,'ace');
  assert.ok(!craft.strayWarning);
});

test('rounds of one burst are one stray hit: two rounds a tick apart draw no retaliation',()=>{
  const {world,pilot,craft}=stage();
  const small=full(craft)*GRUDGE_THRESHOLD*.1;
  reactToAttack(world,craft,pilot,small);
  world.tick+=1;
  reactToAttack(world,craft,pilot,small);
  assert.notEqual(craft.aggressor,'ace','a second round of the same burst made the ship fight back');
  assert.equal(turned(world).length,0);
});

// Ramming follows the same rules as a shot (owner 2026-12-05: a friend rammed ships until they were disabled and nobody turned on him).
// The real collision path: the pilot flies into the escort through tickRegion.
function ram(region,world,pilot,craft,closing=150){
  const seen=pilot.lastCollision?.tick;
  const touched=()=>pilot.lastCollision?.tick!==seen && pilot.lastCollision?.name===craft.name;
  // The escort is under way: measure its motion, then come up from behind it at its speed plus `closing`, nose on.
  const at={x:craft.x,y:craft.y,z:craft.z};tickRegion(region,DT);
  let v={x:(craft.x-at.x)/DT,y:(craft.y-at.y)/DT,z:(craft.z-at.z)/DT},speed=Math.hypot(v.x,v.y,v.z);
  const dir=speed>1?{x:v.x/speed,y:v.y/speed,z:v.z/speed}:{x:-1,y:0,z:0};
  const fly=speed+closing;
  Object.assign(pilot,{x:craft.x-dir.x*40,y:craft.y-dir.y*40,z:craft.z-dir.z*40,yaw:Math.atan2(dir.x,dir.z),pitch:Math.asin(dir.y),roll:0,
    vx:dir.x*fly,vy:dir.y*fly,vz:dir.z*fly,speed:fly});
  for(let i=0;i<30 && !touched();i++)tickRegion(region,DT);
  assert.ok(touched(),'the pilot never touched the escort: '+JSON.stringify(pilot.lastCollision));
  // Back off so the hulls stop touching.
  Object.assign(pilot,{x:craft.x+dir.z*800,y:craft.y,z:craft.z-dir.x*800,vx:0,vy:0,vz:0,speed:0});
}

test('one ram is a stray hit: a warning, nobody turns on the pilot',()=>{
  const {region,world,pilot,craft}=stage();
  craft.maxHull=craft.hull=Math.max(craft.hull,5000);
  ram(region,world,pilot,craft);
  assert.match(pilot.account.lawNotice ?? '',/Watch where you.re flying/);
  assert.notEqual(craft.aggressor,'ace');
  assert.equal(turned(world).length,0);
});

test('a second ram soon after: that ship fights back',()=>{
  const {region,world,pilot,craft}=stage();
  craft.maxHull=craft.hull=Math.max(craft.hull,5000);
  ram(region,world,pilot,craft);
  tick(region,world,2);
  ram(region,world,pilot,craft);
  assert.equal(craft.aggressor,'ace','the rammed ship did not answer the second ram');
});

test('ramming a ship until it is disabled counts as an attack, the same as a disabling shot',()=>{
  const rammed=stage();
  Object.assign(rammed.craft,{shield:0,armor:0,hull:2});
  ram(rammed.region,rammed.world,rammed.pilot,rammed.craft,160);
  assert.ok(rammed.craft.disabled || rammed.craft.hull<=0,'the ram disabled the escort');
  const shot=stage();
  Object.assign(shot.craft,{shield:0,armor:0,hull:0,disabled:true});
  reactToAttack(shot.world,shot.craft,shot.pilot,2,true);
  const record=pilot=>({factions:Object.keys(pilot.account.attackedFactions ?? {}).sort(),grudge:Object.keys(pilot.account.grudge ?? {}).sort()});
  assert.ok(record(rammed.pilot).grudge.length>0,'the ram is on the pilot record');
  assert.deepEqual(record(rammed.pilot),record(shot.pilot));
});

test('a ship of the side he flies for forgives the bump, and still tells him',()=>{
  const {region,world,pilot,craft}=stage();
  craft.maxHull=craft.hull=Math.max(craft.hull,5000);pilot.account.missionSide={faction:craft.fleetFaction ?? craft.faction};
  reactToAttack(world,craft,pilot,40,false,{cause:'collision'});
  assert.match(pilot.account.lawNotice ?? '',/Watch where you.re flying/);assert.notEqual(craft.aggressor,pilot.id);
  pilot.account.lawNotice='';reactToAttack(world,craft,pilot,40,false,{});
  assert.equal(pilot.account.lawNotice,'','a stray shot is forgiven without a word');
});

test('flying into a protected freighter costs a warning, no heat and no report, however much it takes off; the same damage by gunfire is an attack',()=>{
  const bumped=stage(),shot=stage();
  for(const [each,cause] of [[bumped,'collision'],[shot,'fire']]){
    const craft=trafficContacts(each.world).find(ship=>ship.legalRole==='civilian'&&!ship.missionEntity&&ship.maxHull>0);
    assert.ok(craft,'no civilian ship in the lanes');
    reactToAttack(each.world,craft,each.pilot,full(craft)*GRUDGE_THRESHOLD*1.5,false,{cause});
    each.craft=craft;
  }
  assert.match(bumped.pilot.account.lawNotice,/Watch where you.re flying/);
  assert.deepEqual(bumped.pilot.account.localHeat ?? {},{});
  assert.ok(!bumped.craft.reportedAttackers);
  assert.ok(shot.craft.reportedAttackers?.length,'gunfire is reported');
  assert.ok(Object.values(shot.pilot.account.localHeat).some(heat=>heat>0));
  // Ramming on purpose: a second hard bump within the window counts.
  bumped.world.tick+=Math.round(2/DT);
  reactToAttack(bumped.world,bumped.craft,bumped.pilot,full(bumped.craft)*GRUDGE_THRESHOLD*1.5,false,{cause:'collision'});
  assert.ok(bumped.craft.reportedAttackers?.length,'a second ram was not reported');
});

test('bouncing along a ship is one bump, and only flying clear of her makes the next one a second ram',()=>{
  const {region,world,pilot,craft}=stage();
  craft.maxHull=craft.hull=Math.max(craft.hull,5000);
  const beside=()=>Object.assign(pilot,{x:craft.x,y:craft.y+hullBound(shipBoxes(craft))*1.2,z:craft.z,vx:0,vy:0,vz:0,speed:0});
  ram(region,world,pilot,craft);beside();
  for(let i=0;i<3/DT;i++){tickRegion(region,DT);beside();}
  ram(region,world,pilot,craft,60);
  assert.notEqual(craft.aggressor,'ace','the second touch alongside drew her fire');
  tick(region,world,2);// `ram` leaves him 800 m off
  ram(region,world,pilot,craft);
  assert.equal(craft.aggressor,'ace','a ram after flying clear is still answered');
});

test('grinding a ship down without ever leaving her side is an attack',()=>{
  const {world,pilot,craft}=stage(),hit=full(craft)*GRUDGE_THRESHOLD*.6;
  for(let i=0;i<4;i++){reactToAttack(world,craft,pilot,hit,false,{cause:'collision',again:i>0});world.tick+=Math.round(3/DT);}
  assert.equal(craft.aggressor,'ace');
});
