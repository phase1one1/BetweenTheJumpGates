import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld} from './flight.mjs';
import {getFittingOutfit,weapons} from './flight-content.mjs';
import {eliteAfterHit,eliteBeforeHit,eliteFire,eliteBeamMiss,eliteGuidance,
  eliteShieldRecoveryFactor,eliteThrustFactor,eliteAcquireTime,eliteMarksFor} from './elite-weapon-runtime.mjs';
import {eliteWindow} from './elite-state.mjs';
import {advanceShots} from './flight-combat.mjs';
import {createDrone} from './loadout-swap.mjs';

const traits=(baseId,mountId='keel')=>{
  const outfit=getFittingOutfit(baseId+'_e');
  const weapon={...weapons[outfit.weapon],id:outfit.weapon,mountId};
  const world=createWorld('epsilon');
  addPilot(world,'test','Test');
  const actor=world.pilots.get('test');
  Object.assign(actor,{x:4500,y:0,z:4500,vx:0,vy:0,vz:0});
  const target=Object.assign(createDrone('target','Target',4500,0,4800,100000,10),{vx:0,vy:0,vz:0});
  const hit=(range=100,more={},shot)=>eliteAfterHit(world,actor,weapon,target,range,{landed:true,...more},shot);
  const damage=(range=100,shot)=>eliteBeforeHit(world,actor,weapon,target,range,shot);
  return {world,actor,target,weapon,hit,damage};
};

test('Dawn Runner earns faster shots only on a sufficiently fast closing hit',()=>{
  const {world,actor,weapon,hit}=traits('pulseHead');
  actor.vz=50;hit();
  assert.equal(eliteFire(world,actor,weapon).weapon.cooldown,weapon.cooldown);
  actor.vz=120;hit();
  assert.ok(eliteFire(world,actor,weapon).weapon.cooldown<weapon.cooldown);
  world.tick+=125;
  assert.equal(eliteFire(world,actor,weapon).weapon.cooldown,weapon.cooldown);
});

test('Far Witness marks its contact for its wing and buffs only the tracked target',()=>{
  const {world,actor,target,weapon,hit,damage}=traits('surveyLance');
  addPilot(world,'wing','Wing');
  const wing=world.pilots.get('wing');
  addPilot(world,'enemy','Enemy');
  const enemy=world.pilots.get('enemy');
  hit(weapon.range*.65);
  assert.ok(damage(weapon.range*.65).weapon.damage>weapon.damage);
  assert.equal(eliteBeforeHit(world,actor,weapon,{...target,id:'different'},100).weapon.damage,weapon.damage);
  assert.equal(eliteMarksFor(world,wing)[0].id,target.id);
  assert.deepEqual(eliteMarksFor(world,enemy,[actor.id]),[]);
  world.tick+=305;
  assert.deepEqual(eliteMarksFor(world,wing),[]);
});

test('Court Reckoning keeps its three opening shots through a long approach and Steadfast Light expires during a held beam',()=>{
  const court=traits('houseEmitter');
  eliteFire(court.world,court.actor,court.weapon);
  court.world.tick+=300;
  for(let i=0;i<3;i++){
    assert.ok(eliteFire(court.world,court.actor,court.weapon).weapon.damage>court.weapon.damage);
    court.world.tick+=5;
  }
  assert.equal(eliteFire(court.world,court.actor,court.weapon).weapon.damage,court.weapon.damage);
  const steadfast=traits('rangerNeutronHead');
  eliteFire(steadfast.world,steadfast.actor,steadfast.weapon);
  steadfast.world.tick+=95;
  const pulse=eliteFire(steadfast.world,steadfast.actor,steadfast.weapon);
  assert.ok(steadfast.damage(200,pulse.shot).weapon.damage>steadfast.weapon.damage);
  steadfast.world.tick+=95;
  assert.equal(steadfast.damage(200,pulse.shot).weapon.damage,steadfast.weapon.damage);
});

test('Stonewake applies its timed damage to ore and Near Ember rewards the inner range',()=>{
  const quarry=traits('heavyParticle'),rock={id:'rock',oreRock:true};
  const first=eliteBeforeHit(quarry.world,quarry.actor,quarry.weapon,rock,200).weapon.rockDamage;
  eliteAfterHit(quarry.world,quarry.actor,quarry.weapon,rock,200,{landed:true});
  assert.equal(first,eliteBeforeHit(quarry.world,quarry.actor,quarry.weapon,rock,200).weapon.rockDamage);
  assert.ok(eliteBeforeHit(quarry.world,quarry.actor,quarry.weapon,rock,200).weapon.rockDamage>
    eliteBeforeHit(quarry.world,quarry.actor,quarry.weapon,quarry.target,200).weapon.rockDamage);
  const ember=traits('closeEscort');
  ember.hit(ember.weapon.range*.6);
  assert.equal(ember.damage().weapon.damage,ember.weapon.damage);
  ember.hit(ember.weapon.range*.2);
  assert.ok(ember.damage().weapon.damage>ember.weapon.damage);
});

test('Fine Severance requires all three pulses, and Silent Judgment requires sustained armor contact',()=>{
  const threaded=traits('precisionEmitter');
  eliteFire(threaded.world,threaded.actor,threaded.weapon);
  threaded.hit();
  eliteBeamMiss(threaded.world,threaded.actor,threaded.weapon);
  threaded.hit();threaded.hit();
  assert.equal(eliteThrustFactor(threaded.target),1);
  eliteFire(threaded.world,threaded.actor,threaded.weapon);
  threaded.hit();threaded.hit();threaded.hit();
  assert.ok(eliteThrustFactor(threaded.target)<1);
  assert.equal(threaded.damage().weapon.damage,threaded.weapon.damage);
  eliteFire(threaded.world,threaded.actor,threaded.weapon);
  assert.ok(threaded.damage().weapon.damage>threaded.weapon.damage);
  assert.equal(eliteBeforeHit(threaded.world,threaded.actor,threaded.weapon,{id:'other',hull:10},100).weapon.damage,threaded.weapon.damage);
  eliteFire(threaded.world,threaded.actor,threaded.weapon);
  assert.equal(threaded.damage().weapon.damage,threaded.weapon.damage);
  const vorlon=traits('vorlonLanceHead');
  for(let i=0;i<30;i++){
    vorlon.world.tick++;
    vorlon.hit(100,{armor:true},{sustained:true,contactSeconds:1/30});
  }
  assert.ok(eliteThrustFactor(vorlon.target)<1);
});

test('Long Verdict and Swallowtail retain their conditional bonuses while Distant Bell has flat impact damage',()=>{
  const rail=traits('railgun');
  assert.equal(rail.damage(4200,{eliteFullyCharged:false}).weapon.damage,rail.weapon.damage);
  assert.ok(rail.damage(3900,{eliteFullyCharged:true,rangeM:4200}).weapon.damage>rail.weapon.damage);
  const light=traits('lightLauncher');
  assert.equal(light.damage().weapon.damage,light.weapon.damage);
  light.target.vx=110;
  assert.ok(light.damage().weapon.damage>light.weapon.damage);
  const bell=traits('heavyLauncher');
  assert.equal(bell.damage(3900,{rangeM:3950}).weapon.damage,bell.weapon.damage);
  assert.equal(bell.damage(3900,{rangeM:4100}).weapon.damage,bell.weapon.damage);
});

test('Distant Bell keeps direct damage at long range and reduces ordinary splash by a fifth',()=>{
  const impacts=(base)=>{
    const {world,actor,target}=traits('heavyLauncher');
    Object.assign(target,{x:5500,y:0,z:9500,shield:0,armor:0});
    const bystander=Object.assign(createDrone('wing-hull','Wing hull',5860,0,9500,100000,12),{shield:0,armor:0});
    world.targets=[target,bystander];
    world.shots=[{id:99,ownerId:actor.id,weaponId:base,primitive:'guided_projectile',kind:'missile',
      x:5500,y:0,z:9470,speed:900,range:12000,traveled:4300,interceptHealth:9,direction:{x:0,y:0,z:1},mountId:'rack'}];
    advanceShots(world,.1);
    return [100000-target.hull,100000-bystander.hull];
  };
  const regular=impacts('heavyLauncher_uWeapon'),elite=impacts('heavyLauncher_eWeapon');
  assert.ok(regular[0]>0 && regular[1]>0);
  assert.equal(elite[0],regular[0]);
  assert.ok(Math.abs(elite[1]-regular[1]*.8)<1e-6);
});

test('Afterlight turns the next two rounds faster and Cold Pursuit rewards reacquiring the original contact',()=>{
  const rack=traits('missileRack');rack.hit();
  const following=eliteFire(rack.world,rack.actor,rack.weapon);
  assert.ok(following.shot.eliteTurnFactor>1);
  assert.ok(eliteFire(rack.world,rack.actor,rack.weapon).shot.eliteTurnFactor>1);
  assert.equal(eliteFire(rack.world,rack.actor,rack.weapon).shot,undefined);
  const pike=traits('mediumLauncher'),shot={x:0,y:0,z:0,direction:{x:0,y:0,z:1},eliteTracking:true,traveled:0,range:5000,lockId:pike.target.id};
  assert.equal(eliteGuidance(pike.world,pike.actor,pike.weapon,shot,undefined).target,undefined);
  assert.equal(pike.damage(100,shot).weapon.damage,pike.weapon.damage);
  const target={x:0,y:0,z:1000};
  const locked=eliteGuidance(pike.world,pike.actor,pike.weapon,shot,target);
  assert.equal(locked.target,target);assert.ok(locked.weapon.turnRate>pike.weapon.turnRate);
  assert.ok(pike.damage(100,shot).weapon.damage>pike.weapon.damage);
  assert.equal(pike.damage(100,{...shot,lockId:'other'}).weapon.damage,pike.weapon.damage);
  pike.world.tick+=95;
  assert.equal(eliteGuidance(pike.world,pike.actor,pike.weapon,shot,target).weapon.turnRate,pike.weapon.turnRate);
});

test('Nial’s Reach, Anla’s Answer and Verdant Glint activate only from their selected impact conditions',()=>{
  const nial=traits('nialFusion');
  nial.hit();assert.equal(nial.damage().weapon.damage,nial.weapon.damage);
  nial.hit(nial.weapon.range*.7);assert.ok(nial.damage().weapon.damage>nial.weapon.damage);
  const anla=traits('rangerFusionHead');
  anla.hit();anla.hit();
  assert.equal(anla.damage().weapon.damage,anla.weapon.damage);
  anla.hit();assert.ok(anla.damage().weapon.damage>anla.weapon.damage);
  const glint=traits('vorlonSparkHead');
  glint.hit(100,{shield:false});assert.equal(glint.damage().weapon.shieldDamageFactor,1);
  glint.hit(100,{shield:true});assert.equal(glint.damage().weapon.shieldDamageFactor,1.45);
  assert.equal(glint.damage().weapon.damage,glint.weapon.damage);
});

test('Watchfire reacts to a new incoming lock and returns to its slower baseline at expiry',()=>{
  const {world,actor,weapon}=traits('defenseLaser');
  const acquisition=()=>eliteAcquireTime(world,actor,weapon,true,.12);
  assert.ok(acquisition()<weapon.acquireSeconds);
  world.tick+=92;
  assert.equal(acquisition(),weapon.acquireSeconds);
  assert.ok(eliteWindow(world,actor,weapon.eliteId,weapon.mountId).hadLock);
});

test('Prism Lock rewards its own mount on the marked ship, with no stacking or refresh by another wing member',()=>{
  const {world,actor,weapon,target,hit}=traits('laserHead');
  hit();hit();hit();
  assert.equal(eliteShieldRecoveryFactor(target),.5);
  assert.ok(eliteBeforeHit(world,actor,weapon,target,100).weapon.damage>weapon.damage);
  assert.equal(eliteBeforeHit(world,actor,weapon,{id:'other',hull:10},100).weapon.damage,weapon.damage);
  assert.equal(eliteBeforeHit(world,actor,{...weapon,mountId:'other'},target,100).weapon.damage,weapon.damage);
  addPilot(world,'second','Second');
  const second=world.pilots.get('second');
  world.tick+=80;
  for(let i=0;i<3;i++)eliteAfterHit(world,second,weapon,target,100,{landed:true});
  assert.equal(second.account.eliteCooldowns,undefined);
  world.tick+=20;
  assert.equal(eliteShieldRecoveryFactor(target),1);
  for(let i=0;i<3;i++)eliteAfterHit(world,second,weapon,target,100,{landed:true});
  assert.equal(eliteShieldRecoveryFactor(target),1);
  world.tick+=190;
  assert.equal(eliteBeforeHit(world,actor,weapon,target,100).weapon.damage,weapon.damage);
  for(let i=0;i<3;i++)eliteAfterHit(world,second,weapon,target,100,{landed:true});
  assert.equal(eliteShieldRecoveryFactor(target),.5);
  assert.ok(actor.account.eliteCooldowns.laserHead_e>0);
});
