import {startTestDuel} from './pilot-duels.fixture.mjs';
import {gatePoint,gateYaw} from './gate-frame.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {describeLoadout, fitLoadout, flightLoadouts, weapons} from './flight-content.mjs';
import {advanceShots, applyHit, fireMount, refitPilot, trainingResponse} from './flight-combat.mjs';
import {addPilot,confirmRecovery,createWorld,setInput,snapshot,tick} from './flight.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {stationBodies} from './station-bodies.mjs';

test('Epsilon drone beam hits depend on crossing speed and range, with weaker distant hits',t=>{
  function passes(distance,vx,vz,hullId){
    const world=createWorld();addPilot(world,'test','Test');
    const pilot=world.pilots.get('test'),drone=world.targets[0];
    Object.assign(drone,{x:0,y:6000,z:0,aggressor:pilot.id});
    if(hullId){
      world.targets=[];
      world.traffic.push(Object.assign(drone,{kind:'patrol',hullId,yaw:0,pitch:0}));
      // Keep the long-standing beam accuracy sample separate from the new
      // finite capital rack contribution.
      drone.npcSecondaryMounts=[];
    }
    Object.assign(pilot,{x:0,y:6000,z:distance,vx,vy:0,vz});
    let hits=0,damage=0;
    for(let shot=0;shot<500;shot++){
      // This probe calls trainingResponse directly (no tick recharge); NPC guns now spend capacitor,
      // so refill it to keep the sample about beam accuracy rather than energy.
      pilot.shield=pilot.maxShield;drone.responseDelay=0;drone.capacitor=100;world.tick++;
      trainingResponse(world,1/30);
      const loss=pilot.maxShield-pilot.shield;
      if(loss>0)hits++;
      damage+=loss;
      world.shots.length=0;world.impacts.length=0;
    }
    return {hits,damagePerHit:hits?+(damage/hits).toFixed(2):0};
  }
  const near=passes(300,0,0),crossing=passes(300,180,0),middle=passes(1150,0,0),
    far=passes(2000,0,0),farCrossing=passes(2000,180,0);
  assert.deepEqual(passes(300,0,180),near);
  assert.ok(near.hits>375 && near.hits<480);
  assert.ok(crossing.hits<near.hits*.70 && farCrossing.hits<far.hits*.50);
  assert.ok(middle.hits<near.hits && far.hits<middle.hits);
  assert.ok(middle.damagePerHit<near.damagePerHit*.34 && far.damagePerHit<near.damagePerHit*.16);
  assert.ok(passes(weapons.trainer.range-1,0,0).hits>0);
  assert.equal(passes(weapons.trainer.range+1,0,0).hits,0);
  // Keep the target 3 km ahead of the foremost muzzle as the hull scales.
  // Beam accuracy and falloff are measured there, not at the ship's centre.
  const omegaDistance=3000+Math.max(...fleetFits.omega.battery.map(bank=>bank.offset[2]));
  const omega=passes(omegaDistance,0,0,'omega'),omegaCrossing=passes(omegaDistance,180,0,'omega');
  // With the longer battery reach, 3 km is no longer near its limit. A
  // stationary ship is easier to hit here than at the end of the envelope.
  const omegaFar=passes(fleetWeapons[fleetFits.omega.weapon].range-1,0,0,'omega');
  assert.ok(omega.hits>400 && omega.hits<490 && omegaCrossing.hits<omega.hits*.6);
  assert.ok(omegaFar.hits>0 && omegaFar.hits<omega.hits);
  assert.ok(omegaFar.damagePerHit<omega.damagePerHit);
  assert.ok(omega.damagePerHit>far.damagePerHit);
  t.diagnostic(JSON.stringify({near,crossing,middle,far,farCrossing,omega,omegaCrossing,omegaFar}));
});

function capitalMissileEncounter({distance=1800,nearPort=false}={}){
  const world=createWorld('sol');addPilot(world,'target','Target');
  const pilot=world.pilots.get('target');
  if(nearPort){const port=world.sites.find(site=>site.kind==='port');Object.assign(pilot,{x:port.x,y:port.y,z:port.z});}
  else Object.assign(pilot,{x:9000,y:0,z:distance});
  const fit=fleetFits.omega,craft={id:'omega-rack-test',name:'Omega rack test',kind:'escort',hullId:'omega',
    x:9000,y:0,z:0,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    aggressor:pilot.id,alertSeconds:28,responseDelay:1000};
  world.fleetWaves=[{id:'rack-test',faction:'earth',seconds:30,destinationSystemId:'narn',members:[craft]}];
  return {world,pilot,craft};
}

test('capital secondary launches paired finite salvos and persists independent rack state',()=>{
  const {world,pilot,craft}=capitalMissileEncounter();
  for(let i=0;i<12;i++){world.tick++;trainingResponse(world,.1);}
  let missiles=world.shots.filter(shot=>shot.npcCapitalMissile);
  assert.equal(missiles.length,2);
  assert.equal(missiles[0].weaponId,'capitalMissile');
  assert.equal(missiles[0].lockId,pilot.id);
  assert.equal(missiles[0].npcTrafficVictim,pilot.id);
  assert.equal(missiles[0].kind,'missile');
  assert.equal(craft.npcSecondaryAmmo,2);
  assert.deepEqual(missiles.map(shot=>shot.mountId),fleetFits.omega.secondaryRack.mounts.map(mount=>mount.id));
  for(const missile of missiles){
    const mount=fleetFits.omega.secondaryRack.mounts.find(entry=>entry.id===missile.mountId);
    assert.deepEqual([missile.x,missile.y,missile.z],[craft.x+mount.offset[0],craft.y+mount.offset[1],craft.z+mount.offset[2]]);
  }
  const yaw=missiles[0].yaw;pilot.x+=55;world.tick++;advanceShots(world,.1);
  assert.notEqual(missiles[0].yaw,yaw,'the launched round steers toward its locked target');
  Object.assign(craft,JSON.parse(JSON.stringify(craft)));
  assert.equal(craft.npcSecondaryAmmo,2,'saved/rejoined capital retains spent ordnance');
  for(let i=0;i<110;i++){world.tick++;trainingResponse(world,.1);}
  missiles=world.shots.filter(shot=>shot.npcCapitalMissile);
  assert.equal(missiles.length,4,'both independently reloaded mounts fire a second salvo');
  assert.equal(craft.npcSecondaryAmmo,0);
  for(let i=0;i<150;i++){world.tick++;trainingResponse(world,.1);}
  assert.equal(world.shots.filter(shot=>shot.npcCapitalMissile).length,4,'empty finite racks cannot fire again');
});

test('capital secondary cannot launch at a pilot protected by a port',()=>{
  const {world,pilot,craft}=capitalMissileEncounter({nearPort:true});
  craft.x=pilot.x;craft.y=pilot.y;craft.z=pilot.z-900;
  craft.yaw=Math.PI;craft.responseDelay=1000;
  for(let i=0;i<20;i++){world.tick++;trainingResponse(world,.1);}
  assert.equal(world.shots.some(shot=>shot.npcCapitalMissile),false);
  assert.equal(craft.npcSecondaryAmmo,4);
});

test('a valid launcher fires when its mate is outside the acquisition cone',()=>{
  const {world,pilot,craft}=capitalMissileEncounter();
  // Put the pilot on the cone edge halfway between the two racks' cone boundaries, whatever their spacing.
  const [port,starboard]=fleetFits.omega.secondaryRack.mounts;
  const edge=Math.tan(Math.acos(fleetWeapons.capitalMissile.acquisitionCos))*(1800-starboard.offset[2]);
  Object.assign(pilot,{x:9000+(port.offset[0]+starboard.offset[0])/2+edge,y:0,z:1800});
  for(let i=0;i<12;i++){world.tick++;trainingResponse(world,.1);}
  const missiles=world.shots.filter(shot=>shot.npcCapitalMissile);
  assert.equal(missiles.length,1);
  assert.equal(missiles[0].mountId,fleetFits.omega.secondaryRack.mounts[1].id,
    'the starboard mount qualifies even though the port mount is just outside the cone');
  assert.equal(craft.npcSecondaryMounts[0].ammo,2,'the blocked mount does not spend ammunition');
  assert.equal(craft.npcSecondaryMounts[1].ammo,1);
});

test('a cycling mount does not block its ready mate',()=>{
  const {world,craft}=capitalMissileEncounter();
  const [port,starboard]=fleetFits.omega.secondaryRack.mounts;
  craft.npcSecondaryMounts=[{mountId:port.id,ammo:2,cooldown:100},{mountId:starboard.id,ammo:2,cooldown:0}];
  craft.npcSecondaryAmmo=4;
  for(let i=0;i<12;i++){world.tick++;trainingResponse(world,.1);}
  const missiles=world.shots.filter(shot=>shot.npcCapitalMissile);
  assert.equal(missiles.length,1);
  assert.equal(missiles[0].mountId,starboard.id);
  assert.equal(craft.npcSecondaryMounts[0].ammo,2);
  assert.equal(craft.npcSecondaryMounts[1].ammo,1);
});

test('a G\'Quan rack can lock an opposing NPC capital without making it a pilot-only weapon',()=>{
  const world=createWorld('narn'),gfit=fleetFits.gquan,pfit=fleetFits.octurion;
  const gquan={id:'gquan-rack',name:'G\'Quan rack',kind:'escort',hullId:'gquan',x:9000,y:0,z:0,yaw:0,pitch:0,
    hull:gfit.hull,maxHull:gfit.hull,armor:gfit.armor,maxArmor:gfit.armor,shield:gfit.shield,maxShield:gfit.shield,
    npcTarget:'octurion-target',responseDelay:1000};
  const victim={id:'octurion-target',name:'Octurion target',kind:'escort',hullId:'octurion',x:9000,y:0,z:1800,yaw:Math.PI,pitch:0,
    hull:pfit.hull,maxHull:pfit.hull,armor:pfit.armor,maxArmor:pfit.armor,shield:pfit.shield,maxShield:pfit.shield};
  world.fleetWaves=[{id:'npc-capital-duel',faction:'narn',seconds:30,destinationSystemId:'centauri_prime',members:[gquan,victim]}];
  for(let i=0;i<12;i++){world.tick++;trainingResponse(world,.1);}
  const missile=world.shots.find(shot=>shot.npcCapitalMissile);
  assert.ok(missile);
  assert.equal(missile.npcTrafficVictim,victim.id);
  assert.equal(missile.lockId,victim.id);
  assert.equal(gquan.npcSecondaryAmmo,2);
});

test('The Octurion uses its own finite paired missile rack',()=>{
  for(const hullId of ['octurion']){
    const world=createWorld('narn'),fit=fleetFits[hullId],targetFit=fleetFits.octurion;
    const craft={id:hullId+'-rack',name:hullId+' rack',kind:'escort',hullId,x:9000,y:0,z:0,yaw:0,pitch:0,
      hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
      npcTarget:'rack-target',responseDelay:1000};
    const target={id:'rack-target',name:'Rack target',kind:'escort',hullId:'octurion',x:9000,y:0,z:1800,yaw:Math.PI,pitch:0,
      hull:targetFit.hull,maxHull:targetFit.hull,armor:targetFit.armor,maxArmor:targetFit.armor,shield:targetFit.shield,maxShield:targetFit.shield};
    world.fleetWaves=[{id:hullId+'-rack-test',faction:'narn',seconds:30,destinationSystemId:'centauri_prime',members:[craft,target]}];
    for(let i=0;i<12;i++){world.tick++;trainingResponse(world,.1);}
    const missiles=world.shots.filter(shot=>shot.npcCapitalMissile);
    assert.equal(missiles.length,2,hullId+' launches a paired salvo');
    assert.deepEqual(missiles.map(shot=>shot.mountId),fit.secondaryRack.mounts.map(mount=>mount.id));
    assert.equal(craft.npcSecondaryAmmo,2,hullId+' retains the second round in each magazine');
  }
});

test('capital missiles fizzle below arming distance and abort if their target enters a safe port',()=>{
  const {world,pilot,craft}=capitalMissileEncounter({distance:90});
  world.shots.push({id:++world.serial,ownerId:craft.id,weaponId:'capitalMissile',primitive:'guided_projectile',kind:'missile',
    x:pilot.x,y:pilot.y,z:pilot.z-90,yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed:650,range:3600,traveled:0,
    lockId:pilot.id,npcTrafficVictim:pilot.id,victimGeneration:pilot.account.shipGeneration || 0,damage:27,npcCapitalMissile:true,
    interceptHealth:2,birthTick:world.tick-1});
  const shield=pilot.shield;world.tick++;advanceShots(world,.2);
  assert.equal(pilot.shield,shield);
  assert.ok(world.impacts.some(impact=>impact.ownerId===craft.id && impact.targetId===pilot.id && impact.layer==='unarmed'));

  const second=capitalMissileEncounter({distance:1800}),port=second.world.sites.find(site=>site.kind==='port');
  second.world.shots.push({id:++second.world.serial,ownerId:second.craft.id,weaponId:'capitalMissile',primitive:'guided_projectile',kind:'missile',
    x:second.pilot.x,y:second.pilot.y,z:second.pilot.z-1000,yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed:650,range:3600,traveled:0,
    lockId:second.pilot.id,npcTrafficVictim:second.pilot.id,victimGeneration:second.pilot.account.shipGeneration || 0,damage:27,npcCapitalMissile:true,
    interceptHealth:2,birthTick:second.world.tick-1});
  Object.assign(second.pilot,{x:port.x,y:port.y,z:port.z});
  const before=second.pilot.shield;second.world.tick++;advanceShots(second.world,.2);
  assert.equal(second.world.shots.some(shot=>shot.npcCapitalMissile),false);
  assert.equal(second.pilot.shield,before);
});

test('an NPC pulse cannot hit a flying pilot after they enter port protection',()=>{
  const {world,pilot,craft}=capitalMissileEncounter({distance:700});
  world.shots.push({id:++world.serial,ownerId:craft.id,weaponId:'furyPulse',primitive:'projectile',kind:'energy',
    x:pilot.x,y:pilot.y,z:pilot.z-400,yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed:790,range:1440,traveled:0,
    npcTrafficVictim:pilot.id,victimGeneration:pilot.account.shipGeneration || 0,damage:8,birthTick:world.tick-1});
  const port=world.sites.find(site=>site.kind==='port');Object.assign(pilot,{x:port.x,y:port.y,z:port.z});
  const shield=pilot.shield;world.tick++;advanceShots(world,.1);
  assert.equal(world.shots.some(shot=>shot.ownerId===craft.id),false);
  assert.equal(pilot.shield,shield);
});

function npcProjectileAccuracy(targetSpeed=0,blocker=false,frames=30*8){
  const world=createWorld('sol'),attackerFit=fleetFits.starfury,blockerFit=fleetFits.omega;
  world.targets=[];world.ambientTraffic=[];world.raiders=[];world.fleetWaves=[];world.sites=[];
  const attacker={id:'lead-test-attacker',name:'Starfury',kind:'escort',hullId:'starfury',x:8000,y:0,z:8000,yaw:0,pitch:0,
    vx:0,vy:0,vz:0,hull:attackerFit.hull,armor:attackerFit.armor,shield:attackerFit.shield,
    npcTarget:'lead-test-target',alertSeconds:20,responseDelay:0};
  const target={id:'lead-test-target',name:'Frazi target',kind:'escort',hullId:'frazi',x:8000,y:0,z:8600,yaw:0,pitch:0,
    vx:targetSpeed,vy:0,vz:0,hull:10000,maxHull:10000,armor:10000,maxArmor:10000,shield:10000,maxShield:10000};
  const friend={id:'lead-test-friendly',name:'Friendly Omega',kind:'escort',hullId:'omega',x:8014,y:0,z:8300,yaw:0,pitch:0,
    vx:blocker?targetSpeed*.8:0,vy:0,vz:0,hull:blockerFit.hull,maxHull:blockerFit.hull,armor:blockerFit.armor,maxArmor:blockerFit.armor,
    shield:blockerFit.shield,maxShield:blockerFit.shield};
  world.traffic=blocker?[attacker,target,friend]:[attacker,target];
  const shots=new Set(),hits=new Set(),blockerHits=new Set();
  for(let n=0;n<frames;n++){
    world.tick++;trainingResponse(world,1/30);
    for(const shot of world.shots)if(shot.ownerId===attacker.id)shots.add(shot.id);
    target.x+=target.vx/30;
    if(blocker)friend.x+=friend.vx/30;
    advanceShots(world,1/30);
    for(const impact of world.impacts)if(impact.ownerId===attacker.id && impact.targetId===target.id)hits.add(impact.id);
    for(const impact of world.impacts)if(impact.ownerId===attacker.id && impact.targetId===friend.id && impact.layer==='structure')blockerHits.add(impact.id);
  }
  return {world,attacker,target,friend,shots,hits,blockerHits};
}

test('unguided NPC projectiles lead crossing craft within a bounded, imperfect hit rate',()=>{
  const stationary=npcProjectileAccuracy(),crossing=npcProjectileAccuracy(45);
  // The window is fixed (8 s), so the shot count follows the Starfury's cadence.
  // Release B shortened it (1.05 s to 0.65 s), which took the count from 8 to 12.
  const expectedShots=Math.ceil(240/Math.ceil(weapons.furyPulse.cooldown*30));
  assert.equal(stationary.shots.size,expectedShots);
  assert.equal(crossing.shots.size,expectedShots);
  assert.ok(stationary.hits.size>0 && crossing.hits.size>0);
  assert.ok(crossing.hits.size<crossing.shots.size,'leading does not make every projectile hit');
  // NPC rails now lead with a small aim error, so a crossing craft is hit about as often as a stationary one, never more.
  assert.ok(crossing.hits.size<=stationary.hits.size,
    `crossing hit rate ${crossing.hits.size}/${crossing.shots.size} should not exceed stationary ${stationary.hits.size}/${stationary.shots.size}`);
});

test('NPC projectile lead remains subject to a friendly hull blocker',()=>{
  const {target,friend,shots,blockerHits}=npcProjectileAccuracy(45,true,40);
  assert.ok(shots.size>0);
  assert.equal(target.shield,target.maxShield);
  assert.equal(target.armor,target.maxArmor);
  assert.equal(target.hull,target.maxHull);
  assert.ok(blockerHits.size>0,'the leading shot collides with the friendly carrier before reaching its target');
  assert.equal(friend.hull,friend.maxHull);
});

test('a capital missile cannot damage its target through a friendly fleet hull',()=>{
  const {world,pilot,craft}=capitalMissileEncounter({distance:600});
  const fit=fleetFits.starfury,friendly={id:'omega-friendly',hullId:'starfury',kind:'escort',x:9000,y:0,z:250,yaw:0,pitch:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};
  world.fleetWaves[0].members.push(friendly);
  world.shots.push({id:++world.serial,ownerId:craft.id,weaponId:'capitalMissile',primitive:'guided_projectile',kind:'missile',
    x:9000,y:0,z:0,yaw:0,pitch:0,direction:{x:0,y:0,z:1},speed:650,range:3600,traveled:0,
    lockId:pilot.id,npcTrafficVictim:pilot.id,victimGeneration:pilot.account.shipGeneration || 0,damage:27,npcCapitalMissile:true,
    interceptHealth:2,birthTick:world.tick-1});
  const hull=friendly.hull;world.tick++;advanceShots(world,.5);
  assert.equal(friendly.hull,hull);
  assert.ok(world.impacts.some(impact=>impact.ownerId===craft.id && impact.targetId===friendly.id && impact.layer==='structure'));
  assert.equal(pilot.shield,pilot.maxShield);
});

test('curated loadouts resolve to real mounts and consume mass and magazine space',()=>{
  for (const fit of flightLoadouts) {
    assert.ok(fit.massKg<=fit.hull.outfitMassKg);
    if(!fit.fleetFit || (fit.primary && fit.secondary))assert.notEqual(fit.primary.mountId,fit.secondary.mountId);
  }
  const record=structuredClone(describeLoadout());
  const edits=[
    fit=>{fit[1].mount=fit[0].mount;},
    fit=>{fit[1].outfit='missileRack';},
    fit=>{fit[1].rounds=41;},
    fit=>{fit[0].outfit='unknown';},
    fit=>{fit[0].trigger='secondary';},
  ];
  for (const edit of edits) {
    const draft=structuredClone(record);
    edit(draft.fit);
    assert.throws(()=>fitLoadout(draft),/Flight equipment:/);
  }
});

test('damage channels and attenuation change delivered shield, armor and hull damage',()=>{
  function remaining(layer,weapon,range) {
    const target={shield:0,armor:0,hull:100,[layer]:100};
    applyHit(target,{...weapon,damage:10},range);
    return target[layer];
  }
  assert.ok(remaining('shield',weapons.lumen,10)<remaining('shield',weapons.rail,10));
  assert.ok(remaining('armor',weapons.lumen,10)>remaining('armor',weapons.rail,10));
  assert.ok(remaining('hull',weapons.lumen,20)<remaining('hull',weapons.lumen,500));
  const layered={shield:2,armor:1,hull:50};
  applyHit(layered,weapons.rail,10);
  assert.equal(layered.shield,0);assert.equal(layered.armor,0);assert.ok(layered.hull<50);
});

test('normal flight fire hits the same neutral patrol published in the flight snapshot',()=>{
  const world=createWorld();
  addPilot(world,'a','A');
  const pilot=world.pilots.get('a');
  const patrol=snapshot(world).traffic.find(craft=>craft.id==='epsilon-patrol');
  const fit=describeLoadout(pilot.loadoutId);
  const [offsetX,offsetY]=fit.primary.offset;
  const dt=1/30;
  Object.assign(pilot,{x:patrol.x-offsetX,y:patrol.y-offsetY,z:patrol.z-55});
  setInput(world,'a',{seq:1,fire:true});
  tick(world,dt);
  let state=snapshot(world);
  let damaged=state.traffic.find(craft=>craft.id===patrol.id);
  assert.ok(damaged.shield<patrol.shield);
  assert.equal(damaged.hull,patrol.hull);
  assert.equal(state.impacts[0].targetId,patrol.id);
  assert.equal(state.impacts[0].layer,'shield');
  assert.ok(state.impacts[0].z<damaged.z);

  // One stray hit (owner 2026-12-05): a warning hail only; a second hit over a second later makes the patrol fight back.
  assert.notEqual(damaged.aggressor,pilot.id);
  assert.match(pilot.account.lawNotice,/Watch your fire/);
  assert.equal(pilot.account.localHeat?.epsilon ?? 0,0,'one stray hit is below the tolerance: no heat yet');
  const id=state.impacts[0].id;
  const initialAmmo=pilot.ammo;
  // Hold through a full accelerator charge, then release long enough for the next cycle.
  const heldTicks=Math.ceil((fit.secondary.chargeSeconds+.3)/dt);
  const cycleTicks=heldTicks+Math.ceil(.8/dt);
  let returnedFire=false,answered=false;
  // Let the burst window pass without firing, so the next hit is a separate one.
  for(let seq=2;seq<40;seq++) {
    Object.assign(pilot,{x:damaged.x-offsetX,y:damaged.y-offsetY,z:damaged.z-55});
    setInput(world,'a',{seq,fire:false});
    tick(world,dt);
    damaged=snapshot(world).traffic.find(craft=>craft.id===patrol.id);
  }
  for(let seq=40;seq<260;seq++) {
    Object.assign(pilot,{x:damaged.x-offsetX,y:damaged.y-offsetY,z:damaged.z-55});
    setInput(world,'a',{seq,power:'weapons',fire:true,kinetic:seq%cycleTicks<heldTicks});
    tick(world,dt);
    state=snapshot(world);
    damaged=state.traffic.find(craft=>craft.id===patrol.id);
    returnedFire ||= state.shots.some(shot=>shot.ownerId===patrol.id);
    answered ||= damaged?.aggressor===pilot.id && damaged.status==='Engaging attacker';
    if (!damaged) break;
  }
  assert.equal(damaged,undefined);
  assert.equal(answered,true,'the second hit made the patrol fight back');
  assert.equal(returnedFire,true);
  assert.equal(pilot.account.localHeat.epsilon,1);
  assert.ok(pilot.ammo<initialAmmo,'the volley fires charged accelerator rounds');
  assert.ok(state.impacts.some(hit=>hit.targetId===patrol.id && hit.ownerId===pilot.id && hit.layer==='destruction'));
  for(let i=0;i<61;i++)tick(world,1);
  const aftermath=snapshot(world);
  const replacement=aftermath.traffic.find(c=>c.id===patrol.id);
  assert.equal(replacement.hull,replacement.maxHull);
  assert.ok(!replacement.aggressor);
  assert.ok(!aftermath.impacts.some(impact=>impact.id===id));
});

test('a projectile registers a swept hit on crossing traffic before a farther NPC',()=>{
  const world=createWorld('new_harbor');
  addPilot(world,'a','A');
  const pilot=world.pilots.get('a');
  Object.assign(pilot,{x:1000,y:100,z:1000});
  const gun=describeLoadout().secondary;
  const [offsetX,offsetY,offsetZ]=gun.offset;
  const crossingZ=pilot.z+offsetZ+gun.speed*.05;
  const startX=pilot.x+offsetX-22.5;
  const crossing={id:'crossing',name:'Crossing cutter',kind:'rescue',x:startX,y:100,z:crossingZ,radius:5,
    from:{x:startX,y:100,z:crossingZ},to:{x:startX+4950,y:100,z:crossingZ},progress:0,shield:25};
  world.traffic.push(crossing);
  const far={id:'far',x:1000+offsetX,y:100+offsetY,z:crossingZ+40,hp:50,hull:50,shield:25,armor:0,radius:5};
  world.targets.push(far);
  fireMount(world,pilot,'secondary',0.1);
  tick(world,0.1);
  assert.ok(crossing.shield<25);
  assert.equal(far.shield,25);
  assert.equal(world.shots.length,0);
  assert.equal(world.impacts[0].targetId,crossing.id);
});

test('civilian traffic evades its attacker and an unwitnessed attack produces no port heat',()=>{
  const world=createWorld('new_harbor');
  addPilot(world,'a','A');
  const pilot=world.pilots.get('a');
  Object.assign(pilot,{x:7000,y:0,z:7000});
  const craft={id:'cutter',name:'Relief cutter',kind:'rescue',x:7000,y:0,z:7060,
    from:{x:7000,y:0,z:7060},to:{x:7000,y:0,z:7060},progress:0};
  world.traffic.push(craft);
  fireMount(world,pilot,'primary',1/30);
  assert.notEqual(craft.aggressor,pilot.id,'one stray hit is only a warning');
  // A second, separate hit over a second later (owner 2026-12-05): now the craft reacts.
  for(let i=0;i<40;i++)tick(world,1/30);
  fireMount(world,pilot,'primary',1/30);
  assert.equal(craft.aggressor,pilot.id);
  const range=Math.hypot(craft.x-pilot.x,craft.y-pilot.y,craft.z-pilot.z);
  tick(world,.5);
  assert.ok(Math.hypot(craft.x-pilot.x,craft.y-pilot.y,craft.z-pilot.z)>range);
  assert.equal(snapshot(world).traffic.find(row=>row.id==='cutter').status,'Evading fire');
  assert.equal(pilot.account.localHeat,undefined);
  assert.ok(!world.shots.some(shot=>shot.ownerId==='cutter'));
});

test('a legally fired round cannot damage a rival after its owner enters protected space',()=>{
  const world=createWorld('new_harbor');
  addPilot(world,'a','A');
  addPilot(world,'b','B');
  const a=world.pilots.get('a'), b=world.pilots.get('b');
  Object.assign(a,{x:1000,y:100,z:1000});
  Object.assign(b,{x:1000,y:100,z:1120});
  startTestDuel(world,a,b);
  fireMount(world,a,'secondary',1/30);
  assert.ok(world.shots[0].licenses.b);
  Object.assign(a,{x:world.gate.x,y:world.gate.y,z:world.gate.z});
  for(let i=0;i<12;i++)advanceShots(world,1/30);
  assert.equal(b.shield,b.maxShield);
  assert.ok(!world.impacts.some(impact=>impact.targetId==='b'));
});

test('Kestrel holds a cone lock, expends one round and turns the missile toward a displaced target',()=>{
  const world=createWorld();Object.assign(world.targets[0],{x:0,y:0,z:300});
  addPilot(world,'k','Kestrel','kestrel-interceptor');
  const pilot=world.pilots.get('k');
  pilot.yaw=Math.PI;
  let seq=0;
  const step=()=>{setInput(world,'k',{seq:++seq,kinetic:true});tick(world,1/30);};
  for(let i=0;i<20;i++)step();
  assert.equal(pilot.ammo,8);
  pilot.yaw=0;
  for(let i=0;i<8;i++)step();
  assert.ok(pilot.lockProgress>0 && pilot.lockProgress<1);assert.equal(pilot.ammo,8);
  while(seq<50 && pilot.ammo===8)step();
  assert.equal(pilot.ammo,7);
  const missile=world.shots.find(s=>s.kind==='missile');
  const target=world.targets.find(t=>t.id===missile.lockId);
  target.x+=32;
  const startYaw=missile.yaw;
  for(let i=0;i<4;i++)step();
  assert.ok(missile.yaw>startYaw);
  for(let i=0;i<90;i++){setInput(world,'k',{seq:++seq});tick(world,1/30);}
  assert.ok(target.shield<target.maxShield);
});

test('range drones respond only to the engaging pilot, then training safeties return that pilot to flight',()=>{
  const world=createWorld();Object.assign(world.targets[0],{x:0,y:0,z:300});addPilot(world,'a','A');addPilot(world,'b','B');
  let seq=0;
  function step(intent) {setInput(world,'a',{seq:seq++,...intent});tick(world,1/30);}
  for(let i=0;i<100;i++)step({});
  step({fire:true});
  let armorDamaged=false, hullDamaged=false, disabled=false;
  for(let i=0;i<1200;i++) {
    step({});
    const [a,b]=snapshot(world).pilots;
    armorDamaged ||= a.armor<a.maxArmor;
    hullDamaged ||= a.hull<a.maxHull;
    disabled ||= a.trainingRecoverySeconds>0;
    assert.equal(b.shield,b.maxShield);
    if(a.trainingRecoverySeconds)confirmRecovery(world,'a',a.account.shipGeneration);
    if (disabled && a.trainingRecoverySeconds===0) {
      assert.equal(a.hull,a.maxHull);assert.ok(armorDamaged && hullDamaged);return;
    }
  }
  assert.fail('expected training recovery');
});

test('refitting at a dock preserves damage, energy, cargo and ammunition across configurations',()=>{
  const world=createWorld();addPilot(world,'a','A');
  const pilot=world.pilots.get('a');
  assert.equal(refitPilot(pilot,'meridian-thread'),false);
  pilot.docked=true;pilot.armor=21;pilot.shield=8;pilot.capacitor=9;pilot.ammo=27;
  assert.equal(refitPilot(pilot,'kestrel-interceptor'),false);
  assert.equal(refitPilot(pilot,'meridian-surveyor'),true);
  assert.equal(pilot.ammo,14);assert.equal(pilot.capacitor,9);assert.equal(pilot.armor,21);assert.equal(pilot.shield,8);
  assert.equal(refitPilot(pilot,'meridian-thread'),true);
  assert.equal(refitPilot(pilot,undefined),false);
  assert.equal(pilot.ammo,14);assert.equal(pilot.maxAmmo,30);assert.equal(pilot.docked,true);
});



test('gate rails intercept beams, ammunition and trainer return fire before a ship behind them',()=>{
  for(const primary of [true,false]) {
    const world=createWorld(),gate=stationBodies(world).find(s=>s.id===world.gate.id);
    addPilot(world,'a','A');
    const pilot=world.pilots.get('a'),[mx,my]=describeLoadout()[primary?'primary':'secondary'].offset;
    const rail=gate.boxes[0];
    // The rail box is in the gate's own frame: the shooter stands 85 m before it on the axis side, facing the gate, the drone 85 m behind.
    Object.assign(pilot,{...gatePoint(world.gate,rail.x-mx,rail.y-my,rail.z-85),yaw:gateYaw(world.gate,0)});
    const drone=world.targets[0];
    Object.assign(drone,gatePoint(world.gate,rail.x,rail.y,rail.z+85));
    fireMount(world,pilot,primary?'primary':'secondary',1/30);
    for(let i=0;i<15;i++) advanceShots(world,1/30);
    assert.equal(drone.shield,drone.maxShield);
    assert.ok(world.impacts.some(hit=>hit.targetId===gate.id && hit.layer==='structure'));
    drone.aggressor=pilot.id;drone.responseDelay=0;
    trainingResponse(world,.1);
    assert.equal(pilot.shield,pilot.maxShield);
    assert.ok(world.impacts.some(hit=>hit.targetId===gate.id && hit.ownerId===drone.id));
  }
});

test('lateral momentum does not deflect the instantaneous pulse at extended range',()=>{
  const gun=describeLoadout().primary;
  for(const [distance,expectedHit] of [[2400,true],[gun.range-60,true],[gun.range+60,false]]){
    const world=createWorld('new_harbor');
    addPilot(world,'a','A');
    const pilot=world.pilots.get('a');
    Object.assign(pilot,{x:7000,y:400,z:6000,vx:195,vy:40});
    const target={id:'range-target',x:pilot.x+gun.offset[0],y:pilot.y+gun.offset[1],
      z:pilot.z+gun.offset[2]+distance,hp:50,hull:50,shield:25,armor:0,radius:3};
    world.targets.push(target);
    fireMount(world,pilot,'primary',1/30);
    assert.equal(target.shield<25,expectedHit);
    assert.equal(world.shots[0].speed,0);
    assert.equal(world.shots[0].yaw,0);
  }
});


