import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {rechargeNpcs,trainingResponse} from './flight-combat.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {trafficWeapon} from './flight-traffic.mjs';
import {launchRaider} from './raider-encounters.mjs';
import {weapons} from './flight-content.mjs';
import equipment from './flight-equipment.json' with {type:'json'};
import catalog from './outfit-catalog.json' with {type:'json'};
import {driveCapability} from './outfit-performance.mjs';
import {NPC_ALLOCATION,analogueCost,analogueProfile,npcAnalogues,npcCooldown,npcRecharge,npcWeaponPower,rechargeNpcCapacitors} from './npc-energy.mjs';
import {capitalScale} from './capital-hulls.mjs';
import {describeLoadout} from './flight-content.mjs';
import {launchLaneMissile} from './flight-combat.mjs';
import {npcGroupsFor} from './npc-weapon-groups.mjs';

const dt=1/30;
function duel(hullId,{distance=600,capacitor,craftExtra={}}={}){
  const world=createWorld('new_harbor');addPilot(world,'victim','Target');
  const pilot=world.pilots.get('victim');
  Object.assign(pilot,{x:4800,y:1500,z:4500,shield:1e9,maxShield:1e9});
  const craft={id:'attacker',kind:'escort',hullId,x:4800,y:1500,z:4500-distance,yaw:0,pitch:0,roll:0,
    hull:fleetFits[hullId].hull,aggressor:pilot.id,responseDelay:0,...craftExtra};
  if(capacitor!==undefined)craft.capacitor=capacitor;
  Object.assign(world,{traffic:[craft],targets:[],ambientTraffic:[],raiders:[],fleetWaves:[],sites:[]});
  return {world,pilot,craft};
}
const shotsOf=(world,weaponId)=>world.shots.filter(s=>s.weaponId===weaponId).length;

test('NPC power allocation and recharge are the player default', () => {
  const world=createWorld('new_harbor');addPilot(world,'p','P','kestrel-interceptor');
  const player=world.pilots.get('p');
  assert.deepEqual(NPC_ALLOCATION,player.allocation);
  const fighter={hullId:'frazi'};
  assert.equal(npcWeaponPower(fighter),driveCapability(NPC_ALLOCATION,equipment.hulls.kestrel.drive).weaponPower);
  assert.equal(npcWeaponPower(fighter),player.weaponPower);
  assert.equal(npcRecharge(fighter),5+15*player.weaponPower);
  const big={hullId:'hyperion'}; // non-capital large hull: Meridian drive (capitals are derived, see below)
  assert.equal(npcWeaponPower(big),driveCapability(NPC_ALLOCATION,equipment.hulls.meridian.drive).weaponPower);
  assert.equal(npcCooldown(fighter,{cooldown:1}),1/(.83+player.weaponPower*.32));
});

test('every NPC weapon costs capacitor in line with its player-catalog analogue', () => {
  const player={pulse:catalog.pulseHead.weaponProfile,rapier:equipment.weapons.rapier,quarry:equipment.weapons.quarry,
    lumen:catalog.laserHead.weaponProfile,lance:catalog.surveyLance.weaponProfile,thread:equipment.weapons.thread,
    mediumMissile:catalog.mediumLauncher.weaponProfile};
  for(const [id,weapon] of Object.entries(fleetWeapons)){
    if(weapon.chargeSeconds){assert.equal(weapon.energyCost,weapon.damage/4,id);continue;}
    const key=npcAnalogues[id],analogue=player[key];
    assert.ok(analogue,id+' has an analogue');
    assert.ok(weapon.energyCost>0,id+' costs energy');
    assert.equal(weapon.primitive==='beam',analogue.primitive==='beam',id+' primitive');
    // energy per damage point matches the player weapon (rounded to 0.01)
    assert.ok(Math.abs(weapon.energyCost/weapon.damage-analogue.energyCost/analogue.damage)<.01/weapon.damage+1e-9,id);
  }
  // An NPC weapon with the analogue's own damage costs exactly what the player's does.
  for(const [key,analogue] of Object.entries(player)){
    // Player projectile profiles are rated (70 % / 40 % falloff, projectile-falloff.mjs); energy and damage are what the NPC cost follows.
    for(const field of ['primitive','damage','energyCost'])assert.equal(analogueProfile(key)[field],analogue[field],key+'.'+field);
    assert.equal(analogueCost(key,analogue.damage),analogue.energyCost,key);
  }
  assert.equal(weapons.trainer.energyCost,analogueCost('lumen',weapons.trainer.damage));
});

test('an NPC with an empty capacitor does not fire and keeps its trigger ready', () => {
  const {world,craft}=duel('frazi',{capacitor:0});
  for(let i=0;i<30;i++){world.tick++;trainingResponse(world,dt);}
  assert.equal(world.shots.length,0);
  assert.ok(craft.responseDelay<=0,'cooldown was not reset as if it had fired');
  assert.equal(craft.capacitor,0);
});

test('an NPC fires again once the capacitor has recharged to the shot cost', () => {
  // Starfury: a hull with no extra weapon groups (the Frazi's missile rack would spend the capacitor first).
  const {world,craft}=duel('starfury',{capacitor:0});
  const cost=trafficWeapon(craft).energyCost;
  let firedAt=null,spent=0;
  for(let i=0;i<120&&firedAt===null;i++){
    world.tick++;rechargeNpcs(world,dt);
    const before=craft.capacitor;trainingResponse(world,dt);
    if(world.shots.length){firedAt=i*dt;spent=before-craft.capacitor;}
  }
  assert.ok(firedAt!==null,'fired');
  assert.ok(Math.abs(firedAt-cost/npcRecharge(craft))<=2*dt,'first shot waits for cost/regen seconds: '+firedAt);
  assert.ok(Math.abs(spent-cost)<1e-9);
});

test('sustained NPC fire is bounded by energyCost against recharge and matches a player on the same rule', () => {
  const seconds=30,talon=equipment.weapons.talon;
  const npcWeapon=trafficWeapon({kind:'escort',hullId:'frazi'});
  const saved={cost:npcWeapon.energyCost,cooldown:npcWeapon.cooldown};
  let npcShots=0;
  try{
    // Give the Frazi gun the Talon's cost and cooldown so both sides are energy limited at the same figures.
    Object.assign(npcWeapon,{energyCost:talon.energyCost,cooldown:talon.cooldown});
    const {world,craft}=duel('frazi');craft.capacitor=100;
    for(let i=0;i<seconds/dt;i++){
      world.tick++;rechargeNpcs(world,dt);trainingResponse(world,dt);
      npcShots+=shotsOf(world,'fraziParticle');world.shots.length=0;
    }
  }finally{Object.assign(npcWeapon,{energyCost:saved.cost,cooldown:saved.cooldown});}
  const world=createWorld('new_harbor');addPilot(world,'p','P','kestrel-talon');
  const pilot=world.pilots.get('p');let playerShots=0,seq=0;
  for(let i=0;i<seconds/dt;i++){
    setInput(world,'p',{fire:true,seq:++seq});
    const before=pilot.capacitor;tick(world,dt);
    const regen=(5+15*pilot.weaponPower)*dt;
    if(pilot.capacitor<before+regen-talon.energyCost/2)playerShots++;
  }
  const bound=(100+npcRecharge({hullId:'frazi'})*seconds)/talon.energyCost;
  assert.ok(npcShots<=bound+1 && npcShots>=bound*.9,'npc '+npcShots+' vs bound '+bound);
  assert.ok(Math.abs(npcShots-playerShots)<=.06*playerShots,'npc '+npcShots+' vs player '+playerShots);
  // Unconstrained cadence would have been seconds/cooldown shots.
  assert.ok(npcShots<seconds/talon.cooldown*.7);
});

test('a charge weapon is funded from the shared capacitor, not a private refill', () => {
  const winding=weapon=>weapon.energyCost;
  const empty=duel('artemis',{distance:3000,capacitor:0});
  for(let i=0;i<150;i++){empty.world.tick++;trainingResponse(empty.world,dt);}
  assert.equal(empty.world.shots.length,0);
  assert.equal(empty.craft.capacitor,0,'no hidden refill');
  assert.equal(empty.craft.chargeProgress ?? 0,0);
  const full=duel('artemis',{distance:3000,capacitor:100});
  const cost=winding(trafficWeapon(full.craft));let fired=false;
  for(let i=0;i<150&&!fired;i++){full.world.tick++;trainingResponse(full.world,dt);fired=full.world.shots.length>0;}
  assert.ok(fired);
  assert.ok(Math.abs(full.craft.capacitor-(100-cost))<1e-6,'one winding paid: '+full.craft.capacitor);
});

test('tick() recharges NPC capacitors with the player formula, and old NPCs without one still fight', () => {
  const world=createWorld();addPilot(world,'p','P');
  world.targets=[];world.traffic=[];world.ambientTraffic=[];
  launchRaider(world,world.pilots.get('p'));
  const raider=world.raiders[0];
  Object.assign(raider,{capacitor:0,responseDelay:1e9});
  for(let i=0;i<30;i++)tick(world,dt);
  assert.ok(Math.abs(raider.capacitor-npcRecharge(raider))<.05,'one second of recharge: '+raider.capacitor);
  const old=duel('frazi');
  assert.equal(old.craft.capacitor,undefined);
  old.world.tick++;trainingResponse(old.world,dt);
  assert.ok(old.world.shots.length>0,'legacy NPC fires');
  assert.equal(old.craft.capacitor,100-trafficWeapon(old.craft).energyCost);
  const bad=duel('frazi',{craftExtra:{capacitor:NaN}});
  bad.world.tick++;trainingResponse(bad.world,dt);
  assert.ok(bad.world.shots.length>0 && Number.isFinite(bad.craft.capacitor));
  assert.equal(JSON.parse(JSON.stringify(old.craft)).capacitor,old.craft.capacitor);
});

// ---- Addendum: capital reactors, secondaries, lane missiles, charge hold ----
const capitals=['omega','gquan','octurion','sharlin'];

test('capital recharge is derived from hull scale through the player driveCapability path', () => {
  const base=equipment.hulls.meridian.drive;
  for(const id of capitals){
    const s=capitalScale(id);
    assert.equal(s,1.5);
    const drive={...base,reactorAvailableW:base.reactorAvailableW*s**3,essentialW:base.essentialW*s**3,weaponRatedW:base.weaponRatedW*s**2};
    const expected=driveCapability(NPC_ALLOCATION,drive).weaponPower;
    assert.equal(npcWeaponPower({hullId:id}),expected,id);
    assert.ok(Math.abs(expected-.8333)<1e-3 && expected<=1,id+' weaponPower '+expected);
    assert.equal(npcRecharge({hullId:id}),5+15*expected);
    assert.ok(npcRecharge({hullId:id})>npcRecharge({hullId:'hyperion'}),id+' recharges faster than a Meridian-drive hull');
  }
  // Hulls without capitalScale keep the Meridian figures; fighters keep the Kestrel figures.
  assert.equal(npcWeaponPower({hullId:'hyperion'}),driveCapability(NPC_ALLOCATION,base).weaponPower);
  assert.equal(npcWeaponPower({hullId:'frazi'}),driveCapability(NPC_ALLOCATION,equipment.hulls.kestrel.drive).weaponPower);
  // The reactor term caps at 1 as for players.
  assert.equal(driveCapability(NPC_ALLOCATION,{...base,reactorAvailableW:base.reactorAvailableW*10}).weaponPower,1);
  // Cooldown follows the same weaponPower, as for players.
  assert.equal(npcCooldown({hullId:'omega'},{cooldown:1}),1/(.83+.32*npcWeaponPower({hullId:'omega'})));
});

function capitalRack(hullId='omega',{capacitor,ammo}={}){
  const world=createWorld('sol');addPilot(world,'target','Target');
  const pilot=world.pilots.get('target');Object.assign(pilot,{x:9000,y:0,z:1800});
  const fit=fleetFits[hullId],craft={id:'rack-test',kind:'escort',hullId,x:9000,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    aggressor:pilot.id,alertSeconds:28,responseDelay:1000};
  if(capacitor!==undefined)craft.capacitor=capacitor;
  // Isolate the missile rack's energy: the hull's extra weapon groups (railguns, flank guns) draw the same capacitor, so hold them on a long cooldown.
  craft.npcGroups=npcGroupsFor(hullId).map(group=>({cooldown:1e9,ammo:group.ammo}));
  if(ammo)craft.npcSecondaryMounts=fit.secondaryRack.mounts.map((m,i)=>({mountId:m.id,ammo:ammo[i],cooldown:0}));
  world.fleetWaves=[{id:'rack-test',faction:'earth',seconds:30,destinationSystemId:'narn',members:[craft]}];
  return {world,pilot,craft};
}
const missilesOf=world=>world.shots.filter(shot=>shot.npcCapitalMissile);
const cmCost=fleetWeapons.capitalMissile.energyCost;

test('a capital secondary is blocked while the capacitor is dry and pays energy per launched round', () => {
  assert.ok(cmCost>0);
  const dry=capitalRack('omega',{capacitor:0});
  for(let i=0;i<40;i++){dry.world.tick++;trainingResponse(dry.world,.1);}
  assert.equal(missilesOf(dry.world).length,0);
  assert.equal(dry.craft.npcSecondaryAmmo,4,'no ammunition spent while dry');
  assert.equal(dry.craft.npcSecondaryLockProgress ?? 0,0,'lock does not accrue while dry');
  // Exactly one launch worth of energy: the paired salvo stops after one mount.
  const one=capitalRack('omega',{capacitor:cmCost});
  for(let i=0;i<40;i++){one.world.tick++;trainingResponse(one.world,.1);}
  assert.equal(missilesOf(one.world).length,1);
  assert.ok(Math.abs(one.craft.capacitor)<1e-9);
  assert.equal(one.craft.npcSecondaryAmmo,3);
  // Full capacitor: both mounts launch and each paid.
  const full=capitalRack('omega',{capacitor:100});
  for(let i=0;i<40;i++){full.world.tick++;trainingResponse(full.world,.1);}
  assert.equal(missilesOf(full.world).length,2);
  assert.ok(Math.abs(full.craft.capacitor-(100-2*cmCost))<1e-9);
});

test('a capital missile salvo stops at ammo 0 and nothing resupplies it in flight', () => {
  const {world,craft}=capitalRack('omega',{capacitor:100,ammo:[1,1]});
  for(let i=0;i<40;i++){world.tick++;rechargeNpcs(world,.1);trainingResponse(world,.1);}
  assert.equal(missilesOf(world).length,2);
  assert.equal(craft.npcSecondaryAmmo,0);
  for(let i=0;i<400;i++){world.tick++;rechargeNpcs(world,.1);trainingResponse(world,.1);}
  assert.equal(missilesOf(world).length,2,'empty racks stay empty with a full capacitor');
  assert.equal(craft.npcSecondaryAmmo,0);
  // A fresh (re)spawned hull has no ammo fields and starts with a full magazine.
  const fresh=capitalRack('omega');
  for(let i=0;i<12;i++){fresh.world.tick++;trainingResponse(fresh.world,.1);}
  assert.equal(fresh.craft.npcSecondaryAmmo,fleetFits.omega.secondaryRack.magazine-2);
});

test('a lane missile spends one rack round and its energy cost, with the Kestrel rack load as default', () => {
  const rack=describeLoadout('kestrel-interceptor').secondary,cost=weapons.laneMissile.energyCost;
  const world=createWorld('new_harbor');addPilot(world,'victim','Target');
  const pilot=world.pilots.get('victim');Object.assign(pilot,{x:4800,y:1500,z:4500});
  world.sites=[];
  const raider={id:'lane-raider',kind:'escort',hullId:'kestrel',x:4800,y:1500,z:3500,yaw:0,pitch:0,roll:0,hull:68};
  assert.equal(rack.rounds,8);
  assert.equal(launchLaneMissile(world,raider,pilot),true);
  assert.equal(raider.laneAmmo,rack.rounds-1);
  assert.equal(raider.capacitor,100-cost);
  assert.ok(world.shots.some(s=>s.npcLaneMissile));
  raider.laneAmmo=0;raider.capacitor=100;world.shots.length=0;
  assert.equal(launchLaneMissile(world,raider,pilot),false,'no ammo');
  raider.laneAmmo=2;raider.capacitor=cost-.01;
  assert.equal(launchLaneMissile(world,raider,pilot),false,'not enough energy');
  assert.equal(raider.laneAmmo,2);assert.equal(world.shots.length,0);
  raider.capacitor=cost;
  assert.equal(launchLaneMissile(world,raider,pilot),true);
  assert.equal(raider.laneAmmo,1);assert.ok(Math.abs(raider.capacitor)<1e-9);
});

test('a held, ready charge weapon suspends NPC recharge until released', () => {
  const held={capacitor:50,chargeProgress:1,chargingTick:10,hullId:'artemis'};
  const winding={capacitor:50,chargeProgress:.5,chargingTick:10,hullId:'artemis'};
  const idle={capacitor:50,hullId:'artemis'};
  rechargeNpcCapacitors([held,winding,idle],1,11);
  assert.equal(held.capacitor,50,'held accelerator occupies the charger');
  assert.equal(winding.capacitor,50+npcRecharge(winding));
  assert.equal(idle.capacitor,50+npcRecharge(idle));
  // Trigger released (progress cleared) resumes recharge; a stale hold is cleared rather than honoured.
  held.chargeProgress=0;rechargeNpcCapacitors([held],1,12);
  assert.equal(held.capacitor,50+npcRecharge(held));
  const stale={capacitor:50,chargeProgress:1,chargingTick:3,hullId:'artemis'};
  rechargeNpcCapacitors([stale],1,40);
  assert.equal(stale.chargeProgress,0);assert.equal(stale.capacitor,50+npcRecharge(stale));
  // A fired charge is released (progress back to 0) so recharge resumes.
  const {world,craft}=duel('artemis',{distance:3000,capacitor:100});
  for(let i=0;i<150&&!world.shots.length;i++){world.tick++;trainingResponse(world,dt);}
  assert.ok(world.shots.length>0);
  assert.equal(craft.chargeProgress,0,'released after firing');
});

