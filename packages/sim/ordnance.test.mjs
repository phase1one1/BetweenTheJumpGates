import {startTestDuel} from './pilot-duels.fixture.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {advanceShots,applyHit,createDrone,fireMount,impactSnapshot,launchFrame,launchLaneMissile,trainingResponse,updateSecondaryTrigger} from './flight-combat.mjs';
import {describeLoadout,weapons} from './flight-content.mjs';
import {hardwareGrades,hardwareInstance} from './hardware-inventory.mjs';
import {portById,rearmQuote,serviceOrder} from './port-services.mjs';
import {pinReferencePointDefense} from './point-defense-reference.mjs';
pinReferencePointDefense(); // engine bookkeeping test: certain hits and the previous lock and cycle times (owner 2026-11-29)

function atWorkshop(loadout,portId='station') {
  const world=createWorld(portById.get(portId).systemId);
  addPilot(world,'pilot','Captain',loadout);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId});
  pilot.account.credits=1000;
  let id=0;
  const order=(action,fields)=>serviceOrder(pilot,{id:++id,action,...fields},world);
  return {world,pilot,order};
}

test('installed launchers accept only their own separately purchased ammunition',()=>{
  const ordnance=[
    ['station','lightLauncher','lightMissile',13,4],
    ['centauri_prime-port','mediumLauncher','mediumMissile',8,8],
    ['narn-port','heavyLauncher','heavyMissile',4,100],
  ];
  const wrongDealer=atWorkshop('kestrel-interceptor');
  wrongDealer.order('buyOutfit',{outfitId:'heavyLauncher'});
  assert.equal(wrongDealer.pilot.loadoutId,'kestrel-interceptor');
  for(const [portId,outfitId,ammo,capacity,unitPrice] of ordnance) {
    const {world,pilot,order}=atWorkshop('kestrel-interceptor',portId);
    const hangar=portById.get(portId).services.hangar;
    order('buyOutfit',{outfitId});
    const fit=describeLoadout(pilot.loadoutId);
    assert.equal(fit.secondary.ammo,ammo);
    assert.equal(pilot.ammo,0);
    assert.equal(pilot.maxAmmo,capacity);
    assert.equal(rearmQuote(pilot,hangar,1).price,unitPrice);
    const balance=pilot.account.credits;
    order('rearm',{quantity:-1});
    order('rearm',{quantity:capacity+1});
    assert.equal(pilot.account.credits,balance);
    order('rearm',{quantity:2});
    assert.equal(pilot.account.credits,balance-2*unitPrice);
    assert.equal(pilot.ammo,2);

    Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,kineticCooldown:0,capacitor:100});
    const target=createDrone('ordnance-target','Target',4500,0,4900,150,10);
    world.targets=[target];
    const weapon=fit.secondary;
    fireMount(world,pilot,'secondary',weapon.lockSeconds/2);
    assert.equal(pilot.ammo,2);
    fireMount(world,pilot,'secondary',weapon.lockSeconds/2);
    const shot=world.shots.at(-1);
    assert.equal(shot.lockId,target.id);
    assert.equal(shot.weaponId,weapon.id);
    assert.equal(pilot.ammo,1);
    pilot.docked=true;
  }
});

test('railgun pays during winding and holding; releasing a funded shot consumes only one rod',()=>{
  const {world,pilot,order}=atWorkshop(undefined,'narn-port');
  pilot.ammo=0;
  order('buyOutfit',{outfitId:'railgun'});
  order('rearm',{quantity:1});
  const weapon=describeLoadout(pilot.loadoutId).secondary;
  assert.equal(weapon.primitive,'charged_projectile');
  assert.equal(rearmQuote(pilot,portById.get('narn-port').services.hangar,1).name,'Tungsten rail rod');
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500});
  let seq=0;
  function step(held){setInput(world,pilot.id,{seq:++seq,kinetic:held});tick(world,1/30);}
  for(let i=0;i<20;i++)step(true);
  assert.equal(pilot.ammo,1);
  const partialEnergy=pilot.capacitor;
  assert.ok(partialEnergy<100 && pilot.chargeProgress>0 && pilot.chargeProgress<1);
  assert.equal(world.shots.length,0);
  step(false);
  assert.equal(pilot.chargeProgress,0);
  assert.ok(pilot.capacitor<partialEnergy+1);
  for(let i=0;i<46;i++)step(true);
  assert.equal(pilot.chargeProgress,1);
  assert.equal(pilot.ammo,1);
  const readyEnergy=pilot.capacitor;
  for(let i=0;i<30;i++)step(true);
  assert.ok(Math.abs(readyEnergy-weapon.holdEnergyPerSecond-pilot.capacitor)<1e-7);
  const beforeRelease=pilot.capacitor;
  step(false);
  assert.equal(pilot.ammo,0);
  assert.ok(pilot.capacitor>=beforeRelease && pilot.capacitor<beforeRelease+1);
  assert.equal(world.shots[0].weaponId,weapon.id);
});

test('a unique laser intercepts a rare heavy missile at its extended range and needs two pulses',()=>{
  const {world,pilot:attacker,order}=atWorkshop('kestrel-interceptor','narn-port');
  const grade=id=>hardwareGrades().find(item=>item.id===id);
  attacker.account.items=[hardwareInstance(grade('heavyLauncher_r1'),'rare-heavy')];
  order('fitItem',{itemId:'rare-heavy'});
  order('rearm',{quantity:1});
  const heavy=describeLoadout(attacker.loadoutId).secondary;
  assert.equal(heavy.id,'heavyLauncher_r1Weapon');
  assert.equal(heavy.damage,350);
  addPilot(world,'defender','Defender');
  const defender=world.pilots.get('defender');
  Object.assign(defender,{docked:true,portId:'narn-port'});
  defender.account.items=[hardwareInstance(grade('defenseLaser_u'),'unique-laser',{mode:'legacy'})];
  serviceOrder(defender,{id:1,action:'fitItem',itemId:'unique-laser'},world);
  const defense=describeLoadout(defender.loadoutId).secondary;
  assert.equal(defense.id,'defenseLaser_uWeapon');
  assert.equal(defense.range,612);
  // The defender sits 560 m out: beyond the stock Guardian's 490 m, inside the unique laser's 612 m.
  assert.ok(defense.range>490);

  Object.assign(attacker,{docked:false,x:4500,y:0,z:4500});
  Object.assign(defender,{docked:false,x:4500,y:0,z:5060});
  world.targets=[];
  startTestDuel(world,attacker,defender);
  fireMount(world,attacker,'secondary',heavy.lockSeconds);
  const missile=world.shots[0];
  assert.equal(missile.lockId,defender.id);
  for(let i=0;i<12 && missile.interceptHealth===undefined;i++)tick(world,1/30);
  assert.equal(missile.interceptHealth,1);
  assert.ok(world.shots.includes(missile));
  for(let i=0;i<20;i++)tick(world,1/30);
  assert.ok(!world.shots.includes(missile));
  assert.equal(defender.shield,defender.maxShield);
});

test('both fitted point defenses engage inbound lane missiles and a dry minigun holds fire',()=>{
  for(const outfitId of ['defenseLaser','defenseMinigun']) {
    const {world,pilot,order}=atWorkshop();
    order('buyOutfit',{outfitId});
    const weapon=describeLoadout(pilot.loadoutId).secondary;
    assert.ok(weapon.pointDefense);
    assert.equal(pilot.ammo,0);
    if(weapon.ammo)order('rearm',{quantity:1});
    const raider={id:'raider',x:4500,y:0,z:4680};
    Object.assign(pilot,{docked:false,x:4500,y:0,z:4500});
    assert.ok(launchLaneMissile(world,raider,pilot));
    for(let i=0;i<4;i++)advanceShots(world,1/30);
    assert.equal(pilot.ammo,0);
    assert.equal(pilot.capacitor,100-weapon.energyCost);
    assert.ok(world.impacts.some(hit=>hit.layer==='destruction' && hit.weaponId===weapon.id));
    assert.ok(world.shots.every(shot=>shot.kind!=='missile'));
    if(!weapon.ammo)continue;
    pilot.kineticCooldown=0;
    assert.ok(launchLaneMissile(world,raider,pilot));
    advanceShots(world,1/30);
    assert.ok(world.shots.some(shot=>shot.kind==='missile'));
    assert.equal(pilot.capacitor,100-weapon.energyCost);
  }
});

test('manual beam and coil fire intercept inbound missiles before the defending hull is struck',()=>{
  for(const group of ['primary','secondary']){
    const {world,pilot}=atWorkshop();
    Object.assign(pilot,{docked:false,x:4500,y:0,z:4500});
    const [dx,dy]=describeLoadout(pilot.loadoutId)[group].offset;
    const launcher={id:'raider',x:pilot.x+dx,y:pilot.y+dy,z:pilot.z+135};
    assert.ok(launchLaneMissile(world,launcher,pilot));
    const missile=world.shots[0];
    fireMount(world,pilot,group,1/30);
    for(let i=0;i<14;i++)advanceShots(world,1/30);
    assert.equal(pilot.shield,pilot.maxShield);
    assert.ok(!world.shots.includes(missile));
    assert.ok(world.impacts.some(hit=>hit.targetId==='missile-'+missile.id && hit.layer==='destruction'));
  }
});

test('laser damage declines throughout its extended reach and heavy ordnance trades agility for reach',()=>{
  const shoot=distance=>{
    const {world,pilot}=atWorkshop();Object.assign(pilot,{docked:false,x:4500,y:0,z:4500});
    const gun=describeLoadout(pilot.loadoutId).primary;
    const target=createDrone('marker','Marker',pilot.x+gun.offset[0],pilot.y+gun.offset[1],pilot.z+gun.offset[2]+distance,100,5);
    world.targets=[target];fireMount(world,pilot,'primary',1/30);
    return target.maxShield-target.shield;
  };
  assert.ok(shoot(300)>shoot(1200));
  assert.ok(shoot(1200)>shoot(2900));
  const range=describeLoadout().primary.range;
  const edge=shoot(range-50);
  assert.ok(shoot(2900)>edge && edge>0);
  assert.equal(shoot(range+50),0);
  const missiles=[weapons.lightGuided,weapons.mediumGuided,weapons.heavyGuided];
  for(const missile of missiles)assert.ok(missile.speed>600);
  for(let i=1;i<missiles.length;i++){
    assert.ok(missiles[i].range>missiles[i-1].range);
    assert.ok(missiles[i].speed/missiles[i].turnRate>missiles[i-1].speed/missiles[i-1].turnRate);
  }
  const extendedAnvil=weapons.heavyLauncher_eWeapon;
  assert.ok(extendedAnvil.range>weapons.heavyGuided.range);
  assert.ok(Object.values(weapons).every(w=>w.range>0 && (w.primitive==='charged_projectile' || w===extendedAnvil || w.range<=weapons.heavyGuided.range)));
});

test('a charged gun uses only supplied energy, permits cancellation and trips once when holding energy runs out',()=>{
  const {world,pilot}=atWorkshop();
  Object.assign(pilot,{docked:false,x:0,y:900,z:0,capacitor:2});
  const gun=describeLoadout().secondary;
  setInput(world,pilot.id,{seq:1,kinetic:true});
  updateSecondaryTrigger(world,pilot,gun.chargeSeconds);
  assert.ok(Math.abs(pilot.chargeProgress-2/gun.energyCost)<1e-9);
  assert.equal(pilot.capacitor,0);
  const progress=pilot.chargeProgress;
  updateSecondaryTrigger(world,pilot,1/30);
  assert.equal(pilot.chargeProgress,progress);
  setInput(world,pilot.id,{seq:2,cancelCharge:true});
  updateSecondaryTrigger(world,pilot,1/30);
  assert.equal(pilot.chargeProgress,0);
  assert.equal(pilot.ammo,30);

  let seq=2;
  const step=kinetic=>{setInput(world,pilot.id,{seq:++seq,kinetic});tick(world,1/30);};
  for(let i=0;i<70 && pilot.chargeProgress<1;i++)step(true);
  assert.equal(pilot.chargeProgress,1,'reactor can fund a slow wind from empty');
  for(let i=0;i<180 && !pilot.chargeTripped;i++)step(true);
  assert.equal(pilot.chargeTripped,true);
  for(let i=0;i<30;i++)step(true);
  assert.ok(pilot.capacitor>5);assert.equal(pilot.chargeProgress,0);
  step(false);assert.equal(pilot.ammo,30);assert.ok(!pilot.chargeTripped);
});

test('primary hits while winding, holding and releasing a coilgun; both shots can damage the same target',()=>{
  const {world,pilot}=atWorkshop();
  Object.assign(pilot,{docked:false,x:0,y:900,z:0});
  world.targets=[createDrone('plate','Plate',2,899,165,600,16)];
  let seq=0;
  const step=(fire,kinetic)=>{setInput(world,pilot.id,{seq:++seq,fire,kinetic});tick(world,1/30);};
  const hit=weapon=>world.impacts.some(i=>i.targetId==='plate' && i.weaponId===weapon && i.tick===world.tick);
  step(true,true);assert.ok(hit('lumen'));assert.ok(pilot.chargeProgress>0 && pilot.chargeProgress<1);
  while(pilot.chargeProgress<1)step(false,true);
  step(true,true);assert.ok(hit('lumen'));assert.equal(pilot.chargeProgress,1);
  for(let i=0;i<8;i++)step(false,true);
  const before=pilot.capacitor,ammo=pilot.ammo;
  step(true,false);
  assert.ok(hit('lumen'));
  // The rail is now fast enough (owner 2026-11-29) to cross the 165 m to the plate inside its first tick.
  assert.ok(world.shots.some(s=>s.weaponId==='rail' && s.birthTick===world.tick) || world.impacts.some(i=>i.weaponId==='rail' && i.tick===world.tick));
  assert.equal(pilot.ammo,ammo-1);assert.ok(before-pilot.capacitor>6 && before-pilot.capacitor<=7);
  for(let i=0;i<5;i++)step(false,false);
  assert.ok(world.impacts.some(i=>i.targetId==='plate' && i.weaponId==='rail'));
});

test('a light launcher can lock and fire on the same tick as the primary gun',()=>{
  const {world,pilot,order}=atWorkshop('kestrel-interceptor');
  order('buyOutfit',{outfitId:'lightLauncher'});order('rearm',{quantity:1});
  Object.assign(pilot,{docked:false,x:0,y:900,z:0});
  world.targets=[createDrone('plate','Plate',0,900,230,600,18)];
  const fit=describeLoadout(pilot.loadoutId);
  let seq=0;
  while(pilot.ammo && seq<100){
    const finishing=pilot.lockProgress+1/30/fit.secondary.lockSeconds>=1;
    setInput(world,pilot.id,{seq:++seq,kinetic:true,fire:finishing});tick(world,1/30);
  }
  assert.equal(pilot.ammo,0);
  for(const weapon of [fit.primary,fit.secondary])assert.ok(world.shots.some(s=>s.weaponId===weapon.id && s.birthTick===world.tick));
  const hits=new Set();
  for(let i=0;i<25;i++){
    setInput(world,pilot.id,{seq:++seq});tick(world,1/30);
    for(const impact of world.impacts.filter(i=>i.targetId==='plate'))hits.add(impact.weaponId);
  }
  assert.deepEqual(hits,new Set([fit.primary.id,fit.secondary.id]));
});

test('Artemis winds its battery and reacquires a fresh firing solution after losing its target',()=>{
  const {world,pilot}=atWorkshop();
  Object.assign(pilot,{docked:false,x:0,y:900,z:400});
  const npc={id:'review-artemis',kind:'escort',hullId:'artemis',x:0,y:900,z:0,yaw:0,pitch:0,hull:100,aggressor:pilot.id,responseDelay:0};
  world.traffic.push(npc);
  const advance=()=>{world.tick++;trainingResponse(world,1/30);};
  for(let i=0;i<8;i++)advance();
  assert.ok(npc.chargeProgress>0 && npc.chargeProgress<1 && npc.capacitor<100);
  pilot.docked=true;advance();npc.aggressor=pilot.id;pilot.docked=false;advance();
  assert.ok(npc.chargeProgress<.1);
  for(let i=0;i<30;i++)advance();
  assert.equal(world.shots.filter(s=>s.ownerId===npc.id && s.weaponId==='artemisRail').length,1);
});

test('rotary point defense intercepts on the same tick as manual primary fire',()=>{
  const {world,pilot,order}=atWorkshop();
  order('buyOutfit',{outfitId:'defenseMinigun'});order('rearm',{quantity:1});
  Object.assign(pilot,{docked:false,x:0,y:900,z:0});
  const fit=describeLoadout(pilot.loadoutId);
  world.targets=[createDrone('forward','Forward',0,900,180,300,14)];
  assert.ok(launchLaneMissile(world,{id:'flanker',x:180,y:900,z:0},pilot));
  for(let i=0;i<3;i++)tick(world,1/30);
  setInput(world,pilot.id,{seq:1,fire:true,kinetic:true});tick(world,1/30);
  assert.equal(pilot.ammo,0);
  assert.ok(world.impacts.some(i=>i.targetId==='forward' && i.weaponId===fit.primary.id));
  assert.ok(world.impacts.some(i=>i.layer==='destruction' && i.weaponId===fit.secondary.id));
  assert.equal(pilot.capacitor,100-fit.primary.energyCost-fit.secondary.energyCost);
});

test('every rare and signature rail scales winding and holding draw with impact before regulator savings',()=>{
  for(const suffix of ['_r1','_r2','_r3','_u']){
    const {world,pilot,order}=atWorkshop(undefined,'narn-port');
    const grade=hardwareGrades().find(item=>item.id==='railgun'+suffix);
    const rolled=hardwareInstance(grade,'rod-upgrade');
    pilot.account.items=[rolled,{id:'regulator',template:'regulator',stat:10}];
    order('fitItem',{itemId:'rod-upgrade'});order('rearm',{quantity:1});
    pilot.account.installedItemId='regulator';
    Object.assign(pilot,{docked:false,x:0,y:900,z:0});
    const gun=describeLoadout(pilot.loadoutId).secondary;
    assert.ok(Math.abs(gun.damage-(weapons.tungstenRail.damage+rolled.rolledBonus+rolled.signatureBonus))<1e-9,'main boost of the instance (a Unique rolls within 5 % of its published value)');
    assert.equal(gun.damage/gun.energyCost,4);
    assert.ok(Math.abs(gun.holdEnergyPerSecond/gun.energyCost-.10)<1e-10);
    setInput(world,pilot.id,{seq:1,kinetic:true});
    updateSecondaryTrigger(world,pilot,gun.chargeSeconds);
    assert.ok(Math.abs(pilot.capacitor-(100-.9*gun.energyCost))<1e-9);
    updateSecondaryTrigger(world,pilot,1);
    assert.ok(Math.abs(pilot.capacitor-(100-.9*(gun.energyCost+gun.holdEnergyPerSecond)))<1e-9);
    const before=pilot.capacitor;
    setInput(world,pilot.id,{seq:2});updateSecondaryTrigger(world,pilot,1/30);
    assert.equal(world.shots.at(-1).damage,gun.damage);
    assert.equal(pilot.capacitor,before);
  }
});

test('starter, upgraded and signature accelerators share rated conversion and preserve focused damage in flight',()=>{
  assert.deepEqual([weapons.rail,weapons.tungstenRail,weapons.railgun_uWeapon].map(w=>[w.damage,w.energyCost,Number(w.holdEnergyPerSecond.toFixed(3))]),
    [[38,9.5,.95],[80,20,2],[100,25,2.5]]);
  const {world,pilot}=atWorkshop();Object.assign(pilot,{docked:false,x:0,y:900,z:0});
  pilot.account.items=[{id:'focus',template:'focus',stat:10}];pilot.account.installedItemId='focus';
  const gun=describeLoadout(pilot.loadoutId).secondary;
  setInput(world,pilot.id,{seq:1,kinetic:true});updateSecondaryTrigger(world,pilot,gun.chargeSeconds);
  assert.equal(pilot.capacitor,100-gun.energyCost);
  setInput(world,pilot.id,{seq:2});updateSecondaryTrigger(world,pilot,1/30);
  assert.ok(Math.abs(world.shots[0].damage-gun.damage*1.10)<1e-9);
  const hit=distance=>{
    const body={shield:0,armor:500,hull:500};
    applyHit(body,{...gun,damage:world.shots[0].damage},distance);
    return 500-body.armor;
  };
  assert.ok(Math.abs(hit(gun.fullRange)-gun.energyCost*4*1.1*1.45)<1e-9);
  assert.ok(Math.abs(hit(gun.range)-hit(gun.fullRange)*gun.endDamage)<1e-9);
});

test('a long-range slug crosses a missile between frames and publishes its destruction contact',()=>{
  const {world,pilot}=atWorkshop();
  Object.assign(pilot,{docked:false,x:0,y:450,z:-400});
  const gun=describeLoadout(pilot.loadoutId).secondary;
  const muzzle=launchFrame(pilot,gun.offset);
  const hostile={id:'lane-raider',x:muzzle.x,y:muzzle.y,z:muzzle.z+140};
  assert.ok(launchLaneMissile(world,hostile,pilot));
  const missile=world.shots.at(-1);
  pilot.input={kinetic:true};
  updateSecondaryTrigger(world,pilot,gun.chargeSeconds);
  pilot.input={kinetic:false};
  updateSecondaryTrigger(world,pilot,1/30);
  for(let i=0;i<3;i++){world.tick++;advanceShots(world,1/30);}
  const hit=world.impacts.find(event=>event.targetId==='missile-'+missile.id);
  assert.ok(hit);
  const visible=impactSnapshot(world,hit);
  assert.equal(visible.weaponId,gun.id);
  assert.equal(visible.layer,'destruction');
  assert.ok(Number.isFinite(visible.z));
  assert.equal(world.shots.some(s=>s.id===missile.id),false);
});


