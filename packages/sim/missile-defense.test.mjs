import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {advanceShots,createDrone,fireMount,launchFrame,launchLaneMissile} from './flight-combat.mjs';
import {describeLoadout,replacementFit} from './flight-content.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';
import {duelView,requestDuel} from './pilot-duels.mjs';
import {serviceOrder} from './port-services.mjs';
import {pinReferencePointDefense} from './point-defense-reference.mjs';
pinReferencePointDefense(); // engine bookkeeping test: certain hits and the previous lock and cycle times (owner 2026-11-29)

test('the lane raider launches its guided missile from its physical Kestrel rack',()=>{
  const world=createWorld('epsilon');
  addPilot(world,'pilot','Meridian');
  const target=world.pilots.get('pilot');
  Object.assign(target,{x:4500,y:120,z:5000});
  const raider={id:'raider',x:4500,y:0,z:5900,roll:.3};
  assert.ok(launchLaneMissile(world,raider,target));
  const shot=world.shots.at(-1),rack=describeLoadout('kestrel-interceptor').secondary;
  const muzzle=launchFrame(raider,rack.offset);
  assert.deepEqual([shot.x,shot.y,shot.z],[muzzle.x,muzzle.y,muzzle.z]);
  assert.equal(shot.mountId,rack.mountId);
  assert.deepEqual(shot.muzzle,rack.offset);
});

function approach({outfit,angle=0,shieldDrone=false,fire=false,coil=false}={}) {
  const world=createWorld('epsilon');
  addPilot(world,'pilot','Meridian');
  const pilot=world.pilots.get('pilot');
  if(outfit){
    Object.assign(pilot,{docked:true,portId:'station'});
    pilot.account.credits=500;
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:outfit},world);
    if(outfit==='defenseMinigun')serviceOrder(pilot,{id:2,action:'rearm',quantity:1},world);
  }
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:angle*Math.PI/180,pitch:0,roll:0});
  const launcher={id:'lane-raider',x:4500,y:0,z:5500};
  assert.ok(launchLaneMissile(world,launcher,pilot));
  const missile=world.shots.at(-1);
  if(shieldDrone)world.targets=[createDrone('blocker','Shielded hull',4500,0,4600,200,15)];
  for(let frame=1;frame<=65;frame++){
    setInput(world,pilot.id,{seq:frame,fire,kinetic:coil && frame<=24});
    tick(world,1/30);
    if(!world.shots.includes(missile))
      return {world,pilot,frame,impact:world.impacts.find(hit=>hit.targetId==='missile-'+missile.id && hit.layer==='destruction')};
  }
  assert.fail('Incoming missile must hit or be intercepted');
}

test('incoming missile from 1 km can be engaged through normal flight input with a small aim error',t=>{
  const hit=approach({angle:0.32,fire:true});
  assert.ok(hit.impact);
  assert.equal(hit.pilot.shield,hit.pilot.maxShield);
  // Sustained fire a little off-axis can still catch the rocket at point-blank range.
  const grazing=approach({angle:2.5,fire:true});
  assert.ok(!grazing.impact || grazing.impact.z-grazing.pilot.z<25);
  const miss=approach({angle:12,fire:true});
  assert.ok(!miss.impact);
  assert.ok(miss.pilot.shield<miss.pilot.maxShield);
  const occluded=approach({shieldDrone:true,fire:true});
  const blocker=occluded.world.targets.find(t=>t.id==='blocker');
  assert.ok(blocker.shield<blocker.maxShield);
  assert.ok(!occluded.impact || occluded.impact.z<4600);
  const slug=approach({coil:true});
  assert.ok(slug.impact);
  assert.equal(slug.pilot.ammo,slug.pilot.maxAmmo-1);
  t.diagnostic(`Laser kill at tick ${hit.frame}, charged coil kill at tick ${slug.frame}. Miss at tick ${miss.frame}: ${(miss.pilot.maxShield-miss.pilot.shield).toFixed(2)} shield damage.`);
});

test('equipped laser and rotary turret intercept from a rear aspect during normal flight',t=>{
  for(const outfit of ['defenseLaser','defenseMinigun']){
    const {pilot,frame,impact}=approach({outfit,angle:180});
    assert.ok(impact);
    assert.equal(pilot.shield,pilot.maxShield);
    // Guardian 490 m and Cordon 420 m (2026-11-27): the laser clears the missile by about tick 27, the rotary by tick 30.
    assert.ok(frame>22 && frame<48);
    if(outfit==='defenseMinigun')assert.equal(pilot.ammo,0);
    t.diagnostic(`${outfit}: tick ${frame}, missile ${Math.round(Math.hypot(impact.x-pilot.x,impact.y-pilot.y,impact.z-pilot.z))} m from the pilot.`);
  }
});

test('surrender before a launched round arrives preserves the defender’s ammunition',()=>{
  const world=createWorld('epsilon');
  addPilot(world,'a','Attacker','kestrel-interceptor');
  addPilot(world,'b','Defender');
  const attacker=world.pilots.get('a'),defender=world.pilots.get('b');
  for(const [pilot,outfitId,z] of [[attacker,'lightLauncher',4500],[defender,'defenseMinigun',4700]]){
    Object.assign(pilot,{docked:true,portId:'station'});
    pilot.account.credits=500;
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId},world);
    serviceOrder(pilot,{id:2,action:'rearm',quantity:1},world);
    Object.assign(pilot,{docked:false,x:4500,y:0,z,yaw:0,pitch:0});
  }
  const region=startTestDuel(world,attacker,defender);
  fireMount(world,attacker,'secondary',describeLoadout(attacker.loadoutId).secondary.lockSeconds);
  assert.equal(world.shots[0].lockId,defender.id);
  const {id,revision}=duelView(region,attacker);
  assert.ok(requestDuel(region,attacker,{action:'surrender',duelId:id,revision}));
  for(let i=0;i<15;i++)tick(world,1/30);
  assert.equal(defender.ammo,1);
  assert.equal(defender.shield,defender.maxShield);
});

test('a turret protects a translating pilot from the threat that closes first',()=>{
  const world=createWorld('epsilon');
  addPilot(world,'pilot','Defender');
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{docked:true,portId:'station'});
  pilot.account.credits=500;
  serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId:'defenseLaser'},world);
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,vz:190});
  assert.ok(launchLaneMissile(world,{id:'behind',x:4500,y:0,z:4310},pilot));
  assert.ok(launchLaneMissile(world,{id:'ahead',x:4500,y:0,z:4740},pilot));
  const [behind,ahead]=world.shots;
  tick(world,1/30);
  assert.equal(pilot.pointDefenseStatus[0].targetId,ahead.id);
  for(let i=0;i<3;i++)tick(world,1/30);
  assert.ok(world.shots.includes(behind));
  assert.ok(!world.shots.includes(ahead));
  assert.ok(world.impacts.some(hit=>hit.targetId==='missile-'+ahead.id));
});

function gantryVolley({dual=false,opposed=true,third=false,fourth=false,fifth=false}={}){
  const world=createWorld('epsilon');
  let fit=replacementFit(describeLoadout('gantry-standard'),'defenseLaser','flank');
  if(dual)fit=replacementFit(fit,'defenseMinigun','port-gun');
  addPilot(world,'pilot','Gantry',fit.id);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:4500,y:0,z:4500,mountAmmo:{'port-gun':1}});
  const launch=(distance,id)=>{
    assert.ok(launchLaneMissile(world,{id,x:4500,y:0,z:4500+distance},pilot));
    return world.shots.at(-1);
  };
  const first=launch(600,'fore'),second=launch(third ? -600 : opposed ? -750 : 750,'second');
  if(third||fourth)assert.ok(launchLaneMissile(world,{id:'abeam',x:5100,y:0,z:4500},pilot));
  if(fourth)assert.ok(launchLaneMissile(world,{id:'port-abeam',x:3900,y:0,z:4500},pilot));
  if(fifth)assert.ok(launchLaneMissile(world,{id:'fore-two',x:4500,y:0,z:5200},pilot));
  const destruction=new Set(),damage=new Set();
  let initialTargets,readyOutsideEnvelope=false,shieldLost=0;
  for(let i=0;i<65;i++){
    tick(world,1/30);
    shieldLost=Math.max(shieldLost,pilot.maxShield-pilot.shield);
    if(!i)initialTargets=pilot.pointDefenseStatus.map(status=>status.targetId);
    if(world.shots.includes(first) && first.z-pilot.z>400 && pilot.pointDefenseStatus[0].state==='ready')readyOutsideEnvelope=true;
    for(const hit of world.impacts){
      if(hit.layer==='destruction')destruction.add(hit.targetId);
      if(hit.targetId===pilot.id)damage.add(hit.id);
    }
  }
  return {first,second,initialTargets,readyOutsideEnvelope,destruction,damage,pilot,shieldLost};
}

// Guardian balance (owner approved 2026-11-25): cooldown 0.2 s, range 400 m. One turret now takes a
// two-bearing pair; it saturates at three simultaneous bearings (2 intercepted, 1 impact).
test('a single turret pretracks and handles spaced shots and a two-bearing pair, but three simultaneous bearings overwhelm it',()=>{
  const same=gantryVolley({opposed:false});
  assert.ok(same.readyOutsideEnvelope);
  assert.deepEqual([...same.destruction],['missile-'+same.first.id,'missile-'+same.second.id]);
  assert.equal(same.damage.size,0);
  const opposite=gantryVolley();
  assert.equal(opposite.destruction.size,2);
  assert.equal(opposite.damage.size,0);
  const three=gantryVolley({third:true});
  assert.equal(three.destruction.size,2);
  assert.equal(three.damage.size,1);
});

test('two turrets can independently track and intercept crossfire using separate magazines and cooldowns',()=>{
  const {first,second,initialTargets,destruction,damage,pilot}=gantryVolley({dual:true});
  assert.deepEqual(initialTargets,[first.id,second.id]);
  assert.equal(destruction.size,2);
  assert.equal(damage.size,0);
  assert.equal(pilot.pointDefenseStatus.find(status=>status.mountId==='port-gun').state,'empty');
  assert.equal(pilot.pointDefenseStatus.find(status=>status.mountId==='flank').state,'idle');
});

// Two turrets (Guardian plus a one-round rotary) now clear three bearings; a fourth saturates them.
test('a simultaneous four-bearing salvo saturates two turrets while three bearings are cleared',t=>{
  const three=gantryVolley({dual:true,third:true});
  assert.equal(three.destruction.size,3);
  assert.equal(three.damage.size,0);
  // 2026-11-27 range tuning (Guardian 490 m, Cordon 420 m): the pair now also clears the fourth bearing
  // (was 3 intercepted, 1 impact). It still saturates, at five bearings.
  const four=gantryVolley({dual:true,fourth:true});
  assert.equal(four.destruction.size,4);
  assert.equal(four.damage.size,0);
  const {destruction,damage,shieldLost}=gantryVolley({dual:true,fourth:true,fifth:true});
  // 2026-11-27 missile flight (speed ramps to x1.35 over the flight): the fifth bearing now costs the pair a
  // second interception, so five bearings leave three intercepted and two impacts.
  assert.equal(destruction.size,3);
  assert.equal(damage.size,2);
  assert.ok(shieldLost>0);
  t.diagnostic(`Three interceptions, two impacts for ${shieldLost.toFixed(2)} shield.`);
});

// The attacker starts 450 m out. With the 400 m Guardian a heavy missile from 1 km is cleared even at 450 m/s
// closing, so closing pressure now comes from the shorter engagement window.
// The Anvil arms 250 m from the launcher, so the attacker now starts 650 m out to keep the test about interception.
function anvilApproach(speed,assist,range=650){
  const world=createWorld('epsilon');
  world.targets=[];
  const tube=replacementFit(describeLoadout('kestrel-interceptor'),'heavyLauncher');
  const laser=replacementFit(describeLoadout(),'defenseLaser');
  addPilot(world,'attacker','Kestrel',tube.id);
  addPilot(world,'defender','Meridian',laser.id);
  const attacker=world.pilots.get('attacker'),pilot=world.pilots.get('defender');
  Object.assign(attacker,{x:4500,y:0,z:4500+range,yaw:Math.PI,ammo:1});
  Object.assign(pilot,{x:4500,y:0,z:4500,vz:speed,flightAssist:false});
  startTestDuel(world,attacker,pilot);
  let missile,launchTick;
  const hits=new Map();
  for(let i=1;i<=100;i++){
    setInput(world,attacker.id,{seq:i,kinetic:!missile});
    const assistRange=missile ? Math.hypot(missile.x-pilot.x,missile.y-pilot.y,missile.z-pilot.z) : Infinity;
    setInput(world,pilot.id,{seq:i,fire:assist && assistRange<330,flightAssist:false});
    tick(world,1/30);
    if(!missile){
      missile=world.shots.find(s=>s.weaponId==='heavyGuided');
      if(missile)launchTick=i;
    }
    for(const hit of world.impacts)hits.set(hit.id,hit);
    if(missile && !world.shots.includes(missile))return {
      hits:[...hits.values()].filter(hit=>hit.targetId==='missile-'+missile.id),
      loss:pilot.maxShield-pilot.shield,armorLoss:pilot.maxArmor-pilot.armor,hullLoss:pilot.maxHull-pilot.hull,ticks:i-launchTick
    };
  }
  assert.fail('Anvil must launch and resolve');
}

test('a stock Anvil tests a single laser turret under closing pressure and aimed fire can assist',t=>{
  const stationary=anvilApproach(0,false),closing=anvilApproach(450,false),assisted=anvilApproach(230,true);
  for(const [name,result] of Object.entries({stationary,closing,assisted}))
    t.diagnostic(`${name}: ${result.ticks} ticks, missile hits ${result.hits.map(h=>h.weaponId)}, loss ${result.loss}/${result.armorLoss}/${result.hullLoss} shield/armor/hull`);
  assert.equal(stationary.loss,0);
  assert.equal(stationary.hits.length,2);
  // Closing fast leaves the laser fewer shots, but the round reaches the target before it has flown its 250 m arming
  // distance, so it lands unarmed and does no damage (owner 2026-11-28: Anvil arms at 250 m).
  assert.ok(closing.hits.length<stationary.hits.length);
  assert.equal(closing.loss+closing.armorLoss+closing.hullLoss,0);
  assert.equal(assisted.loss,0);
  assert.ok(assisted.hits.some(hit=>hit.weaponId==='lumen'));
  assert.ok(assisted.hits.some(hit=>hit.weaponId==='laserPointDefense'));
});

test('a turret reports the blocking resource and spends nothing while unavailable',()=>{
  const world=createWorld('epsilon');
  const fit=replacementFit(describeLoadout('gantry-standard'),'defenseMinigun','port-gun');
  addPilot(world,'pilot','Gantry',fit.id);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:4500,y:0,z:4500,mountAmmo:{'port-gun':1}});
  assert.ok(launchLaneMissile(world,{id:'raider',x:4500,y:0,z:5000},pilot));
  const state=()=>{advanceShots(world,1/30);return pilot.pointDefenseStatus[0].state;};
  pilot.allocation.defenses=0;
  assert.equal(state(),'unpowered');
  pilot.allocation.defenses=.4;
  pilot.capacitor=0;
  assert.equal(state(),'low-capacitor');
  assert.equal(pilot.mountAmmo['port-gun'],1);
  pilot.capacitor=100;
  pilot.mountAmmo['port-gun']=0;
  assert.equal(state(),'empty');
  pilot.disabled=true;
  assert.equal(state(),'inactive');
  assert.equal(pilot.capacitor,100);
});
