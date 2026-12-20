import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,addPilot} from './flight.mjs';
import {advanceShots,fireMount} from './flight-combat.mjs';
import {deepAssayRadius,mine,miningView,oreBodies,miningDefinition,tungstenId} from './mining.mjs';
import {commodityRows} from './commodity-market.mjs';
import {occupiedHold} from './cargo.mjs';
import {serviceOrder} from './port-services.mjs';
import {firstBeltAsteroid,nearbyAsteroids} from './outer-asteroids.mjs';
import {asteroidAssay,collectOreChunks} from './asteroid-fracture.mjs';
function sweep(world,pilot,chunk,other){
 const starts=new Map([[pilot.id,{x:chunk.x-45,y:chunk.y,z:chunk.z}]]);
 Object.assign(pilot,{x:chunk.x+45,y:chunk.y,z:chunk.z});
 if(other){
   starts.set(other.id,{x:chunk.x-45,y:chunk.y,z:chunk.z});
   Object.assign(other,{x:chunk.x+45,y:chunk.y,z:chunk.z});
 }
 world.tick++;
 collectOreChunks(world,starts);
}
test('cutters share a fracture, respect range and cooldown and leave loose ore for sale',()=>{
 const w=createWorld('meridian_spur');addPilot(w,'a','A');addPilot(w,'b','B','meridian-surveyor');
 const a=w.pilots.get('a'),b=w.pilots.get('b'),site=w.sites.find(s=>s.id==='spur-vein');
 assert.ok(site);assert.equal(mine(w,'a'),false);
 for(const p of [a,b]){p.x=site.x;p.y=site.y;p.z=site.z;p.speed=0;}
 assert.equal(mine(w,'a'),true);assert.equal(a.account.ore??0,0);assert.equal(mine(w,'a'),false);
 assert.equal(miningView(w,a).fractures['ore-rock-0'].integrity,34);
 assert.equal(mine(w,'b'),true);assert.equal(b.account.ore??0,0);assert.equal(miningView(w).reserve,24);
 const debris=miningView(w,a).chunks;assert.equal(debris.reduce((sum,c)=>sum+c.units,0),6);
 assert.equal(oreBodies(w).some(r=>r.id==='ore-rock-0'),false);
 a.cargoCapacity=2;sweep(w,a,debris[0]);assert.equal(a.account.ore,2);
 a.docked=true;a.portId='spur';const credits=a.account.credits;
 serviceOrder(a,{id:1,action:'sellOre'});serviceOrder(a,{id:1,action:'sellOre'});
 assert.equal(a.account.credits,credits+14);assert.equal(a.account.ore,1);
});

test('beam and projectile damage fractures a distant rock; a missed shot does not damage it',()=>{
 for(const group of ['primary','secondary']){
  const w=createWorld('meridian_spur');addPilot(w,'miner','Miner');
  const pilot=w.pilots.get('miner'),site=w.sites.find(s=>s.id==='spur-vein');
  Object.assign(pilot,{x:site.x,y:site.y,z:site.z-260,yaw:Math.PI,pitch:0,speed:130});
  const shoot=()=>{Object.assign(pilot,{energyCooldown:0,kineticCooldown:0,capacitor:100});fireMount(w,pilot,group,1/30);for(let i=0;i<45;i++)advanceShots(w,1/30)};
  shoot();assert.equal(pilot.account.ore||0,0);
  Object.assign(pilot,{yaw:0,energyCooldown:0,kineticCooldown:0});
  assert.equal(w.mining?.fractures,undefined);
  shoot();
  // The coilgun carries a rock multiplier (B-R1) and splits this 72 integrity rock in one slug.
  if(group==='primary'){assert.ok(miningView(w,pilot).fractures['ore-rock-0'].integrity>0);assert.equal(w.mining.reserve,30);
  assert.equal(miningView(w,pilot).chunks.length,0);}
  for(let i=0;i<12 && !miningView(w,pilot).chunks.length;i++)shoot();
  assert.equal(w.mining.reserve,24);assert.equal(pilot.account.ore??0,0);
  const info=miningView(w,pilot);assert.equal(info.fractures['ore-rock-0'].integrity,0);
  assert.equal(info.chunks.reduce((sum,c)=>sum+c.units,0),6);
 }
});

test('legacy commercial reserve allocates its rich seam once, even when the breaking pilot has a full hold',()=>{
 const w=createWorld('meridian_spur');
 addPilot(w,'a','A');addPilot(w,'b','B','meridian-surveyor');
 const a=w.pilots.get('a'),b=w.pilots.get('b');
 const rocks=oreBodies(w),rich=rocks.find(rock=>rock.id===miningDefinition.richRockId);
 for(const pilot of [a,b])Object.assign(pilot,{x:rich.x,y:rich.y,z:rich.z-20,speed:0,cargoCapacity:10});
 // Old saves have only the shared reserve. Assign the pocket from within it.
 w.mining={reserve:9};
 b.account.ore=b.cargoCapacity;
 assert.equal(mine(w,'b',rich.id),true);
 const chunks=miningView(w,a).chunks;
 assert.equal(chunks.reduce((sum,c)=>sum+c.units,0),6);
 assert.equal(w.mining.reserve,3);assert.equal(w.mining.richReserve,0);
 assert.equal(mine(w,'a',rich.id),false);
 w.mining=JSON.parse(JSON.stringify(w.mining));
 sweep(w,b,chunks[0]);assert.equal(miningView(w,a).chunks.reduce((sum,c)=>sum+c.units,0),6);
 for(const chunk of chunks)sweep(w,a,chunk);
 assert.equal(a.account.ore,6);assert.deepEqual(miningView(w,a).chunks,[]);
 assert.equal(b.account.ore,10);
 // Some older saves consumed ordinary ore from the shared pile first.
 w.mining={reserve:2,richReserve:5};
 oreBodies(w);
 assert.equal(w.mining.richReserve,2);
 assert.equal(Object.values(w.mining.veinReserves).reduce((sum,units)=>sum+units,0),2);
});

test('outer belt ore comes from the moving rock hit first and pays at a local trading post',()=>{
 for(const group of ['primary','secondary']){
  const w=createWorld('epsilon');addPilot(w,'miner','Miner');
  const pilot=w.pilots.get('miner'),rock=firstBeltAsteroid(w);
  Object.assign(pilot,{x:rock.x,y:rock.y,z:rock.z-rock.radius-65,yaw:0,pitch:0,
    vx:rock.vx,vy:rock.vy,vz:rock.vz,speed:Math.hypot(rock.vx,rock.vy,rock.vz)});
  const target=w.targets[0],wasHull=target.hull,wasShield=target.shield;
  Object.assign(target,{x:rock.x,y:rock.y,z:rock.z+rock.radius+50});
  fireMount(w,pilot,group,1/30);
  for(let frame=0;frame<20;frame++){w.tick++;advanceShots(w,1/30);}
  assert.equal(target.hull,wasHull);assert.equal(target.shield,wasShield);
  assert.equal(pilot.account.ore??0,0);
  assert.ok(miningView(w,pilot).fractures[rock.id].integrity<asteroidAssay(rock).maxIntegrity);
  if(group==='primary')assert.equal(miningView(w,pilot).inRange,true);
  for(let i=0;i<3 && !miningView(w,pilot).chunks.length;i++){w.tick+=90;mine(w,'miner',rock.id);}
  pilot.cargoCapacity=1;sweep(w,pilot,miningView(w,pilot).chunks[0]);
  assert.equal(w.mining.beltReserves[rock.id],0);
  pilot.docked=true;pilot.portId='station';
  const before=pilot.account.credits;
  serviceOrder(pilot,{id:1,action:'sellOre'},w);
  assert.equal(pilot.account.credits,before+9);assert.equal(pilot.account.ore,0);
 }
});

test('two pilots share the last outer crate across serialization and cannot extract at high relative speed',()=>{
 const w=createWorld('new_harbor');addPilot(w,'a','Alpha');addPilot(w,'b','Beta');
 const rock=firstBeltAsteroid(w),a=w.pilots.get('a'),b=w.pilots.get('b');
 for(const p of [a,b])Object.assign(p,{x:rock.x,y:rock.y,z:rock.z-rock.radius-114,
   vx:rock.vx,vy:rock.vy,vz:rock.vz});
 w.mining={beltReserves:{[rock.id]:1}};
 a.vx+=35;assert.equal(mine(w,'a',rock.id),false);
 assert.match(a.account.miningMessage,/drift/);a.vx-=35;
 assert.equal(mine(w,'a',rock.id),true);assert.equal(a.account.ore??0,0);
 w.mining=JSON.parse(JSON.stringify(w.mining));
 assert.equal(mine(w,'b',rock.id),true);
 const [chunk]=miningView(w,a).chunks;
 sweep(w,a,chunk,b);
 assert.equal(a.account.ore,1);assert.equal(b.account.ore??0,0);assert.deepEqual(miningView(w,b).chunks,[]);
 assert.equal(mine(w,'b',rock.id),false);
});

test('the deep belt plots a nearby natural deposit and consumes its own stock',()=>{
 const w=createWorld('epsilon');addPilot(w,'miner','Miner');
 const pilot=w.pilots.get('miner'),survey=firstBeltAsteroid(w);
 const [rock]=nearbyAsteroids(w,{x:18300,y:0,z:0},1400);
 assert.ok(rock && rock.id!==survey.id);
 Object.assign(pilot,{x:rock.x,y:rock.y,z:rock.z-rock.radius-50,vx:rock.vx,vy:rock.vy,vz:rock.vz});
 const view=miningView(w,pilot);
 assert.equal(view.contact.id,rock.id);assert.equal(view.id,rock.id);
 assert.equal(view.contact.kind,'asteroid');assert.equal(view.waypoint.kind,'asteroid');
 assert.ok(view.contact.radius>rock.radius && view.contact.radius<rock.radius+view.range);
 assert.ok(view.waypoint.radius>survey.radius && view.waypoint.radius<survey.radius+view.range);
 assert.equal(view.waypoint.id,survey.id);assert.equal(view.distance,50);
 assert.equal(mine(w,'miner'),true);
 assert.ok(miningView(w,pilot).fractures[rock.id]);assert.equal(pilot.account.ore??0,0);
});

test('a rich deep claim shares its last two premium crates across holds and pays the market bid',()=>{
 const w=createWorld('epsilon');
 const [rock]=nearbyAsteroids(w,{x:deepAssayRadius+2600,y:0,z:0},1600).sort((a,b)=>b.radius-a.radius);
 w.mining={beltReserves:{[rock.id]:2}};
 for(const id of ['a','b']){
   addPilot(w,id,id);
   const p=w.pilots.get(id);
   Object.assign(p,{x:rock.x,y:rock.y,z:rock.z+rock.radius+30,vx:rock.vx,vy:rock.vy,vz:rock.vz});
   assert.equal(miningView(w,p).tungsten,true);
   assert.equal(mine(w,id,rock.id),true);
 }
 const a=w.pilots.get('a');while(!miningView(w,a).chunks.length){w.tick+=90;assert.equal(mine(w,'a',rock.id),true);}
 const chunks=miningView(w,a).chunks;
 for(const [i,id] of ['a','b'].entries()){
   const p=w.pilots.get(id);p.cargoCapacity=1;sweep(w,p,chunks[i]);
   assert.equal(p.account.commodityCargo[tungstenId],1);
   assert.equal(occupiedHold(p.account),1);
   assert.equal(p.account.ore || 0,0);
 }
 assert.equal(w.mining.beltReserves[rock.id],0);
 const p=w.pilots.get('a');p.docked=true;p.portId='station';
 const row=commodityRows('station').find(item=>item.id===tungstenId);
 const before=p.account.credits;
 serviceOrder(p,{id:1,action:'sellCommodity',commodityId:tungstenId,quantity:1,stock:row.stock,portId:'station'},w);
 assert.equal(p.account.credits-before,51);assert.equal(occupiedHold(p.account),0);
 assert.equal(w.pilots.get('b').account.commodityCargo[tungstenId],1);
});

test('braking near a common rock retains the known tungsten course and still permits a local bulk cut',()=>{
 const world=createWorld('epsilon');
 addPilot(world,'miner','Miner');
 const pilot=world.pilots.get('miner');
 const rocks=nearbyAsteroids(world,{x:18300,y:0,z:0},1200);
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const rich=rocks.find(a=>a.radius>=42 && rocks.some(b=>b.radius<42 && distance(a,b)>350 && distance(a,b)<750));
 const bulk=rocks.find(b=>b.radius<42 && distance(rich,b)>350 && distance(rich,b)<750);
 function stopAt(rock) {
   Object.assign(pilot,{x:rock.x,y:rock.y,z:rock.z+rock.radius+25,vx:rock.vx,vy:rock.vy,vz:rock.vz});
 }
 stopAt(rich);
 assert.equal(miningView(world,pilot).id,rich.id);
 stopAt(bulk);
 const local=miningView(world,pilot);
 assert.equal(local.id,bulk.id);
 assert.equal(local.prospect.id,rich.id);
 assert.equal(mine(world,'miner'),true);
 assert.equal(pilot.account.ore??0,0);assert.ok(miningView(world,pilot).fractures[bulk.id]);
 stopAt(rich);
 assert.equal(miningView(world,pilot).id,rich.id);
 Object.assign(pilot,{x:0,y:0,z:0});
 assert.equal(miningView(world,pilot).tungsten,false);
 assert.equal(miningView(world,pilot).prospect,undefined);
});

