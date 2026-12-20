import assert from 'node:assert/strict';
import test from 'node:test';
import {addPilot,createWorld,setInput,tick} from './flight.mjs';
import {launchLaneMissile} from './flight-combat.mjs';
import {fleetFits} from './faction-fleet.mjs';
import {resolvePilotLoadout} from './flight-content.mjs';
import {mountMagazine} from './mount-controls.mjs';
import {serviceOrder} from './port-services.mjs';
import {startTestDuel} from './pilot-duels.fixture.mjs';
import {pinReferencePointDefense} from './point-defense-reference.mjs';
pinReferencePointDefense(); // engine bookkeeping test: certain hits and the previous lock and cycle times (owner 2026-11-29)

// Reported fit: stock Lumen primary, Guardian point-defense laser on the stock secondary,
// tungsten railgun on the retrofit gun port.
function reportedFit(rounds){
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'c','Captain','meridian-courier');
  const pilot=world.pilots.get('c');Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;
  const order=(id,action,fields={})=>serviceOrder(pilot,{id,action,...fields,expectedShipId:pilot.account.activeShipId,
    expectedShipGeneration:pilot.account.activeShipGeneration,expectedRevision:pilot.account.activeRetrofit?.revision??0},world);
  order(1,'buyOutfit',{outfitId:'defenseLaser'});
  order(2,'installRetrofit',{optionId:'gun'});
  order(3,'buyOutfit',{outfitId:'railgun',mountId:'retrofit-port'});
  if(rounds)order(4,'rearm',{quantity:rounds,mountId:'retrofit-port'});
  Object.assign(pilot,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0,roll:0,vx:0,vy:0,vz:0});
  return {world,pilot};
}

function stage(world,pilot,source,distance){
  const npc=hullId=>{
    const fit=fleetFits[hullId];
    return {id:'npc-'+hullId,name:hullId,kind:'escort',hullId,x:4500,y:0,z:4500+distance,yaw:Math.PI,pitch:0,vx:0,vy:0,vz:0,
      hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
      aggressor:pilot.id,alertSeconds:28,responseDelay:0};
  };
  if(source==='lane')assert.ok(launchLaneMissile(world,{id:'raider',x:4500,y:0,z:4500+distance},pilot));
  else if(source==='dagkar')world.traffic.push(npc('dagkar'));
  else{
    const capital=npc('omega'),rack=fleetFits.omega.secondaryRack;
    // One live rack, as in the existing capital interception test: a lone 2 HP casing.
    capital.npcSecondaryMounts=rack.mounts.map((mount,index)=>({mountId:mount.id,ammo:index===0?1:0,cooldown:0}));
    capital.npcSecondaryAmmo=1;
    world.traffic.push(capital);
  }
}

function fight(source,{rounds=20,held=false,fire=false,distance=3000}={}){
  const {world,pilot}=reportedFit(rounds);
  stage(world,pilot,source,distance);
  const missiles=new Set(),destroyed=new Set(),states=new Set();
  const start=pilot.shield+pilot.armor+pilot.hull;
  for(let i=1;i<=330;i++){
    setInput(world,pilot.id,{seq:i,kinetic:held,fire});tick(world,1/30);
    for(const shot of world.shots)if(shot.kind==='missile')missiles.add(shot.id);
    for(const hit of world.impacts)if(hit.layer==='destruction'&&String(hit.targetId).startsWith('missile-'))destroyed.add(hit.targetId);
    if(missiles.size)for(const status of pilot.pointDefenseStatus)states.add(status.state);
  }
  const resolved=[...missiles].filter(id=>!world.shots.some(shot=>shot.id===id));
  return {world,pilot,missiles,resolved,destroyed,states,damage:start-(pilot.shield+pilot.armor+pilot.hull)};
}
// Missile damage only: the capital's own beams may wound the pilot independently of its missile.
const missileHits=(result)=>result.resolved.filter(id=>!result.destroyed.has('missile-'+id));

test('the reported fit is a PD turret on the stock secondary plus a railgun on the retrofit port',()=>{
  const {pilot}=reportedFit(20);
  const fit=resolvePilotLoadout(pilot);
  assert.deepEqual(fit.weaponGroups.secondary.map(w=>[w.mountId,w.id,!!w.pointDefense]),
    [['flank','laserPointDefense',true],['retrofit-port','tungstenRail',false]]);
  assert.equal(fit.primary.id,'lumen');
  assert.equal(mountMagazine(pilot,fit,fit.weaponGroups.secondary[1]),20);
});

for(const source of ['lane','dagkar','capital']){
  test(`${source} missile is shot down by the stock-secondary turret beside a retrofit railgun`,()=>{
    const result=fight(source,{distance:1500});
    assert.ok(result.resolved.length>=1,'a missile must be resolved');
    assert.deepEqual(missileHits(result),[],'every resolved missile intercepted');
    if(source==='lane')assert.equal(result.pilot.shield,result.pilot.maxShield);
  });
  for(const rounds of [20,0]){
    test(`${source} missile is still intercepted while secondary is held for 3 s first (${rounds} sabots)`,()=>{
      const result=fight(source,{held:true,rounds});
      assert.ok(result.resolved.length>=1,'a missile must be resolved');
      assert.deepEqual(missileHits(result),[],[...result.states].join());
      assert.ok(!result.states.has('low-capacitor'),'held secondary must not starve the turret');
      if(source==='lane')assert.equal(result.pilot.shield,result.pilot.maxShield);
    });
  }
}

test('holding secondary with nothing to hit does not burn the turret capacitor',()=>{
  const {world,pilot}=reportedFit(0);
  for(let i=1;i<=120;i++){setInput(world,pilot.id,{seq:i,kinetic:true});tick(world,1/30);}
  assert.equal(world.shots.filter(shot=>shot.weaponId==='laserPointDefense').length,0);
  assert.ok(pilot.capacitor>95,'capacitor '+pilot.capacitor);
});

test('an empty railgun fires nothing and stays uncharged when secondary is held',()=>{
  const {world,pilot}=reportedFit(0);
  for(let i=1;i<=60;i++){setInput(world,pilot.id,{seq:i,kinetic:true});tick(world,1/30);}
  assert.equal(world.shots.filter(shot=>shot.weaponId==='tungstenRail').length,0);
  assert.equal(pilot.weaponControls['retrofit-port'].chargeProgress,0);
});

// Second report (2026-11-25): other draws on the capacitor and the lane-missile safe-space gap.
for(const source of ['lane','dagkar','capital']){
  for(const secondary of [false,true]){
    test(`${source} missile is still intercepted while the primary is held${secondary?' with the railgun charged':''}`,()=>{
      const result=fight(source,{fire:true,held:secondary,rounds:17});
      assert.ok(result.resolved.length>=1,'a missile must be resolved');
      assert.deepEqual(missileHits(result),[],[...result.states].join());
      if(source==='lane')assert.equal(result.pilot.shield,result.pilot.maxShield);
    });
  }
}

test('the reserve only applies while a missile threatens: held primary fire still drains an unthreatened capacitor',()=>{
  const {world,pilot}=reportedFit(0);
  for(let i=1;i<=180;i++){setInput(world,pilot.id,{seq:i,fire:true});tick(world,1/30);}
  assert.ok(pilot.capacitor<22,'capacitor '+pilot.capacitor);
  assert.ok(world.shots.some(shot=>shot.weaponId==='lumen'));
});

test('a pilot missile in a duel is shot down by the turret beside a retrofit railgun',()=>{
  const world=createWorld('epsilon');world.testMode=true;world.targets=[];
  addPilot(world,'a','Attacker','kestrel-interceptor');
  addPilot(world,'b','Defender','meridian-courier');
  const attacker=world.pilots.get('a'),defender=world.pilots.get('b');
  for(const [pilot,outfitId] of [[attacker,'lightLauncher'],[defender,'defenseLaser']]){
    Object.assign(pilot,{docked:true,portId:'station'});pilot.account.credits=5000;
    serviceOrder(pilot,{id:1,action:'buyOutfit',outfitId},world);
    if(pilot===attacker)serviceOrder(pilot,{id:2,action:'rearm',quantity:3},world);
  }
  Object.assign(attacker,{docked:false,x:4500,y:0,z:4500,yaw:0,pitch:0});
  Object.assign(defender,{docked:false,x:4500,y:0,z:5600,yaw:Math.PI,pitch:0});
  startTestDuel(world,attacker,defender);
  const missiles=new Set();let pd=0;
  for(let i=1;i<=240;i++){
    setInput(world,'a',{seq:i,kinetic:true});setInput(world,'b',{seq:i});tick(world,1/30);
    for(const shot of world.shots)if(shot.kind==='missile')missiles.add(shot.id);
    pd+=world.shots.filter(shot=>shot.weaponId==='laserPointDefense'&&shot.birthTick===world.tick).length;
  }
  assert.ok(missiles.size>=1&&pd>=1);
  assert.equal(defender.shield,defender.maxShield);
});

// Station radius 72 + 70 = 142 m safe, lane protection 150 m: no gap. The gate (95 m) is safe to 165 m, lane protected to 150 m.
test('a lane missile neither launches at nor hits a pilot inside the gate safe radius where the turret is offline',()=>{
  const {world,pilot}=reportedFit(0);
  const gate=world.sites.find(site=>site.kind==='gate');
  const band=gate.radius+60;
  assert.ok(band>150 && band<gate.radius+70,'inside safe space, outside the 150 m lane protection');
  Object.assign(pilot,{x:gate.x,y:gate.y,z:gate.z-band});
  assert.equal(launchLaneMissile(world,{id:'raider',x:gate.x,y:gate.y,z:gate.z-band-1000},pilot),false);
  Object.assign(pilot,{x:gate.x,y:gate.y,z:gate.z-band-300});
  assert.ok(launchLaneMissile(world,{id:'raider',x:gate.x,y:gate.y,z:gate.z-band-1300},pilot));
  Object.assign(pilot,{x:gate.x,y:gate.y,z:gate.z-band});
  const states=new Set();
  for(let i=1;i<=120;i++){setInput(world,pilot.id,{seq:i});tick(world,1/30);for(const status of pilot.pointDefenseStatus)states.add(status.state);}
  assert.ok(states.has('inactive'));
  assert.equal(pilot.shield,pilot.maxShield);
});

test('a lane missile does not hit a disabled pilot whose turret is offline',()=>{
  const {world,pilot}=reportedFit(0);
  assert.ok(launchLaneMissile(world,{id:'raider',x:4500,y:0,z:5500},pilot));
  pilot.disabled=true;
  for(let i=1;i<=120;i++){setInput(world,pilot.id,{seq:i});tick(world,1/30);}
  assert.equal(pilot.shield,pilot.maxShield);
});

// Balance change (owner approved 2026-11-25): Guardian cooldown 0.2 s, range 400 m, full-damage range 220 m.
// Dag'Kar frigates abreast at 3000 m, 250 m apart, each launching its missile together. Missiles that launch
// on a later cycle (about tick 127) are excluded so the count is one simultaneous volley.
function dagkarVolley(count,{ticks=200,firstVolley=true}={}){
  const {world,pilot}=reportedFit(17);
  const fit=fleetFits.dagkar;
  for(let k=0;k<count;k++)world.traffic.push({id:'npc-dagkar-'+k,name:'dagkar',kind:'escort',hullId:'dagkar',
    x:4500+(k-(count-1)/2)*250,y:0,z:7500,yaw:Math.PI,pitch:0,vx:0,vy:0,vz:0,
    hull:fit.hull,maxHull:fit.hull,armor:fit.armor,maxArmor:fit.armor,shield:fit.shield,maxShield:fit.shield,
    aggressor:pilot.id,alertSeconds:28,responseDelay:0});
  const volley=new Set(),destroyed=new Set();
  const start=pilot.shield+pilot.armor+pilot.hull;
  for(let i=1;i<=ticks;i++){
    setInput(world,pilot.id,{seq:i});tick(world,1/30);
    for(const shot of world.shots)if(shot.kind==='missile'&&i<=(firstVolley?60:200))volley.add(shot.id);
    for(const hit of world.impacts)if(hit.layer==='destruction'&&String(hit.targetId).startsWith('missile-'))destroyed.add(hit.targetId);
  }
  const hit=[...volley].filter(id=>destroyed.has('missile-'+id));
  return {launched:volley.size,destroyed:hit.length,damage:start-(pilot.shield+pilot.armor+pilot.hull)};
}

test('with the reported fit three Dag\'Kar launching together are mostly intercepted by one Guardian',t=>{
  const x3=dagkarVolley(3),x4=dagkarVolley(4),x6=dagkarVolley(6);
  // Two volleys of three (6 missiles in total, as in the second report) over 260 ticks.
  const x3Long=dagkarVolley(3,{ticks:260,firstVolley:false});
  t.diagnostic(`Dag'Kar x3 ${x3.destroyed}/${x3.launched} (damage ${x3.damage.toFixed(1)}); x3 two volleys ${x3Long.destroyed}/${x3Long.launched} (damage ${x3Long.damage.toFixed(1)}); `
    +`x4 ${x4.destroyed}/${x4.launched} (damage ${x4.damage.toFixed(1)}); x6 ${x6.destroyed}/${x6.launched} (damage ${x6.damage.toFixed(1)})`);
  assert.equal(x3.launched,3);
  assert.equal(x3.destroyed,3);
  assert.equal(x3.damage,0);
  assert.equal(x3Long.launched,6);
  assert.ok(x3Long.destroyed>=5,`${x3Long.destroyed} of 6`);
  assert.equal(x3Long.damage,0);
  // Saturation is still possible: one turret clears three of a simultaneous volley, so four and six leak.
  assert.equal(x4.launched,4);
  assert.equal(x4.destroyed,3);
  assert.ok(x4.damage>0);
  assert.equal(x6.launched,6);
  assert.equal(x6.destroyed,3);
  assert.ok(x6.damage>x4.damage);
});
