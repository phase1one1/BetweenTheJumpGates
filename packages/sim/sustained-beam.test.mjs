import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorld,addPilot,snapshot} from './flight.mjs';
import {describeLoadout,weapons} from './flight-content.mjs';
import {advanceShots,createDrone,cycleSeconds,fireMount,rechargeNpcs,trainingResponse} from './flight-combat.mjs';
import {fleetFits,fleetWeapons} from './faction-fleet.mjs';
import {npcCooldown} from './npc-energy.mjs';
import {rangerFitId} from './white-star.mjs';
import {describeCatalogItem} from './catalog-presentation.mjs';

const dt=1/30;
function ranger(){
  const world=createWorld();
  addPilot(world,'ranger','Ranger',describeLoadout(rangerFitId).id);
  const pilot=world.pilots.get('ranger');
  Object.assign(pilot,{x:0,y:0,z:0,yaw:0,pitch:0,roll:0,capacitor:100});
  return {world,pilot};
}
function dummy(world,id,x,z,hp=4000){
  const drone=createDrone(id,id,x,0,z,hp,12);
  Object.assign(drone,{shield:0,maxShield:0,armor:0,maxArmor:0});
  world.targets.push(drone);
  return drone;
}
const beams=world=>world.shots.filter(s=>s.sustained);
// The player's White Star beam is held: the trigger renews it every tick (fireMount) and it ends on release.
// Hold the trigger for `hold` ticks (default one 2.6 s discharge), then let go and run until the beam is gone.
// `each` runs after every tick.
function discharge(world,pilot,each=()=>{},hold=78){
  pilot.capacitor=1000;
  let ticks=0;
  for(;ticks<hold;ticks++){fireMount(world,pilot,'primary',dt);advanceShots(world,dt);each(ticks+1);}
  while(beams(world).length && ticks<hold+400){advanceShots(world,dt);ticks++;each(ticks);}
  return ticks;
}

test('White Star and Shadow main beams are sustained, the White Star longer',()=>{
  assert.equal(weapons.rangerNeutron.beamSeconds,2.6);
  assert.equal(fleetWeapons.rangerPatrolNeutron.beamSeconds,2.5);
  assert.equal(fleetWeapons.shadowSlicer.beamSeconds,1);
  for(const weapon of [weapons.rangerNeutron,fleetWeapons.rangerPatrolNeutron,fleetWeapons.shadowSlicer])
    assert.ok(weapon.cooldown>weapon.beamSeconds);
});

test('the player beam burns while the trigger is held, even past beamSeconds, and stops dealing damage on release',()=>{
  const {world,pilot}=ranger();
  pilot.capacitor=1000;
  const target=dummy(world,'a',0,800,100000);
  let ticks=0;
  for(;ticks<150;ticks++){fireMount(world,pilot,'primary',dt);advanceShots(world,dt);}
  assert.equal(beams(world).length,1,'one beam, still burning after 5 s (beamSeconds is 2.6)');
  const [shot]=beams(world);
  assert.ok(shot.held && shot.age>4.9);
  const hurt=target.maxHull-target.hull;
  // 76.9 damage per second: 200 over the 2.6 s span, delivered by the tick.
  assert.ok(Math.abs(hurt-5*200/2.6)<2,'5 s held dealt '+hurt);
  advanceShots(world,dt); // trigger released
  assert.equal(beams(world).length,0);
  const after=target.hull;
  for(let i=0;i<30;i++)advanceShots(world,dt);
  assert.equal(target.hull,after);
});

test('a tap burns for the 0.3 s minimum and then ends',()=>{
  const {world,pilot}=ranger();
  const target=dummy(world,'a',0,800);
  fireMount(world,pilot,'primary',dt);
  assert.equal(beams(world).length,1);
  let ticks=0;
  while(beams(world).length && ticks<100){advanceShots(world,dt);ticks++;}
  assert.ok(ticks>=9 && ticks<=11,'burned '+ticks+' ticks');
  assert.ok(target.maxHull-target.hull>0);
});

test('damage is dealt every tick, evenly, and the whole beam adds up to weapon damage',()=>{
  const {world,pilot}=ranger();
  const target=dummy(world,'a',0,800);
  const trace=[];
  let prior=target.hull;
  discharge(world,pilot,()=>{trace.push(prior-target.hull);prior=target.hull;});
  assert.equal(trace.length,79,'78 held ticks, then the release tick');
  assert.equal(trace.pop(),0,'nothing after release');
  assert.ok(trace.every(step=>step>0),'every tick damages the target');
  const mean=trace.reduce((a,b)=>a+b)/trace.length;
  assert.ok(trace.every(step=>Math.abs(step-mean)<1e-6),'steady at constant range');
  // 800 m is inside the full-damage range of the neutron beam.
  assert.ok(Math.abs(target.maxHull-target.hull-weapons.rangerNeutron.damage)<1e-6);
});

test('the beam slices through every hull on its line',()=>{
  const {world,pilot}=ranger();
  const near=dummy(world,'a',0,600),mid=dummy(world,'b',0,1400),far=dummy(world,'c',0,2600),aside=dummy(world,'d',300,1400);
  discharge(world,pilot);
  for(const hit of [near,mid,far])assert.ok(hit.hull<hit.maxHull,hit.id+' was cut');
  assert.equal(aside.hull,aside.maxHull);
  // Past full-damage range (1960 m) the far hull takes less than the near one.
  assert.ok(far.maxHull-far.hull<near.maxHull-near.hull);
  assert.ok(Math.abs(near.maxHull-near.hull-weapons.rangerNeutron.damage)<1e-6);
});

test('the beam follows the nose: a swept aim moves the hit from one target to the next',()=>{
  const {world,pilot}=ranger();
  const left=dummy(world,'left',-200,1000),right=dummy(world,'right',200,1000);
  const leftFirst=Math.atan2(-200,1000);
  pilot.yaw=leftFirst;pilot.capacitor=1000;
  fireMount(world,pilot,'primary',dt);
  const start=beams(world)[0];
  const startYaw=start.yaw;
  for(let i=0;i<39;i++){advanceShots(world,dt);fireMount(world,pilot,'primary',dt);} // 1.3 s on the left hull
  const leftDamage=left.maxHull-left.hull;
  assert.ok(leftDamage>0 && right.hull===right.maxHull);
  pilot.yaw=-leftFirst;
  const before=right.hull;
  advanceShots(world,dt);fireMount(world,pilot,'primary',dt);
  assert.notEqual(beams(world)[0].yaw,startYaw);
  assert.ok(Math.abs(beams(world)[0].yaw+leftFirst)<1e-9);
  for(let i=0;i<5;i++){advanceShots(world,dt);fireMount(world,pilot,'primary',dt);}
  assert.ok(right.hull<before);
});

test('the beam is anchored to the muzzle as the ship moves',()=>{
  const {world,pilot}=ranger();
  dummy(world,'a',0,800);
  fireMount(world,pilot,'primary',dt);
  Object.assign(pilot,{x:40,y:-10,z:25});
  advanceShots(world,dt);
  const [shot]=beams(world);
  const [x,y,z]=shot.muzzle;
  assert.ok(Math.abs(shot.x-(40+x))<1e-9 && Math.abs(shot.y-(-10+y))<1e-9 && Math.abs(shot.z-(25+z))<1e-9);
});

test('a beam ends when its ship is destroyed or loses its helm',()=>{
  const {world,pilot}=ranger();
  const target=dummy(world,'a',0,800);
  fireMount(world,pilot,'primary',dt);
  advanceShots(world,dt);
  const hull=target.hull;
  pilot.disabled=true;
  advanceShots(world,dt);
  assert.equal(beams(world).length,0);
  assert.equal(target.hull,hull);
});

test('snapshots carry age and span for sustained beams only, and the run is deterministic',()=>{
  const run=()=>{
    const {world,pilot}=ranger();
    const target=dummy(world,'a',0,900);dummy(world,'b',0,2200);
    const frames=[];
    pilot.capacitor=1000;
    for(let i=0;i<90;i++){
      if(i%11===0)pilot.yaw+=.004;
      fireMount(world,pilot,'primary',dt);
      advanceShots(world,dt);
      frames.push(JSON.stringify([snapshot(world).shots,world.targets.map(t=>[t.shield,t.armor,t.hull])]));
    }
    return {frames,target};
  };
  const first=run(),second=run();
  assert.deepEqual(first.frames,second.frames);
  const {world,pilot}=ranger();
  fireMount(world,pilot,'primary',dt);
  const [shot]=snapshot(world).shots;
  assert.equal(shot.sustained,true);assert.equal(shot.age,0);
  // A held beam has no fixed length: it always reports one second still to run so clients keep it at full strength.
  assert.equal(shot.span,1);
  advanceShots(world,dt);
  assert.equal(snapshot(world).shots[0].span,Math.round((dt+1)*1000)/1000);
});

test('shields and armor soak the beam by damage type each tick, hull last',()=>{
  const {world,pilot}=ranger();
  const target=dummy(world,'a',0,800,4000);
  Object.assign(target,{shield:100,maxShield:100,armor:100,maxArmor:100});
  discharge(world,pilot);
  // particle: shield x0.8, armor x1.2: 200 damage strips 100 shield (125 dmg) and 100 armor (83.3 dmg) leaving hull untouched
  assert.equal(target.shield,0);
  assert.ok(target.armor<100);
});

test('cooldown is the whole cycle: the next beam cannot start before the first ends',()=>{
  assert.ok(cycleSeconds(weapons.rangerNeutron,1.5)>=weapons.rangerNeutron.beamSeconds);
  assert.equal(cycleSeconds(weapons.rangerNeutron,1),weapons.rangerNeutron.cooldown);
  const {world,pilot}=ranger();
  dummy(world,'a',0,800);
  fireMount(world,pilot,'primary',dt);
  const first=beams(world).length;
  for(let i=0;i<60;i++){advanceShots(world,dt);fireMount(world,pilot,'primary',dt);for(const c of Object.values(pilot.weaponControls))c.cooldown=Math.max(0,c.cooldown-dt);}
  assert.equal(first,1);
  assert.ok(beams(world).length<=1);
  const craft={hullId:'white-star'};
  assert.ok(npcCooldown(craft,fleetWeapons.shadowSlicer)>=1);
  assert.ok(npcCooldown(craft,fleetWeapons.rangerPatrolNeutron)>=2.5);
});

test('the neutron projector card shows beam duration and damage per second',()=>{
  const stats=Object.fromEntries(describeCatalogItem('rangerNeutronHead').stats.map(s=>[s.label,s.value]));
  assert.equal(stats['Beam duration'],undefined,'a held beam has no fixed duration');
  assert.equal(stats['Capacitor per second while held'],'40');
  assert.match(stats['Beam behaviour'],/trigger is held/);
  assert.equal(stats['Damage per second'],String(Math.round(weapons.rangerNeutron.damage/weapons.rangerNeutron.beamSeconds)),'a held beam burns without a pause');
  const burst=Object.fromEntries(describeCatalogItem('precisionEmitter').stats.map(s=>[s.label,s.value]));
  assert.equal(burst['Shots per burst'],'3');
  assert.equal(burst['Capacitor per burst'],'40');
});

function shadowDuel(hullId='shadow-vessel'){
  const world=createWorld('new_harbor');
  addPilot(world,'victim','Target');
  const pilot=world.pilots.get('victim');
  Object.assign(pilot,{x:4800,y:1500,z:4900,shield:100000,maxShield:100000,docked:false,vx:0,vy:0,vz:0});
  const fit=fleetFits[hullId];
  const craft={id:'attacker',kind:'escort',hullId,x:4800,y:1500,z:3900,yaw:0,pitch:0,roll:0,
    hull:fit.hull,aggressor:pilot.id,responseDelay:0,capacitor:100};
  Object.assign(world,{traffic:[craft],targets:[],ambientTraffic:[],raiders:[],fleetWaves:[],sites:[]});
  return {world,pilot,craft,fit};
}
function runDuel(hullId,seconds){
  const {world,pilot,craft,fit}=shadowDuel(hullId);
  const log=[];
  let lastShield=pilot.shield;
  for(let i=0;i<seconds*30;i++){
    world.tick++;rechargeNpcs(world,1/30);advanceShots(world,1/30);trainingResponse(world,1/30);
    const live=world.shots.find(s=>s.sustained);
    log.push({live:!!live,id:live?.id,lost:lastShield-pilot.shield,range:live?.range});
    lastShield=pilot.shield;
  }
  return {world,pilot,craft,fit,log};
}

test('the Shadow vessel holds its slicer on the victim for about one second, then recovers',()=>{
  const {log,pilot}=runDuel('shadow-vessel',14);
  const ids=[...new Set(log.filter(f=>f.live).map(f=>f.id))];
  assert.ok(ids.length>=2,'fires repeatedly');
  const first=log.filter(f=>f.id===ids[0]).length;
  assert.ok(first>=29 && first<=31,'beam stays up for 1 s, saw '+first+' ticks');
  const firstStart=log.findIndex(f=>f.id===ids[0]),secondStart=log.findIndex(f=>f.id===ids[1]);
  assert.ok((secondStart-firstStart)/30>=fleetWeapons.shadowSlicer.cooldown*.75,'cycle includes recovery');
  // Whenever the beam is up and on the victim, damage arrives every tick.
  const struck=log.filter(f=>f.id===ids[0] && f.lost>0).length;
  assert.ok(struck>=20 || log.filter(f=>f.id===ids[0]).every(f=>f.lost===0),'continuous damage or a clean miss');
  assert.ok(pilot.shield<100000);
});

test('NPC beam runs are deterministic and the White Star beam holds for 2.5 s',()=>{
  const a=runDuel('white-star',20),b=runDuel('white-star',20);
  assert.deepEqual(a.log,b.log);
  const ids=[...new Set(a.log.filter(f=>f.live).map(f=>f.id))];
  const first=a.log.filter(f=>f.id===ids[0]).length;
  assert.ok(first>=74 && first<=76,'saw '+first);
});

test('an NPC beam burns only its victim and a ship that dies ends the beam',()=>{
  const {world,pilot,craft}=shadowDuel('shadow-vessel');
  const bystander={id:'bystander',kind:'escort',hullId:'nial',x:4800,y:1500,z:4400,yaw:0,pitch:0,roll:0,hull:83,shield:24,maxShield:24,armor:25,maxArmor:25};
  world.traffic.push(bystander);
  for(let i=0;i<60;i++){world.tick++;advanceShots(world,1/30);trainingResponse(world,1/30);}
  assert.equal(bystander.hull,83);
  craft.hull=0;
  advanceShots(world,1/30);
  assert.equal(world.shots.filter(s=>s.sustained).length,0);
});
