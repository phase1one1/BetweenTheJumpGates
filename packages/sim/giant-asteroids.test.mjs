import test from 'node:test';
import assert from 'node:assert/strict';
import {missionDefinitions} from '../../content/missions/index.mjs';
import {createRegion} from './regional.mjs';
import {createWorld,addPilot} from './flight.mjs';
import {advanceShots,fireMount} from './flight-combat.mjs';
import {resolveShipCollisions} from './flight-collisions.mjs';
import {stagingObstacles} from './gate-avoidance.mjs';
import {mine,miningView} from './mining.mjs';
import {asteroidAssay,damageAsteroid,rockBroken} from './asteroid-fracture.mjs';
import {BELT_INNER_RADIUS,SYSTEM_RADIUS,GIANT_FRAGMENTS,GIANT_FRACTION,GIANT_INTEGRITY_FACTOR,GIANT_RADIUS,GIANT_MIN_ORBIT,giantAsteroids,giantFragments,maxRockRadius,nearbyAsteroids} from './outer-asteroids.mjs';
import {planetBody} from './planet-flight.mjs';

const region=createRegion();
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const sceneryRadius=site=>site.radius??0;

const laneDistance=(p)=>{// distance to the station-to-gate lane segment (0,0,-600)-(0,0,4300)
  const z=Math.max(-600,Math.min(4300,p.z));
  return Math.hypot(p.x,p.y,p.z-z);
};
const later=40*60*30;// 40 minutes on: every giant has moved along its ring

test('giants are generated from belt slots: a named fraction, deterministic, 5x-rock radius and 4x integrity, at least 1 km outside the belt start',()=>{
  assert.equal(GIANT_RADIUS,7.5*maxRockRadius);
  assert.ok(GIANT_FRACTION>0 && GIANT_FRACTION<0.01);
  assert.equal(GIANT_MIN_ORBIT,BELT_INNER_RADIUS+1000);
  const small=asteroidAssay({radius:maxRockRadius,x:5000,y:0,z:0}).maxIntegrity;
  for(const [systemId,world] of region){
    const giants=giantAsteroids(world,0);
    assert.ok(giants.length>=8,systemId+' has '+giants.length);
    assert.deepEqual(giantAsteroids({systemId},0).map(g=>[g.id,g.x,g.y,g.z]),giants.map(g=>[g.id,g.x,g.y,g.z]),'same set from the system id alone');
    assert.deepEqual(giantAsteroids({systemId},later).map(g=>g.id).sort(),giants.map(g=>g.id).sort(),'the same rocks later on');
    for(const giant of giants) {
      assert.match(giant.id,/^outer-rock-/,'an ordinary belt slot id');
      assert.equal(giant.radius,GIANT_RADIUS);
      assert.equal(giant.giant,true);assert.equal(giant.initialOre,0);
      assert.equal(asteroidAssay(giant).maxIntegrity,GIANT_INTEGRITY_FACTOR*small);
      const orbit=Math.hypot(giant.x,giant.y,giant.z);
      assert.ok(orbit>=GIANT_MIN_ORBIT && orbit+GIANT_RADIUS<=SYSTEM_RADIUS,systemId+' orbit '+orbit);
      assert.ok(Math.hypot(giant.vx,giant.vy,giant.vz)>0,'a giant rides its ring');
    }
    // nearbyAsteroids lists the very same giant from a nearby point, flagged and unchanged
    const probe=giants[0],listed=nearbyAsteroids({systemId,tick:0},probe,500).find(rock=>rock.id===probe.id);
    assert.ok(listed?.giant && listed.x===probe.x);
  }
});

test('giants never block the dock and gate lane, the planet, sites or the sighting point, at any moment of their orbit',()=>{
  for(const [systemId,world] of region){
    for(const tick of [0,later]) for(const giant of giantAsteroids(world,tick)) {
      for(const site of world.sites)if(['port','gate','signal'].includes(site.kind))assert.ok(distance(giant,site)>=giant.radius+sceneryRadius(site)+1000,systemId+' '+giant.id+' near '+site.id);
      assert.ok(laneDistance(giant)>=giant.radius+1300,systemId+' '+giant.id+' on the lane at '+tick);
      assert.ok(distance(giant,planetBody)>=planetBody.radius+giant.radius+1000,systemId+' on the planet');
      assert.ok(distance(giant,{x:6800,y:350,z:5400})>=giant.radius+700,systemId+' on the sighting point');
    }
  }
});

test('giants keep clear of every authored mission position and of the generated contract fight area',()=>{
  // Missions place their points with landmarkPoint (gate phase 2), so read the resolved definitions, not the source text.
  const points=[];
  const walk=(node,systemId)=>{
    if(Array.isArray(node)){node.forEach(child=>walk(child,systemId));return;}
    if(!node||typeof node!=='object')return;
    const localSystem=node.systemId??systemId;
    for(const [key,value] of Object.entries(node)){
      if((key==='position'||key==='destination')&&Array.isArray(value)&&value.length===3&&value.every(Number.isFinite))points.push({x:value[0],y:value[1],z:value[2],systemId:localSystem});
      else walk(value,localSystem);
    }
  };
  walk(missionDefinitions);
  assert.ok(points.length>20,'found authored mission positions');
  // mission-contracts.mjs: fights at x 3600-4500, z 3000-3800; the observation contact at (6800,350,5400)
  for(const x of [3600,4500])for(const z of [3000,3800])points.push({x,y:120,z},{x:x+600,y:130,z:z+150});
  points.push({x:6800,y:350,z:5400});
  for(const [systemId,world] of region)
    for(const tick of [0,later])
      for(const giant of giantAsteroids(world,tick))
        for(const point of points.filter(point=>!point.systemId||point.systemId===systemId))
          assert.ok(distance(giant,point)>giant.radius+200,systemId+' '+giant.id+' at '+JSON.stringify(point)+' tick '+tick);
});

test('a player flying the belt usually has a giant in view: most of the belt has one within the 12 km render horizon',()=>{
  for(const systemId of ['epsilon','narn','minbar','centauri_prime','kar_desh_belt','selari_crossing']) {
    const giants=giantAsteroids({systemId},0);
    let seen=0,n=0;
    for(let i=0;i<300;i++){
      const r=GIANT_MIN_ORBIT+(SYSTEM_RADIUS-GIANT_MIN_ORBIT)*Math.cbrt((i*0.618034)%1),u=2*((i*0.381966+0.1)%1)-1,a=i*2.399963,s=Math.sqrt(1-u*u);
      const p={x:r*s*Math.cos(a),y:r*u,z:r*s*Math.sin(a)};
      n++;if(giants.some(g=>distance(g,p)<=12000))seen++;
    }
    assert.ok(seen/n>=0.8,systemId+' '+(seen/n));
  }
});

test('no asteroids in hyperspace: a combat-space world and a hyperspace view list none',()=>{
  const giant=giantAsteroids({systemId:'epsilon'})[0];
  assert.ok(nearbyAsteroids({systemId:'epsilon',tick:0},giant,2000).some(rock=>rock.giant));
  assert.deepEqual(nearbyAsteroids({systemId:'epsilon',tick:0,combatSpace:true},giant,2000),[]);
  assert.deepEqual(nearbyAsteroids({systemId:'epsilon',tick:0,combatSpace:true},{x:9000,y:0,z:0},4000),[]);
  assert.deepEqual(giantAsteroids({systemId:'epsilon',combatSpace:true}),[]);
});

test('a giant stops a beam and a shot aimed through it, and is whittled down',()=>{
  for(const group of ['primary','secondary']) {
    const w=createWorld('epsilon');addPilot(w,'p','P');
    const pilot=w.pilots.get('p'),giant=giantAsteroids(w)[0],target=w.targets[0],hull=target.hull,shield=target.shield;
    // Fire along +z through the giant at a drone parked behind it.
    Object.assign(pilot,{x:giant.x,y:giant.y,z:giant.z-giant.radius-300,yaw:0,pitch:0,vx:0,vy:0,vz:0,speed:0,energyCooldown:0,kineticCooldown:0,capacitor:100});
    Object.assign(target,{x:giant.x,y:giant.y,z:giant.z+giant.radius+150,vx:0,vy:0,vz:0});
    fireMount(w,pilot,group,1/30);
    for(let i=0;i<60;i++){w.tick++;advanceShots(w,1/30);}
    assert.equal(target.hull,hull,group+' hull');assert.equal(target.shield,shield,group+' shield');
    const record=w.mining?.fractures?.[giant.id];
    assert.ok(record && record.integrity<record.maxIntegrity && record.integrity>0,group+' giant was hit but is not broken');
  }
});

test('beam hits on a giant do not ask the save host for a checkpoint each tick; breaking it does',()=>{
  // The host checkpoints (a blocking database write) whenever mining.saveRevision changes; a beam hits every tick.
  const w=createWorld('epsilon');addPilot(w,'p','P');
  const pilot=w.pilots.get('p'),giant=giantAsteroids(w)[0],max=asteroidAssay(giant).maxIntegrity;
  for(let i=0;i<10;i++)damageAsteroid(w,giant,1,pilot);
  assert.equal(w.mining.saveRevision??0,0,'partial damage leaves the save revision alone');
  assert.ok(w.mining.revision>=10,'the damage revision still counts every hit');
  assert.equal(damageAsteroid(w,giant,max,pilot),'fracture');
  assert.equal(w.mining.saveRevision,1,'the break is one checkpoint');
});

test('a broken giant leaves small rocks that are cut for ore like any other',()=>{
  const w=createWorld('epsilon');addPilot(w,'p','P');
  const pilot=w.pilots.get('p'),giant=giantAsteroids(w)[0];
  assert.equal(damageAsteroid(w,giant,asteroidAssay(giant).maxIntegrity,pilot),'fracture');
  assert.ok(rockBroken(w,giant));
  assert.match(pilot.account.miningMessage,/Giant asteroid shattered/);
  const rocks=nearbyAsteroids(w,giant,GIANT_RADIUS+100);
  assert.ok(!rocks.some(rock=>rock.id===giant.id),'the giant is gone');
  const pieces=rocks.filter(rock=>rock.fragmentOf===giant.id);
  assert.equal(pieces.length,GIANT_FRAGMENTS);
  for(const piece of pieces) {
    assert.ok(piece.radius<maxRockRadius && piece.initialOre>=2,'ordinary small rock with ore');
    assert.ok(distance(piece,giant)+piece.radius<giant.radius,'inside the old giant');
  }
  assert.deepEqual(giantFragments(giant).map(p=>p.id),pieces.map(p=>p.id).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})));
  // Cut one with the extractor: it fractures and drops mineral chunks.
  const piece=pieces[0];
  Object.assign(pilot,{x:piece.x,y:piece.y,z:piece.z-piece.radius-40,vx:0,vy:0,vz:0,speed:0,energyCooldown:0});
  let guard=0;
  while(!miningView(w,pilot).chunks.length && guard++<12){w.tick+=90;pilot.miningReadyTick=0;mine(w,'p',piece.id);}
  assert.ok(miningView(w,pilot).chunks.length>0,'fragment yields ore chunks');
});

test('the gate autopilot plans round a giant and an NPC ship pushed into one slides out',()=>{
  const w=createWorld('epsilon');addPilot(w,'p','P');
  const pilot=w.pilots.get('p'),giant=giantAsteroids(w)[0];
  Object.assign(pilot,{x:giant.x,y:giant.y,z:giant.z-giant.radius-300});
  assert.ok(stagingObstacles(w,pilot).some(([x,y,z,r])=>x===Math.round(giant.x) && r>giant.radius),'giant is a keep-out sphere');
  const drone=w.targets[0];
  const start={x:giant.x,y:giant.y,z:giant.z-giant.radius-80};
  Object.assign(drone,{...start,vx:0,vy:0,vz:0});
  const starts=new Map([[drone.id,{...start}]]);
  drone.z=giant.z-giant.radius*.3;// kinematic step straight into the rock
  resolveShipCollisions(w,[],starts,1/30,()=>0);
  assert.ok(distance(drone,giant)>=giant.radius,'outside the giant');
  assert.ok(drone.z<giant.z,'on the side it came from');
});
