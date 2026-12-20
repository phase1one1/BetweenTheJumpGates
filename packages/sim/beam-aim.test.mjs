import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,snapshot} from './flight.mjs';
import {createAttention} from './pilot-attention.mjs';
import {createCombatTelemetry} from './combat-telemetry.mjs';
import {fireTrafficWeapon} from './npc-firing.mjs';
import {describeLoadout,weapons} from './flight-content.mjs';
import {advanceShots,createDrone,fireMount} from './flight-combat.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {traceBeam,launchSustainedBeam} from './combat-strike.mjs';
import {launchFrame} from './combat-math.mjs';
import {beamCone,beamRadiusAt,BEAM_AIM_CAP} from './beam-aim.mjs';
import {rangerFitId} from './white-star.mjs';

const dt=1/30;
const at=(id,weapon)=>({...weapon,id});
function scene(){
  const world=createWorld();
  addPilot(world,'ranger','Ranger',describeLoadout(rangerFitId).id);
  const pilot=world.pilots.get('ranger');
  Object.assign(pilot,{x:0,y:0,z:0,yaw:0,pitch:0,roll:0,capacitor:1000});
  return {world,pilot};
}
function drone(world,id,x,z,hp=4000){
  const d=createDrone(id,id,x,0,z,hp,12);
  Object.assign(d,{shield:0,maxShield:0,armor:0,maxArmor:0});
  world.targets.push(d);
  return d;
}
// Largest sideways miss (metres) at which a beam fired down +z from the origin still strikes a hull `distance` metres away.
function reach(weapon,distance,ownerIsNpc=true){
  let low=0,high=200;
  for(let i=0;i<24;i++){
    const {world}=scene();
    const mid=(low+high)/2;
    drone(world,'t',mid,distance);
    const hit=traceBeam(world,ownerIsNpc?'npc-x':'ranger',{x:0,y:0,z:0},{x:0,y:0,z:1},distance+200,weapon,undefined,world.targets);
    if(hit.target)low=mid;else high=mid;
  }
  return low;
}

test('beam classes widen with range and are capped',()=>{
  const light=beamCone({primitive:'beam',radius:.2}),heavy=beamCone(fleetWeapons.sharlinNeutron);
  assert.ok(heavy.base>beamCone(fleetWeapons.vorlonFighterBeam).base && beamCone(fleetWeapons.vorlonFighterBeam).base>light.base);
  assert.ok(beamRadiusAt(heavy,2000)>beamRadiusAt(heavy,500));
  assert.equal(beamRadiusAt(heavy,1e6),BEAM_AIM_CAP);
  assert.equal(beamCone({primitive:'projectile',radius:1}),undefined,'projectiles keep their fixed radius');
});

test('a few metres of miss at 1 km now hits with a medium or heavy beam, and the tolerance is an angle',()=>{
  const medium=at('vorlonFighterBeam',fleetWeapons.vorlonFighterBeam),heavy=at('sharlinNeutron',fleetWeapons.sharlinNeutron);
  const fixed=at('old',{...fleetWeapons.vorlonFighterBeam,primitive:'projectile'});
  const hull=reach(fixed,1000); // the hull alone plus the old fixed radius
  const m500=reach(medium,500),m1000=reach(medium,1000),m2000=reach(medium,2000),h1000=reach(heavy,1000);
  const note=JSON.stringify({hull,m500,m1000,m2000,h1000});
  assert.ok(m1000>hull+3,'medium reach beats the old fixed radius '+note);
  assert.ok(h1000>m1000,note);
  // Same angle: the extra tolerance per metre of range is the class slope, and a miss beyond the cone still misses.
  const slope=(m2000-m500)/1500;
  assert.ok(Math.abs(slope-beamCone(medium).slope)<.0015,'slope '+note);
  assert.ok(m1000-hull<beamRadiusAt(beamCone(medium),1000)*1.5,'bounded cone '+note);
});

test('players and NPCs share the hit width (a player beam is no narrower than its class)',()=>{
  const medium=at('vorlonFighterBeam',fleetWeapons.vorlonFighterBeam);
  assert.ok(reach(medium,1000,false)>=reach(medium,1000,true)-.01);
});

test('a nearer hull still blocks a farther one',()=>{
  const {world}=scene();
  const near=drone(world,'near',4,600),far=drone(world,'far',0,1400);
  const hit=traceBeam(world,'npc-x',{x:0,y:0,z:0},{x:0,y:0,z:1},2000,at('sharlinNeutron',fleetWeapons.sharlinNeutron),undefined,world.targets);
  assert.equal(hit.target,near);assert.ok(hit.range<700&&far.hull===far.maxHull);
});

test('slow fleet beams are held pulses of about 0.4 s with unchanged damage and cycle',()=>{
  for(const id of ['vorlonFighterBeam','sharlinNeutron','torothaFusion','vorlonTransportBeam']){
    const weapon=fleetWeapons[id];
    assert.equal(weapon.beamSeconds,.4,id);
    assert.ok(weapon.cooldown>weapon.beamSeconds,id);
  }
  assert.equal(fleetWeapons.vorlonFighterBeam.damage,30);
  assert.equal(fleetWeapons.vorlonFighterBeam.cooldown,3.2);
  assert.equal(fleetWeapons.torothaFusion.damage,16);
});

test('a player-fired vorlon fighter beam holds 0.4 s through the shared sustained path and delivers its whole damage',()=>{
  const {world,pilot}=scene();
  const weapon=at('vorlonFighterBeam',fleetWeapons.vorlonFighterBeam);
  // 6 m off the bore at 600 m: a miss for a fixed 1.5 m radius, a hit inside the medium cone.
  const target=drone(world,'t',6,600);
  launchSustainedBeam(world,launchFrame(pilot,[0,0,0]),pilot.id,weapon,{muzzle:[0,0,0],sourceHullId:pilot.hullId,ownerGeneration:pilot.account.shipGeneration||0});
  let ticks=0;
  while(world.shots.some(s=>s.sustained)&&ticks<100){advanceShots(world,dt);ticks++;}
  assert.ok(ticks>=11&&ticks<=14,'held '+ticks+' ticks');
  assert.ok(Math.abs(target.maxHull-target.hull-weapon.damage)<1,'delivered '+(target.maxHull-target.hull));
});

function beamReplay(shield){
  const {world,pilot}=scene(),target=drone(world,'shielded',0,600);
  const weapon=at('vorlonFighterBeam',fleetWeapons.vorlonFighterBeam);
  // Friendly hits count actual contacts. A cosmetic break must not add one.
  Object.assign(target,{shield,maxShield:shield,missionEntity:true,missionHostile:false});
  const telemetry=createCombatTelemetry(),region=new Map([[world.systemId,world]]);
  telemetry.sample(region,dt);
  const attention=createAttention({attention:false}),seen=new Map();
  launchSustainedBeam(world,launchFrame(pilot,[0,0,0]),pilot.id,weapon,{muzzle:[0,0,0],sourceHullId:pilot.hullId,ownerGeneration:pilot.account.shipGeneration||0});
  const observations=[];
  for(let i=0;i<7;i++){
    world.tick++;
    advanceShots(world,dt);
    telemetry.sample(region,dt);
    attention.observe({pilot:target,world,hostiles:[pilot],t:world.tick*dt});
    observations.push(attention.record(pilot.id).firedAtMe);
    for(const hit of snapshot(world).impacts)if(hit.shieldBreak)seen.set(hit.id,hit);
  }
  const events=snapshot(world).impacts;
  const gameplay={serial:world.serial,ids:world.impacts.map(hit=>hit.id),observations,friendlyHits:telemetry.finish()[0].friendlyHits};
  // The next NPC rail shot seeds its aim error from the shared serial.
  Object.assign(target,{z:180,yaw:Math.PI,pitch:0,roll:0,vx:0,vy:0,vz:0});
  fireTrafficWeapon(world,target,pilot,{...weapons.tungstenRail,id:'tungstenRail',battery:[{id:'test',offset:[0,0,0]}]});
  const shot=world.shots.at(-1);
  assert.equal(shot.weaponId,'tungstenRail');
  gameplay.direction=shot.direction;
  return {world,target,gameplay,events,breaks:[...seen.values()]};
}

test('muted shield loss is visible once without changing subsequent aim, attention or telemetry',()=>{
  const control=beamReplay(400),loss=beamReplay(4);
  assert.equal(control.breaks.length,0);
  assert.equal(loss.target.shield,0);
  assert.ok(loss.target.hull<loss.target.maxHull);
  assert.deepEqual(loss.gameplay,control.gameplay);
  assert.ok(loss.gameplay.friendlyHits>0);
  assert.equal(loss.breaks.length,1);
  const [hit]=loss.breaks;
  assert.equal(hit.targetId,loss.target.id);
  assert.ok(hit.id<0 && !('expiresAt' in hit));
  assert.deepEqual(loss.events.map(event=>event.id),[loss.gameplay.ids[0],hit.id,loss.gameplay.ids[1]]);
  for(let i=0;i<10;i++){loss.world.tick++;advanceShots(loss.world,dt);}
  assert.ok(!snapshot(loss.world).impacts.some(event=>event.id===hit.id));
});

test('an unmuted shield break stays on its normal gameplay contact',()=>{
  const {events,breaks,gameplay}=beamReplay(1);
  assert.equal(breaks.length,1);
  assert.equal(breaks[0].id,gameplay.ids[0]);
  assert.deepEqual(events.map(event=>event.id),gameplay.ids);
});

test('a piercing beam keeps a bounded set of distinct visual breaks, even in a crowd',()=>{
  const {world,pilot}=scene();
  for(let i=0;i<140;i++){
    const target=drone(world,'stack-'+i,0,600);
    target.shield=target.maxShield=4;
  }
  const weapon=at('vorlonFighterBeam',fleetWeapons.vorlonFighterBeam);
  launchSustainedBeam(world,launchFrame(pilot,[0,0,0]),pilot.id,weapon,{muzzle:[0,0,0],sourceHullId:pilot.hullId,ownerGeneration:pilot.account.shipGeneration||0});
  for(let i=0;i<3;i++){world.tick++;advanceShots(world,dt);}
  const breaks=snapshot(world).impacts.filter(hit=>hit.shieldBreak);
  assert.equal(breaks.length,128);
  assert.equal(new Set(breaks.map(hit=>hit.id)).size,breaks.length);
  assert.equal(new Set(breaks.map(hit=>hit.targetId)).size,breaks.length);
  assert.equal(world.impacts.filter(hit=>hit.shieldBreak).length,0);
});

test('the starter Lumen keeps its pulse and only gains the small light cone',()=>{
  const lumen=weapons.lumen;
  assert.ok(lumen,'the Lumen is a real weapon');
  assert.equal(lumen.beamSeconds,undefined);
  assert.equal(beamCone(lumen).base,Math.max(1.5,lumen.radius));
});
