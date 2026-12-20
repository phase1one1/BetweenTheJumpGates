// Weapons balance, owner feedback 2026-11-27: longer unguided-projectile reach with one general falloff, and the
// point-defense split (laser limited by power, ammo gun fast and cheap, ship fire only on primary plus a selection).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {applyHit,createDrone,launchLaneMissile} from './flight-combat.mjs';
import {fleetWeapons} from './faction-fleet.mjs';
import {serviceOrder} from './port-services.mjs';
import {resolvePilotLoadout,weapons} from './flight-content.mjs';
import {mountControl} from './mount-controls.mjs';
import {projectileFalloff,rateProjectile} from './projectile-falloff.mjs';
import {railgunRange} from './accelerator-rating.mjs';
import catalog from './outfit-catalog.json' with {type:'json'};
import {pinReferencePointDefense} from './point-defense-reference.mjs';
pinReferencePointDefense({keepShipCooldown:true}); // engine bookkeeping test: certain hits and the previous lock and cycle times (owner 2026-11-29)

const bigTarget=()=>{const t=createDrone('t','T',0,0,0,1e9,10);Object.assign(t,{shield:1e9,maxShield:1e9});return t;};
const dealt=(weapon,range)=>{const t=bigTarget();applyHit(t,weapon,range,{x:0,y:0,z:0});return 1e9-t.shield;};

const projectileGuns=['pulse','rapier','quarry','talon'];
const newRange={pulse:3000,rapier:2400,quarry:3000,talon:1500};

test('unguided projectile guns reach about twice as far as before (1.9-2x)',()=>{
  const before={pulse:1560,rapier:1220,quarry:1600,talon:820};
  for(const id of projectileGuns){
    assert.equal(weapons[id].range,newRange[id],id);
    const factor=newRange[id]/before[id];assert.ok(factor>=1.8&&factor<=2.1,id+' x'+factor.toFixed(2));
  }
});

test('general falloff: full damage to 70 % of range, linear to 40 % at maximum range, for every player projectile gun',()=>{
  const seen=[];
  for(const [id,weapon] of Object.entries(weapons)){
    if(weapon.primitive!=='projectile' || weapon.pointDefense || Object.hasOwn(fleetWeapons,id) || !(weapon.range>0))continue;
    if(!/^(pulse|rapier|quarry|talon)/.test(id))continue; // the four player guns and their graded copies
    seen.push(id);
    const full=dealt(weapon,0);
    assert.ok(Math.abs(dealt(weapon,weapon.range*.7)-full)<1e-6,id+' full at 70 %');
    assert.ok(Math.abs(dealt(weapon,weapon.range*.3)-full)<1e-6,id+' full inside');
    assert.ok(Math.abs(dealt(weapon,weapon.range)/full-.4)<1e-6,id+' 40 % at max range');
    assert.ok(Math.abs(dealt(weapon,weapon.range*.85)/full-.7)<1e-6,id+' linear halfway');
  }
  assert.ok(seen.length>=4,'checked '+seen.join());
});

test('the rule is one function of the profile, not per-weapon tuning',()=>{
  const gun={primitive:'projectile',range:1000,fullRange:100,endDamage:.9,falloffRange:500,falloffDamage:.5};
  const rated=rateProjectile(gun);
  assert.deepEqual([rated.fullRange,rated.endDamage,rated.falloffRange],[1000*projectileFalloff.fullFraction,projectileFalloff.endDamage,undefined]);
  for(const other of [{primitive:'beam',range:1000,fullRange:100,endDamage:.9},{primitive:'guided_projectile',range:1000,fullRange:100,endDamage:.9},
    {primitive:'burst_projectile',pointDefense:true,range:420,fullRange:240,endDamage:1}])assert.equal(rateProjectile(other),other);
});

test('point-defense interception envelopes are unchanged by the longer primary and secondary ranges',()=>{
  assert.equal(weapons.tungstenRail.range,railgunRange);
  assert.equal(weapons.laserPointDefense.range,490);
  assert.equal(weapons.minigunPointDefense.range,420);
});

test('NPC unguided projectiles keep their range and falloff',()=>{
  const exceptions={vorchanPlasma:[2600,1300,.65],b5GridPulse:[4100,3100,.65]};
  for(const [id,gun] of Object.entries(fleetWeapons)){
    if(gun.primitive!=='projectile')continue;
    assert.deepEqual([gun.range,gun.fullRange,gun.endDamage],exceptions[id] ?? [1440,720,.65],id);
  }
});

test('catalog data: rail, launcher and laser profiles match simulation reach',()=>{
  assert.equal(catalog.pulseHead.weaponProfile.range,3000);
  assert.equal(catalog.railgun.weaponProfile.range,weapons.tungstenRail.range);
  assert.equal(catalog.lightLauncher.weaponProfile.range,weapons.lightGuided.range);
  assert.equal(catalog.laserHead.weaponProfile.range,weapons.lumen.range);
});

// ---- point defense ------------------------------------------------------------------------------------------------------------------

function setup(outfit,droneZ=4680){
  const world=createWorld('epsilon');addPilot(world,'pilot','Pilot');const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=500;
  serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:outfit},world);
  if(outfit==='defenseMinigun')serviceOrder(pilot,{id:2,action:'rearm',quantity:240},world);
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
  const drone=createDrone('target','Target',4500,0,droneZ,200,15);
  Object.assign(drone,{shield:1e6,maxShield:1e6,hull:1e6,maxHull:1e6,armor:0,maxArmor:0,responseDelay:1e9});
  world.targets=[drone];return {world,pilot,drone,pd:0,seen:new Set(),seq:0};
}
// The stock chin Lumen shares the primary trigger: muted so only the turret is measured.
const mute=c=>{const fit=resolvePilotLoadout(c.pilot);for(const gun of fit.weaponGroups.primary)mountControl(c.pilot,fit,gun).cooldown=999;};
function step(c,fields={}){
  setInput(c.world,c.pilot.id,{seq:++c.seq,...fields});mute(c);tick(c.world,1/30);
  for(const s of c.world.shots)if(s.ownerId===c.pilot.id && weapons[s.weaponId]?.pointDefense && !c.seen.has(s.id)){c.seen.add(s.id);c.pd++;}
}
const hold={fire:true,pdTarget:'targets:target'};
const run=(c,seconds,fields)=>{for(let i=0;i<seconds*30;i++){step(c,fields);c.drone.aggressor=c.pilot.id;}};

// Owner 2026-11-29: the rotary's ship fire slows to 0.16 s (it keeps a missile reserve), so it out-fires the laser by 1.25x, not 2.5x.
test('ammo point defense still out-fires the laser turret on a ship, by its shorter ship-fire cycle',()=>{
  const laser=weapons.laserPointDefense,gun=weapons.minigunPointDefense;
  assert.ok(laser.cooldown/gun.shipCooldown>=1.2,'cooldown ratio '+laser.cooldown/gun.shipCooldown);
  const a=setup('defenseMinigun'),b=setup('defenseLaser');
  run(a,3,hold);run(b,3,hold);
  assert.ok(a.pd>b.pd*1.15,'minigun '+a.pd+' vs laser '+b.pd+' shots in 3 s');
});

test('laser point defense is limited by power; ammo point defense drains rounds and almost no energy',()=>{
  const laser=setup('defenseLaser'),gun=setup('defenseMinigun');
  const startCap=laser.pilot.capacitor,startAmmo=gun.pilot.ammo,startGunCap=gun.pilot.capacitor;
  run(laser,20,hold);run(gun,20,hold);
  // Laser: the cooldown alone would allow 100 shots in 20 s; the capacitor gives far fewer.
  assert.ok(laser.pd<60,'laser shots '+laser.pd);
  assert.ok(laser.pd*laser.pilot.capacitor>=0 && laser.pilot.capacitor<startCap*.35,'laser capacitor drained to '+laser.pilot.capacitor);
  // Ammo gun: runs at its cooldown, spends one round per shot, and costs only a nominal energy per shot.
  assert.ok(gun.pd>=80,'minigun shots '+gun.pd);
  assert.equal(startAmmo-gun.pilot.ammo,gun.pd,'one round per shot');
  assert.ok(gun.pilot.capacitor>startGunCap*.9,'minigun capacitor stays near full: '+gun.pilot.capacitor);
  assert.ok(weapons.minigunPointDefense.energyCost*10<=weapons.laserPointDefense.energyCost,'nominal energy cost');
});

test('both turrets are useful in ship combat: long enough reach, damage falling off with range',()=>{
  for(const [outfit,id,reach] of [['defenseLaser','laserPointDefense',1200],['defenseMinigun','minigunPointDefense',900]]){
    const w=weapons[id];assert.equal(w.shipRange,reach);assert.ok(w.shipRange>w.range*1.9,id+' ship reach well beyond interception');
    const near=setup(outfit,4500+200),far=setup(outfit,4500+w.shipRange*.95),out=setup(outfit,4500+w.shipRange+120);
    for(const c of [near,far,out]){c.shield0=c.drone.shield;run(c,2,hold);}
    assert.ok(near.pd>0&&far.pd>0,outfit+' fires near and far');
    assert.equal(out.pd,0,outfit+' does not fire beyond its ship range');assert.equal(out.drone.shield,out.shield0);
    const perShotNear=(near.shield0-near.drone.shield)/near.pd,perShotFar=(far.shield0-far.drone.shield)/far.pd;
    assert.ok(perShotFar<perShotNear*.8&&perShotFar>0,outfit+' falloff '+perShotFar+' vs '+perShotNear);
  }
});

test('point defense ignores ships unless the primary trigger is held AND a ship is selected',()=>{
  for(const outfit of ['defenseLaser','defenseMinigun']){
    const c=setup(outfit);
    run(c,1.5,{});                                         // aggressor in view, nothing held
    run(c,1.5,{pdTarget:'targets:target'});                // selected, trigger not held
    run(c,1.5,{fire:true});                                // trigger held, nothing selected
    run(c,1.5,{kinetic:true,pdTarget:'targets:target'});   // the secondary trigger no longer fires at ships
    assert.equal(c.pd,0,outfit+' fired '+c.pd);assert.equal(c.drone.shield,1e6);
    run(c,1.5,hold);
    assert.ok(c.pd>0&&c.drone.shield<1e6,outfit+' fires once both are true');
    const before=c.pd;run(c,1,{pdTarget:'targets:target'});assert.equal(c.pd,before,outfit+' stops when the trigger is released');
  }
});

test('point defense still auto-fires at incoming missiles with no input at all',()=>{
  for(const outfit of ['defenseLaser','defenseMinigun']){
    const c=setup(outfit);c.drone.aggressor=c.pilot.id;
    assert.ok(launchLaneMissile(c.world,{id:'raider',x:4500,y:0,z:4300},c.pilot));
    const missile=c.world.shots.at(-1);
    for(let i=0;i<90&&c.world.shots.includes(missile);i++)step(c,{});
    assert.ok(!c.world.shots.includes(missile),outfit+' intercepts the missile on its own');
    assert.ok(c.pd>0);assert.equal(c.pilot.shield,c.pilot.maxShield,'nothing got through');
  }
});

// ---- projectile hit near maximum range, through the real flight loop ------------------------------------------------------------------

test('a Twin-grid pulse hit near maximum range does about 47 % of the damage of a close hit',()=>{
  const damageAt=distance=>{
    const world=createWorld('epsilon');addPilot(world,'pilot','Pilot');const pilot=world.pilots.get('pilot');
    Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=500;
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'pulseHead'},world);
    Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
    const drone=createDrone('target','Target',4500,0,4500+distance,200,40);
    Object.assign(drone,{shield:1e6,maxShield:1e6,armor:0,maxArmor:0,hull:1e6,maxHull:1e6,responseDelay:1e9,vx:0,vy:0,vz:0});
    world.targets=[drone];
    for(let i=1;i<=330&&drone.shield===1e6;i++){setInput(world,'pilot',{seq:i,fire:true});tick(world,1/30);drone.aggressor=null;}
    return 1e6-drone.shield;
  };
  const close=damageAt(400),far=damageAt(2850);
  assert.ok(close>0&&far>0,'both hit '+close+' '+far);
  const expected=1-(1-projectileFalloff.endDamage)*((2850-2100)/(3000-2100));
  assert.ok(Math.abs(far/close-expected)<.03,'ratio '+(far/close).toFixed(3)+' expected '+expected.toFixed(3));
});
