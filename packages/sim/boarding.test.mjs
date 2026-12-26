import {crewShip} from './npc-pilots.mjs';
import {lootOrder} from './boarding-loot.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceBoarding,boardPirate,boardingChance,boardingTargets,hatchScanStatus,scanHatch,restorePrizeRunners,boardingCredits,BOARDING_CHANNEL_MS,BOARDING_REPEL_MS,SCUTTLE_MS,BOARDING_RADIUS,resolvePrizeDamage} from './boarding.mjs';
import {replacementFit,describeLoadout} from './flight-content.mjs';
import {fireMount,trainingResponse} from './flight-combat.mjs';
import {trafficWeapon,reactToAttack} from './flight-traffic.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {addPilot,createWorld,snapshot,tick} from './flight.mjs';

function encounter(random) {
  const world=createWorld('new_harbor');
  world.randomPrize=random;
  const target=world.targets.find(target=>target.boardable);
  addPilot(world,'a','Ada');
  const pilot=world.pilots.get('a');
  Object.assign(pilot,{x:target.x,y:target.y,z:target.z-55,speed:12});
  return {world,target,pilot};
}

function damage(world,target,fraction) {
  const before=target.hull;
  target.hull=target.hp=target.maxHull*fraction;
  return resolvePrizeDamage(world,target,before);
}

test('customs credits the successful smuggler seizure once, even inside port sensor coverage',()=>{
  const {world,pilot}=encounter(()=>0);
  const port=world.sites.find(s=>s.kind==='port');
  const target={id:'wanted-runner',name:'Wanted runner',kind:'freighter',hullId:'lantern',frontierRole:'smuggler',
    x:port.x,y:port.y,z:port.z+180,hull:80,maxHull:80,cargoStock:3,creditStock:30};
  world.raiders=[target];
  Object.assign(pilot,{x:target.x,y:target.y,z:target.z-45,speed:0});
  pilot.account.localHeat={new_harbor:2,epsilon:1};
  reactToAttack(world,target,pilot);
  assert.equal(pilot.account.localHeat.new_harbor,2);
  assert.ok(damage(world,target,.1));
  addPilot(world,'observer','Observer');
  boardPirate(world,pilot,{action:'plunder',targetId:target.id},100);
  advanceBoarding(world,undefined,100+BOARDING_CHANNEL_MS);
  advanceBoarding(world,undefined,101+BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  assert.deepEqual(pilot.account.localHeat,{new_harbor:1,epsilon:1});
  assert.deepEqual(pilot.account.combatRecord.localService,{new_harbor:1});
  assert.equal(world.pilots.get('observer').account.combatRecord?.localService,undefined);
});

test('both named prize captains field stronger batteries and can be disabled while returning fire',()=>{
  for(const [systemId,weapon] of [['new_harbor','jackalRepeater'],['meridian_spur','spurInduction']]){
    const world=createWorld(systemId),ship=world.targets.find(target=>target.championKey);
    const stock=fleetFits[ship.hullId],gun=trafficWeapon({...ship,championKey:undefined});
    assert.ok(ship.maxShield>stock.shield && ship.maxArmor>stock.armor && ship.maxHull>stock.hull);
    assert.ok(trafficWeapon(ship).damage/trafficWeapon(ship).cooldown>gun.damage/gun.cooldown);
    addPilot(world,'challenger','Ada');
    const pilot=world.pilots.get('challenger');
    Object.assign(pilot,{x:ship.x,y:ship.y,z:ship.z-120,docked:false});
    ship.aggressor=pilot.id;
    trainingResponse(world,.05);
    assert.equal(world.shots.find(shot=>shot.ownerId===ship.id).weaponId,weapon);
    assert.ok(damage(world,ship,.10));
    assert.equal(trafficWeapon(ship),null);
  }
});

test('Salt Jackal flies a bounded crossing pass and brakes to rest after disable',()=>{
  const {world,target,pilot}=encounter();
  Object.assign(pilot,{z:target.z-350,speed:0,docked:false});
  const origin={x:target.x,y:target.y,z:target.z};
  for(let i=0;i<10;i++)tick(world,.05);
  assert.equal(target.x,origin.x);
  target.aggressor=pilot.id;
  let left=false,right=false;
  for(let i=0;i<160;i++){
    tick(world,.05);
    const offset=target.x-origin.x;
    left ||= offset< -80;
    right ||= offset>80;
    assert.ok(Math.hypot(offset,target.y-origin.y,target.z-origin.z)<111);
  }
  assert.ok(left && right);
  const before=[target.x,target.y,target.z],speed=target.speed;
  assert.ok(speed>0,'the crossing pass carries momentum');
  assert.ok(damage(world,target,.1));
  assert.equal(target.speed,speed,'disabling the engines leaves the ship in motion');
  tick(world,.25);
  assert.notDeepEqual([target.x,target.y,target.z],before);
  assert.ok(target.speed>0&&target.speed<speed);
  for(let i=0;i<24;i++)tick(world,.25);
  assert.equal(target.speed,0);
  const stopped=[target.x,target.y,target.z];
  tick(world,.25);
  assert.deepEqual([target.x,target.y,target.z],stopped);
});

test('Broken Tooth trades four seconds of gunfire for one interruptible shield restart',()=>{
  for(const interrupt of [false,true]){
    const world=createWorld('meridian_spur'),ship=world.targets.find(t=>t.championKey);
    addPilot(world,'a','Ada');
    const pilot=world.pilots.get('a');
    Object.assign(pilot,{x:ship.x,y:ship.y,z:ship.z-140,yaw:0,pitch:0,roll:0,docked:false});
    ship.shield=8;
    ship.aggressor=pilot.id;
    for(let i=0;i<40;i++)tick(world,.05);
    assert.ok(ship.shieldRestartRemaining>0);
    assert.equal(ship.shield,8);
    assert.match(snapshot(world).targets.find(t=>t.id===ship.id).combatReadout,/hit to interrupt/);
    assert.equal(ship.batteryCycle,undefined);
    if(interrupt){
      fireMount(world,pilot,'primary',.05);
      assert.equal(ship.shieldRestartRemaining,0);
      assert.match(ship.combatReadout,/interrupted/);
    }
    for(let i=0;i<45;i++)tick(world,.05);
    assert.equal(ship.shield,interrupt?0:40);
    assert.ok(ship.batteryCycle>0);
    ship.shield=0;
    for(let i=0;i<90;i++)tick(world,.05);
    assert.equal(ship.shield,0);
  }
});

test('saved prize runners keep damage, disabled state and spent cargo across reloads',()=>{
  const {target}=encounter();
  const old={...target,hp:8.6,hull:8.6,shield:0,armor:7,
    disabled:true,boardingState:'plundered',plundered:true,stock:0};
  const [restored]=restorePrizeRunners([target],[old]);
  assert.equal(restored.hull,8.6);
  assert.equal(restored.hp,restored.hull);
  assert.equal(restored.shield,0);
  assert.equal(restored.armor,7);
  assert.equal(restored.disabled,true);
  assert.equal(restored.stock,0);
  assert.equal(restored.boardingState,'plundered');
  assert.deepEqual(restorePrizeRunners([target],[restored]),[restored]);
  const [scuttled]=restorePrizeRunners([target],[{...old,plundered:false,hp:0,hull:0,destroyed:true,boardingState:'scuttled',stock:5}]);
  assert.deepEqual([scuttled.hp,scuttled.hull,scuttled.stock,scuttled.destroyed],[0,0,0,true]);
});

test('the wing triangulates one hatch from two distinct bearings and the server rolls the displayed odds',()=>{
  const {world,target,pilot}=encounter(()=>.359);
  const scan={action:'scanHatch',targetId:target.id};
  assert.equal(hatchScanStatus(pilot,target),'scanner');
  scanHatch(world,pilot,scan);assert.equal(target.hatchBearings,undefined);
  pilot.loadoutId=replacementFit(describeLoadout(pilot.loadoutId),'gateScanner').id;
  assert.equal(boardingChance(target),.33);
  scanHatch(world,pilot,scan);
  assert.equal(boardingChance(target),.39);
  scanHatch(world,pilot,scan);
  assert.equal(hatchScanStatus(pilot,target),'angle');
  addPilot(world,'b','Bea');
  const wing=world.pilots.get('b');
  Object.assign(wing,{loadoutId:pilot.loadoutId,x:target.x+50*Math.sin(Math.PI/3),y:target.y,z:target.z-25,speed:0});
  scanHatch(world,wing,scan);
  assert.equal(boardingChance(target),.43);
  assert.equal(hatchScanStatus(pilot,target),'complete');
  assert.deepEqual(restorePrizeRunners([target],[structuredClone(target)])[0].hatchBearings,target.hatchBearings);
  Object.assign(target,{disabled:true,boardingState:'disabled'});
  boardPirate(world,pilot,{action:'plunder',targetId:target.id},0);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'plundered');
  assert.equal(target.prizeManifest.length,2);
});

test('one pilot can map both bearings and a failed breach scuttles even a surveyed prize',()=>{
  const rolls=[.43,.999],{world,target,pilot}=encounter(()=>rolls.shift());
  const scan={targetId:target.id};
  pilot.loadoutId=replacementFit(describeLoadout(pilot.loadoutId),'gateScanner').id;
  pilot.speed=31;
  assert.equal(hatchScanStatus(pilot,target),'speed');
  pilot.speed=0;pilot.z=target.z-231;
  assert.equal(hatchScanStatus(pilot,target),'range');
  pilot.z=target.z-10;
  assert.equal(hatchScanStatus(pilot,target),'range');
  pilot.z=target.z-55;
  assert.throws(()=>scanHatch(world,pilot,scan,()=>{throw Error('offline');}),/offline/);
  assert.equal(target.hatchBearings,undefined);
  scanHatch(world,pilot,scan);
  pilot.x=target.x+55;pilot.z=target.z;
  scanHatch(world,pilot,scan);
  Object.assign(target,{disabled:true,boardingState:'disabled'});
  boardPirate(world,pilot,'plunder',0);
  assert.equal(hatchScanStatus(pilot,target),'unavailable');
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'repelled');
  boardPirate(world,pilot,{action:'plunder',attempt:2,targetId:target.id},target.boardingRetryAt);
  advanceBoarding(world,undefined,target.boardingEndsAt);
  assert.equal(target.boardingState,'scuttled');
  assert.equal(rolls.length,0);
});

test('disabling requires a surviving hull at or below 20%, and continued fire destroys the prize',()=>{
  const {world,target}=encounter(()=>0);
  assert.equal(damage(world,target,.201),false);
  assert.equal(damage(world,target,.20),true);
  assert.equal(target.boardingState,'disabled');
  assert.equal(damage(world,target,0),false);
  assert.equal(target.boardingState,'destroyed');
  assert.equal(target.stock,0);
  const lethal=encounter(()=>0);
  assert.equal(damage(lethal.world,lethal.target,0),false);
  assert.equal(lethal.target.hull,0);
  assert.equal(lethal.target.stock,0);
});

test('only a current ready pilot can reserve the authored prize, and drift cancels without a roll',()=>{
  const {world,target,pilot}=encounter(()=>{throw new Error('Unexpected roll');});
  Object.assign(target,{disabled:true,boardingState:'disabled'});
  const command={action:'plunder',targetId:target.id,attempt:1};
  boardPirate(world,pilot,{...command,targetId:'other'},0);
  boardPirate(world,{...pilot},command,0);
  pilot.speed=12.01;boardPirate(world,pilot,command,0);
  pilot.speed=12;pilot.z-=BOARDING_RADIUS;boardPirate(world,pilot,command,0);
  assert.equal(target.boardingState,'disabled');
  pilot.z+=BOARDING_RADIUS;boardPirate(world,pilot,command,0);
  assert.equal(target.boardingState,'boarding');
  assert.equal(snapshot(world).targets[0].boardingPilotId,pilot.id);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS-1);
  assert.equal(target.boardingAttempts,0);
  pilot.docked=true;advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingAttempts,0);
  assert.equal(target.boardingState,'disabled');
  assert.equal(target.boardingPilotId,undefined);
});

test('the second failed breach fires one terminal blast and fences racing pilots and stale retries',()=>{
  const rolls=[.33,.999];
  const {world,target,pilot}=encounter(()=>rolls.shift());
  Object.assign(target,{disabled:true,boardingState:'disabled'});
  addPilot(world,'b','Bea');
  const peer=world.pilots.get('b');
  Object.assign(peer,{x:pilot.x,y:pilot.y,z:pilot.z,speed:pilot.speed});
  const order={action:'plunder',targetId:target.id,attempt:1};
  boardPirate(world,pilot,order,0);
  boardPirate(world,peer,order,0);
  assert.equal(target.boardingPilotId,pilot.id);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'repelled');
  assert.ok(target.hull>0);
  assert.equal(world.impacts.filter(event=>event.layer==='destruction').length,0);
  boardPirate(world,peer,order,BOARDING_CHANNEL_MS+9000);
  assert.equal(target.boardingState,'repelled','a stale attempt number is refused');
  boardPirate(world,peer,{...order,attempt:2},BOARDING_CHANNEL_MS+9000);
  advanceBoarding(world,undefined,2*BOARDING_CHANNEL_MS+9000);
  assert.equal(target.hull,0);
  assert.equal(world.impacts.filter(event=>event.layer==='destruction').length,1);
  assert.equal(target.creditStock,0);
  assert.equal(target.cargoStock,0);
  const later=2*BOARDING_CHANNEL_MS+18000;
  boardPirate(world,peer,order,later);
  boardPirate(world,peer,'plunder',later);
  boardPirate(world,peer,{...order,attempt:3},later);
  advanceBoarding(world,undefined,later+BOARDING_CHANNEL_MS);
  assert.equal(target.boardingState,'scuttled');
  assert.equal(target.stock,0);
  assert.equal(rolls.length,0);
  assert.equal(pilot.account.crates+peer.account.crates,0);
});

test('a failed checkpoint rolls back all pilot awards and the attempt together',()=>{
  const {world,target,pilot}=encounter(()=>.3299);
  Object.assign(target,{disabled:true,boardingState:'disabled'});
  const before={...target};
  const order={action:'plunder',targetId:target.id};
  boardPirate(world,pilot,order,0);
  assert.throws(()=>advanceBoarding(world,()=>{throw new Error('offline');},BOARDING_CHANNEL_MS),/offline/);
  assert.deepEqual(target,before);
  assert.equal(target.plundered,undefined);
  assert.equal(snapshot(world).targets[0].prizeManifest,undefined);
  assert.equal(pilot.account.crates,0);
  boardPirate(world,pilot,order,BOARDING_CHANNEL_MS);
  advanceBoarding(world,undefined,2*BOARDING_CHANNEL_MS);
  assert.equal(target.plundered,true);
  assert.deepEqual(snapshot(world).targets[0].prizeManifest,[{name:'Ada',crates:5,credits:475}]); // (150 class bonus + 40 purse) x 2.5 champion
  assert.equal(pilot.account.crates,0);
  assert.equal(pilot.account.recoverySeals ?? 0,0);
  assert.deepEqual(target.lootManifest.cargo,[{commodityId:'pressure-seals',quantity:5}]);
});

test('a failed scuttle checkpoint restores the living prize and withdraws its blast',()=>{
  const {world,target,pilot}=encounter(()=>1);
  Object.assign(target,{disabled:true,boardingState:'disabled',scuttleMs:30000});
  const before=structuredClone(target);
  boardPirate(world,pilot,'plunder',0);
  assert.throws(()=>advanceBoarding(world,()=>{throw Error('offline');},BOARDING_CHANNEL_MS),/offline/);
  assert.deepEqual(target,before);
  assert.equal(world.impacts.length,0);
  assert.doesNotMatch(pilot.account.receipt ?? '',/self-destructing/);
});

test('fitted breach guidance improves the boarder’s actual completion roll and respects the hatch cap',()=>{
  for (const fittedOnBoarder of [false,true]) {
    const {world,target,pilot}=encounter(()=>.38);
    addPilot(world,'wing','Wing');
    const holder=fittedOnBoarder ? pilot : world.pilots.get('wing');
    holder.account.items=[{id:'guidance',template:'plunder-chance',stat:6}];
    holder.account.installedItemId='guidance';
    Object.assign(target,{disabled:true,boardingState:'disabled'});
    boardPirate(world,pilot,{action:'plunder',targetId:target.id},0);
    advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
    assert.equal(target.boardingState,fittedOnBoarder ? 'plundered' : 'repelled');
  }
  const {target,pilot}=encounter(()=>0);
  pilot.account.items=[{id:'guidance',template:'plunder-chance',stat:16}];
  pilot.account.installedItemId='guidance';
  target.hatchBearings=[{x:0,y:0,z:1},{x:1,y:0,z:0}];
  assert.equal(boardingChance(target,pilot),.59);
  pilot.account.combatRecord={kills:5};assert.equal(boardingChance(target,pilot),.69);
  pilot.account.combatRecord={kills:40};assert.equal(boardingChance(target,pilot),.79);
});

test('a travelling patrol can be disabled, boarded and then destroyed by pilot fire',()=>{
  const w=createWorld();addPilot(w,'a','Ada');tick(w,.1);
  const ship=w.ambientTraffic.find(t=>t.kind==='patrol'),p=w.pilots.get('a');
  Object.assign(ship,{shield:0,armor:0,hull:ship.maxHull*.10+6});
  Object.assign(p,{x:ship.x,y:ship.y+1.5,z:ship.z-50,yaw:0,pitch:0,roll:0});
  fireMount(w,p,'primary',.1);
  assert.ok(ship.disabled && ship.hull>0);
  assert.equal(snapshot(w).traffic.find(t=>t.id===ship.id).boardingState,'disabled');
  w.randomPrize=()=>0;boardPirate(w,p,{action:'plunder',targetId:ship.id},0);
  advanceBoarding(w,undefined,BOARDING_CHANNEL_MS);
  assert.ok(ship.plundered);
  assert.equal(p.account.crates,0);
  assert.ok(ship.lootManifest.cargo[0].quantity>0);
  assert.equal(lootOrder(w,p,{action:'takeLoot',targetId:ship.id,revision:0,commodityId:'pressure-seals',quantity:1}),true);
  assert.equal(p.account.crates,1);
  for(let i=0;i<6 && ship.hull>0;i++){p.energyCooldown=0;p.capacitor=100;fireMount(w,p,'primary',.1);}
  assert.ok(ship.destroyed);
});

test('neutral and dueling pilots keep their cargo through disable, attempted boarding, and repair',()=>{
  const w=createWorld();addPilot(w,'a','Ada');addPilot(w,'v','Vic');
  const a=w.pilots.get('a'),v=w.pilots.get('v');
  Object.assign(a,{x:2000,y:500,z:2000,yaw:0,pitch:0,roll:0});
  Object.assign(v,{x:2000,y:500,z:2045,shield:0,armor:0,hull:v.maxHull*.10+6});
  v.account.crates=2;
  const credits=a.account.credits,victimCredits=v.account.credits;
  function attemptBoarding(){
    assert.ok(!boardingTargets(w).includes(v));
    const order={action:'plunder',targetId:v.id};
    scanHatch(w,a,order);boardPirate(w,a,order,0);advanceBoarding(w,undefined,BOARDING_CHANNEL_MS);
    assert.equal(v.account.crates,2);assert.equal(a.account.crates,0);
    assert.equal(a.account.credits,credits);assert.equal(v.account.credits,victimCredits);
    assert.equal(v.hatchBearings,undefined);assert.ok(!v.plundered);
  }
  attemptBoarding();startTestDuel(w,a,v);
  fireMount(w,a,'primary',.1);assert.ok(v.disabled && v.hull>0);
  attemptBoarding();assert.ok(!v.boardable);
  for(let i=0;i<45;i++)tick(w,1);
  assert.ok(!v.disabled && !v.boardable);
});

test('a disabled Omega stays in Sol as a boardable hull after its fleet leaves',async()=>{
  const {createRegion,tickRegion}=await import('./regional.mjs');
  const region=createRegion(),world=region.get('sol');
  const {fleetFits}=await import('./faction-fleet.mjs');
  const fit=fleetFits.omega;
  const wave=world.fleetWaves.find(group=>group.id==='terran-line');
  const ship={id:'sol-test-omega',name:'Sol test destroyer',hullId:'omega',kind:'escort',
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield};
  wave.members.push(ship);
  for(let i=0;i<12;i++)tickRegion(region,1);
  ship.hull=ship.maxHull*.09;
  assert.ok(resolvePrizeDamage(world,ship,ship.maxHull));
  const start=[ship.x,ship.y,ship.z];
  for(let i=0;i<8;i++)tickRegion(region,1);
  const {x,y,z}=ship;
  assert.notDeepEqual([x,y,z],start);
  assert.equal(ship.speed,0);
  for(let i=0;i<500 && world.fleetWaves.includes(wave);i++)tickRegion(region,1);
  assert.ok(!world.fleetWaves.includes(wave));
  const prize=snapshot(world).traffic.filter(t=>t.id===ship.id);
  assert.equal(prize.length,1);
  assert.deepEqual([prize[0].x,prize[0].y,prize[0].z],[x,y,z]);
  addPilot(world,'a','Ada');const a=world.pilots.get('a');
  Object.assign(a,{x,y:y+30,z,speed:0});world.randomPrize=()=>0;
  boardPirate(world,a,{action:'plunder',targetId:ship.id},0);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(ship.boardingState,'plundered');
});



test('boarding keeps a freighter’s manifest, splits its remaining purse and preserves oversized freight for collection',()=>{
  const {world,pilot}=encounter(()=>0);
  const bulk={id:'bonded-hauler',name:'Bonded Hauler',kind:'freighter',hullId:'bulk-freighter',x:2100,y:0,z:200,hull:250,maxHull:250};
  const small={id:'mail-cutter',kind:'freighter',hullId:'cargo'};
  for(const ship of [bulk,small])crewShip(ship,'civilian');
  assert.ok(bulk.cargoStock>small.cargoStock && bulk.creditStock>small.creditStock);
  Object.assign(bulk,{cargoStock:7,creditStock:99,manifest:{id:'machine-spares',name:'Machine spares'}});
  world.traffic.push(bulk);
  addPilot(world,'b','Ben');
  const wing=world.pilots.get('b');
  pilot.account.crates=13;wing.account.crates=11; // the Meridian's 14-unit hold is nearly full, so a two-unit share cannot load
  pilot.x=bulk.x;pilot.y=bulk.y;pilot.z=bulk.z;
  let seals=0;
  world.sealLoot=(p,offer)=>{assert.equal(offer.salvageRole,'freighter');seals++;};
  assert.ok(damage(world,bulk,.1));
  boardPirate(world,pilot,{action:'plunder',targetId:bulk.id},0);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(seals,2);
  assert.equal(bulk.stock+bulk.cargoStock+bulk.creditStock,0);
  assert.deepEqual(bulk.prizeManifest.map(s=>[s.commodityId,s.crates,s.credits]),[['machine-spares',4,312],['machine-spares',3,312]]); // heavy hull: (525 class bonus + 99 purse) split two ways
  assert.deepEqual(bulk.lootManifest.cargo,[{commodityId:'machine-spares',quantity:7}]);
  assert.equal(pilot.account.recoveryCargo,undefined);
  assert.equal(wing.account.recoveryCargo,undefined);
  assert.equal(wing.account.commodityCargo,undefined);
  assert.equal(pilot.account.credits,432);
  assert.equal(wing.account.credits,432);
  const collect=(member,quantity,revision)=>lootOrder(world,member,{action:'takeLoot',targetId:bulk.id,
    revision,commodityId:'machine-spares',quantity});
  assert.equal(collect(pilot,1,0),false);
  assert.equal(bulk.lootManifest.cargo[0].quantity,7);
  pilot.account.crates=0;
  assert.equal(collect(pilot,1,0),true);
  assert.equal(collect(pilot,1,0),false);
  Object.assign(wing,{x:bulk.x,y:bulk.y,z:bulk.z,speed:0});
  assert.equal(collect(wing,1,1),true);
  assert.equal(pilot.account.commodityCargo['machine-spares'],1);
  assert.equal(wing.account.commodityCargo['machine-spares'],1);
  assert.equal(bulk.lootManifest.cargo[0].quantity,5);
});

// The cost of a first failed breach, on the real New Harbor prize.
function breach(random=()=>.999){
  const {world,target,pilot}=encounter(random);
  Object.assign(target,{disabled:true,boardingState:'disabled',cargoStock:7,stock:7,creditStock:40});
  boardPirate(world,pilot,{action:'plunder',targetId:target.id},0);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  return {world,target,pilot};
}
const again=(world,pilot,target,now)=>boardPirate(world,pilot,{action:'plunder',targetId:target.id,attempt:target.boardingAttempts+1},now);
const blasts=world=>world.impacts.filter(event=>event.layer==='destruction').length;

test('a first failed breach keeps the ship, costs a third of the cargo and credits and gives a better second attempt',()=>{
  const fresh=encounter().target;Object.assign(fresh,{cargoStock:7,creditStock:40});
  const {world,target,pilot}=breach();
  assert.equal(target.boardingState,'repelled');
  assert.equal(target.cargoStock,4);assert.equal(target.stock,4);assert.equal(target.creditStock,40);
  assert.ok(boardingCredits(target)<boardingCredits(fresh)&&boardingCredits(target)>=1);
  assert.ok(Math.abs(boardingChance(target,pilot)-boardingChance(fresh,pilot)-.15)<1e-9);
  assert.ok(snapshot(world).targets[0].scuttleMs>0);
  assert.equal(snapshot(world).targets[0].scuttleBy,undefined);
  again(world,pilot,target,BOARDING_CHANNEL_MS+100);
  assert.equal(target.boardingState,'repelled','the pause holds');
  const due=Math.floor(boardingCredits(target)),credits=pilot.account.credits;
  world.randomPrize=()=>0;
  again(world,pilot,target,BOARDING_CHANNEL_MS+BOARDING_REPEL_MS);
  advanceBoarding(world,undefined,2*BOARDING_CHANNEL_MS+BOARDING_REPEL_MS);
  assert.equal(target.boardingState,'plundered');
  assert.equal(target.scuttleMs,undefined,'the charges are safed');
  assert.equal(pilot.account.credits-credits,due);
  assert.equal(target.lootManifest.cargo[0].quantity,4);
  advanceBoarding(world,undefined,10*SCUTTLE_MS);
  assert.equal(target.boardingState,'plundered');assert.equal(blasts(world),0);
});

test('the last unit of cargo is never lost to a failed breach',()=>{
  const {world,target,pilot}=encounter(()=>.999);
  Object.assign(target,{disabled:true,boardingState:'disabled',cargoStock:1,stock:1,creditStock:0});
  boardPirate(world,pilot,'plunder',0);advanceBoarding(world,undefined,BOARDING_CHANNEL_MS);
  assert.equal(target.cargoStock,1);
  assert.ok(boardingCredits(target)>=1);
});

test('the charges scuttle an abandoned ship when the countdown ends, once, and warn the wing in range',()=>{
  const {world,target,pilot}=breach();
  addPilot(world,'b','Bo');
  const wing=world.pilots.get('b');Object.assign(wing,{docked:false,x:target.x,y:target.y,z:target.z-500});
  world.pilots.delete(pilot.id); // the boarder leaves
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS+SCUTTLE_MS-1);
  assert.equal(target.boardingState,'repelled');
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS+SCUTTLE_MS);
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS+SCUTTLE_MS+1000);
  assert.equal(target.boardingState,'scuttled');assert.ok(target.destroyed);
  assert.equal(blasts(world),1);
  assert.match(wing.account.lawNotice,/self-destructing/);
});

test('a team aboard holds the charges; an interrupted team finds the countdown spent',()=>{
  const late=BOARDING_CHANNEL_MS+SCUTTLE_MS-1000;
  for(const interrupted of [false,true]){
    const {world,target,pilot}=breach();
    advanceBoarding(world,undefined,late);
    world.randomPrize=()=>0;
    again(world,pilot,target,late);
    advanceBoarding(world,undefined,late+2000);
    assert.equal(target.boardingState,'boarding');assert.equal(blasts(world),0);
    if(interrupted){
      pilot.speed=40;
      advanceBoarding(world,undefined,late+2100);advanceBoarding(world,undefined,late+2200);
      assert.equal(target.boardingState,'scuttled');
    }else{
      advanceBoarding(world,undefined,late+BOARDING_CHANNEL_MS);
      assert.equal(target.boardingState,'plundered');
    }
  }
});

test('a breached ship reloaded mid-countdown keeps its remaining time on a restarted clock',()=>{
  const {world,target}=breach();
  advanceBoarding(world,undefined,BOARDING_CHANNEL_MS+20000);
  const [restored]=restorePrizeRunners(world.targets,JSON.parse(JSON.stringify(world.targets)));
  assert.equal(restored.scuttleMs,SCUTTLE_MS-20000);
  const reloaded=encounter(()=>0);
  reloaded.world.targets=[restored];
  Object.assign(reloaded.pilot,{x:restored.x,y:restored.y,z:restored.z-55,speed:0});
  advanceBoarding(reloaded.world,undefined,0);
  assert.equal(restored.scuttleMs,SCUTTLE_MS-20000,'time the game was closed does not count');
  again(reloaded.world,reloaded.pilot,restored,0); // the saved pause lies ahead of the new clock and is over
  assert.equal(restored.boardingState,'boarding');
});

test('a failed checkpoint on a first failed breach restores the cargo and arms nothing',()=>{
  const {world,target,pilot}=encounter(()=>.999);
  Object.assign(target,{disabled:true,boardingState:'disabled',creditStock:40});
  const before=structuredClone(target);
  boardPirate(world,pilot,'plunder',0);
  assert.throws(()=>advanceBoarding(world,()=>{throw Error('offline');},BOARDING_CHANNEL_MS),/offline/);
  assert.deepEqual(target,before);
});

test('continued fire on a breached ship destroys it and stops the countdown',()=>{
  const {world,target}=breach();
  damage(world,target,0);
  assert.equal(target.boardingState,'destroyed');assert.equal(target.scuttleMs,undefined);
  advanceBoarding(world,undefined,10*SCUTTLE_MS);
  assert.equal(blasts(world),0);
});
