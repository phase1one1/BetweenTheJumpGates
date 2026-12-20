import assert from 'node:assert/strict';
import {test} from 'node:test';
import {addPilot,createWorld,rechargeWeapons,setInput,snapshot,tick} from './flight.mjs';
import {createDrone,launchLaneMissile} from './flight-combat.mjs';
import {describeLoadout,replacementFit,resolvePilotLoadout} from './flight-content.mjs';
import {driveCapability} from './outfit-performance.mjs';
import {NPC_ALLOCATION,npcDrive,npcRecharge} from './npc-energy.mjs';
import {refitPilot} from './loadout-swap.mjs';
import {boardShip} from './ship-shop.mjs';
import {refreshTrainingPower} from './pilot-training-power.mjs';
import {fireForwardWeapons} from './primary-fire-order.mjs';
import {seedSimRandom} from './sim-random.mjs';

const dt=1/30;
const vorchan=describeLoadout('vorchan-fleet');
function rig(fit){
  const world=createWorld('new_harbor');
  world.ambientTraffic=[];world.traffic=[];
  addPilot(world,'pilot','Power pilot',fit.id);
  const pilot=world.pilots.get('pilot');
  Object.assign(pilot,{x:6000,y:500,z:1000});
  world.targets=[createDrone('aim','Range target',6000,500,1900,100000,35)];
  Object.assign(world.targets[0],{shield:0,maxShield:0,armor:0,maxArmor:0,missionHoldFire:true});
  return {world,pilot};
}
function fired(world,pilot,frame,seconds){
  const shots=new Map(),impacts=new Map();
  let low=pilot.capacitor;
  for(let i=0;i<seconds/dt;i++){
    setInput(world,pilot.id,{seq:pilot.seq+1,pdTarget:'targets:aim',...frame(i)});
    tick(world,dt);
    low=Math.min(low,pilot.capacitor);
    for(const shot of world.shots)if(shot.ownerId===pilot.id&&!shots.has(shot.id))
      shots.set(shot.id,{tick:i,mount:shot.mountId,id:shot.weaponId});
    for(const hit of world.impacts)if(hit.ownerId===pilot.id)impacts.set(hit.id,hit);
  }
  return {shots:[...shots.values()],impacts:[...impacts.values()],low};
}

test('fleet role power leaves NPC supplies and the stock player allocation curves stable',()=>{
  for(const [id,megawatts,capacity] of [
    ['olympus',50,180],['maximus',50,180],['dagkar',65,220],['hyperion',75,280],['tloth',75,280],
    ['vorchan',75,280],['tinashi',75,280],['vorlon-transport',75,280],
    ['omega',145,600],['omega-hybrid',145,600],['nova',145,600],['gquan',145,600],
    ['octurion',145,600],['sharlin',145,600],['shadow-vessel',145,600],
  ]){
    const fit=describeLoadout(id+'-fleet'),{pilot,world}=rig(fit);
    const npc=npcDrive(id),oldBudget=npc.reactorAvailableW-npc.essentialW;
    const oldDrive={...fit.drive,reactorAvailableW:npc.reactorAvailableW,essentialW:npc.essentialW,
      driveRatedW:Math.max(npc.driveRatedW,oldBudget*.6),weaponRatedW:npc.weaponRatedW};
    assert.equal(fit.drive.reactorAvailableW,megawatts*1e6);
    assert.equal(pilot.capacitor,capacity);
    assert.equal(snapshot(world).pilots[0].maxCapacitor,capacity);
    for(const allocation of [NPC_ALLOCATION,{engines:.72,weapons:.16,defenses:.12},{engines:.25,weapons:.60,defenses:.15}]){
      const before=driveCapability(allocation,oldDrive),after=driveCapability(allocation,fit.drive);
      for(const key of ['speedLimit','ratedAcceleration','yawLimit','pitchLimit','rollLimit','weaponPower'])
        assert.ok(Math.abs(before[key]-after[key])<1e-9,id+' '+key);
    }
    pilot.capacitor=0;rechargeWeapons(pilot,1);
    assert.ok(pilot.capacitor>npcRecharge({hullId:id}),id+' player charger gets its own upgrade');
  }
});

test('equivalent guns share a partial volley without moving the intervening unequal gun',()=>{
  const a={id:'same',mountId:'a'},b={id:'other',mountId:'b'},c={id:'same',mountId:'c'};
  const pilot={weaponControls:{}},calls=[];
  const fit={id:'sample',weaponGroups:{primary:[a,b,c]}};
  for(let i=0;i<2;i++){
    let paid=false;
    // Rebuilding a fit wrapper is normal when cargo mass changes at runtime.
    fireForwardWeapons(pilot,{...fit},weapon=>{
      calls.push(weapon.mountId);
      if(weapon===b||paid)return false;
      paid=true;return true;
    });
  }
  assert.deepEqual(calls,['a','b','c','c','b','a']);
});

test('Vorchan taps keep alternating and starvation cannot stack or discard a firing beat',()=>{
  const {world,pilot}=rig(vorchan);
  const {shots:all}=fired(world,pilot,i=>{
    if(i<30)pilot.capacitor=0;
    else if(i===30)pilot.capacitor=pilot.maxCapacitor;
    return {fire:i%5===0};
  },3);
  const shots=all.filter(shot=>shot.mount.endsWith('-rail'));
  assert.equal(shots[0]?.tick,30,'dry taps leave the first funded shot ready');
  assert.equal(shots[0]?.mount,'starboard-rail');
  assert.ok(shots.length>=6);
  assert.ok(shots.slice(1).every((shot,i)=>shot.tick-shots[i].tick===10&&shot.mount!==shots[i].mount));
});

test('Sun-Hawk retains its 70 MW reactor and feeds both guns even after its larger store runs low',()=>{
  const fit=describeLoadout('sun-hawk-warship'),{world,pilot}=rig(fit);
  assert.equal(fit.drive.reactorAvailableW,70e6);
  assert.equal(pilot.maxCapacitor,260);
  assert.deepEqual(fit.weaponGroups.secondary.map(mount=>mount.rounds),[8,8],'factory uses standard Pike launchers');
  const {shots,low}=fired(world,pilot,()=>({fire:true}),30);
  assert.ok(low<1,'the test exercises real scarcity');
  const plasma=Object.fromEntries(['port-outer-plasma','starboard-outer-plasma'].map(mount=>
    [mount,shots.filter(shot=>shot.mount===mount&&shot.tick>5/dt).length]));
  assert.ok(Object.values(plasma).every(count=>count>=5),JSON.stringify(plasma));
  assert.ok(Math.abs(plasma['port-outer-plasma']-plasma['starboard-outer-plasma'])<=2,JSON.stringify(plasma));
});

test('a twin Lumen Vorchan has at least six seconds of balanced barrel use at 50 percent weapons',()=>{
  // Keep the original twin-laser refit without a third Lumen on the flank.
  const sentri=vorchan.installed.find(item=>item.mountId==='ion-turrets-2').id;
  const fixed=replacementFit(vorchan,sentri,'ion-turrets-1');
  const fit=replacementFit(replacementFit(fixed,'laserHead','starboard-rail'),'laserHead','port-rail');
  const {world,pilot}=rig(fit);
  Object.assign(pilot,{power:'manual',allocation:{engines:.5,defenses:0,weapons:.5},manualPower:{engines:.5,defenses:0,weapons:.5}});
  const {impacts,low}=fired(world,pilot,()=>({fire:true}),6);
  assert.ok(impacts.length>=40,'paired lasers keep hitting throughout the opening pass');
  assert.ok(low>2*fit.primary.energyCost,'the six-second pass still has enough energy for both barrels');
});

test('Vorchan power supports its main guns, side gun, missile and interception circuits at once',()=>{
  const fit=replacementFit(vorchan,'defenseLaser','ion-turrets-1');
  const {world,pilot}=rig(fit);
  seedSimRandom(world,54);
  const flank=createDrone('flank','Flanking attacker',pilot.x-900,pilot.y,pilot.z,100000,35);
  Object.assign(flank,{missionHoldFire:true,aggressor:pilot.id});
  world.targets.push(flank);
  assert.ok(launchLaneMissile(world,{id:'test-raider',x:pilot.x,y:pilot.y,z:pilot.z-1000},pilot));
  const incoming=world.shots.at(-1).id;
  const {shots,impacts,low}=fired(world,pilot,()=>({fire:true,kinetic:true}),8);
  assert.ok(shots.some(shot=>shot.mount==='port-rail'));
  assert.ok(shots.some(shot=>shot.mount==='ion-turrets-2'));
  assert.ok(shots.some(shot=>shot.mount==='missile-rack-1'));
  assert.ok(impacts.some(hit=>hit.targetId==='aim')&&!impacts.some(hit=>hit.targetId==='flank'),'every gun works on the ship ahead');
  assert.ok(impacts.some(hit=>hit.targetId==='missile-'+incoming),
    JSON.stringify({incoming,shield:pilot.shield,maxShield:pilot.maxShield,defenseShots:shots.filter(shot=>shot.mount==='ion-turrets-1')}));
  assert.ok(low>vorchan.primary.energyCost);
});

test('training scales capacitor fractions while refits and boarding preserve absolute charge and ammunition',()=>{
  const {pilot}=rig(vorchan);
  const previous={id:'parked',loadoutId:'meridian-courier',capacitor:45};
  pilot.account.parkedShips=[previous];
  pilot.capacitor=140;pilot.ammo=11;
  pilot.account.training={ranks:{'charge-1':5}};
  refreshTrainingPower(pilot,vorchan,{},ship=>describeLoadout(ship.loadoutId));
  assert.equal(pilot.maxCapacitor,350);
  assert.equal(pilot.capacitor,175);
  assert.equal(previous.capacitor,56.25);
  pilot.docked=true;
  const custom=replacementFit(vorchan,'laserHead','port-rail');
  assert.ok(refitPilot(pilot,custom.id));
  assert.equal(pilot.capacitor,175);
  assert.equal(pilot.ammo,11);
  const swapped=boardShip(pilot,previous);
  assert.ok(swapped.fit);
  assert.equal(pilot.capacitor,56.25);
  pilot.account.parkedShips.push(swapped.previous);
  boardShip(pilot,swapped.previous);
  assert.equal(pilot.capacitor,175);
  assert.equal(pilot.ammo,11);
  assert.equal(resolvePilotLoadout(pilot).id,custom.id);
});
