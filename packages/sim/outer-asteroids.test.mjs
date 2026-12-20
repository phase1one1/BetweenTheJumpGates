import assert from 'node:assert/strict';
import test from 'node:test';
import {BELT_INNER_RADIUS, SYSTEM_RADIUS, MAX_ASTEROID_SPEED, firstBeltAsteroid, giantAsteroids, nearbyAsteroids} from './outer-asteroids.mjs';
import {planetBody} from './planet-flight.mjs';

const epsilon = {systemId:'epsilon',tick:123.5};
const rim = {x:17600,y:0,z:0};
const origin = {x:0,y:0,z:0};
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const ids = rocks => rocks.map(rock=>rock.id).sort();

test('sparse inner belts can be encountered within three kilometres of the center', () => {
  // Rock density was halved on 2026-11-28 (ROCK_DENSITY), so the sparse inner belt needs a slightly wider look.
  for (const systemId of ['epsilon','new_harbor','minbar','narn','meridian_spur']) {
    const rocks = nearbyAsteroids({systemId,tick:0},origin,3000);
    assert.ok(rocks.length>0,systemId);
    assert.ok(rocks.every(rock=>distance(origin,rock)-rock.radius>=BELT_INNER_RADIUS),systemId);
  }
});

test('the inner belt grows denser toward 20 km and the fringe reaches the new perimeter', () => {
  assert.deepEqual(nearbyAsteroids(epsilon,origin,BELT_INNER_RADIUS),[]);
  for (const axis of ['x','y','z']) {
    for (const sign of [-1,1]) {
      let previous = 0;
      for (const radial of [5000,9250,13500,18000]) {
        const position = {...origin,[axis]:radial*sign};
        // The larger globe clears complete asteroid orbits on both sides of a
        // system. Sample enough open space to measure the sparse inner band.
        const rocks = nearbyAsteroids(epsilon,position,3000);
        assert.ok(rocks.length>previous, axis+' '+sign+' at '+radial);
        previous = rocks.length;
      }
      const edge = {...origin,[axis]:SYSTEM_RADIUS*sign};
      const outermost = nearbyAsteroids(epsilon,edge,2300);
      assert.ok(outermost.length>0);
      assert.ok(outermost.every(rock=>distance(rock,origin)+rock.radius<=SYSTEM_RADIUS));
    }
  }
});

test('a version 7 fracture keeps its outer belt giant and fragment IDs after the chart expands',()=>{
  // Before the expansion this giant was on a 19.3 km orbit in Epsilon.
  const id='outer-rock-epsilon-31.65.147';
  const rock=giantAsteroids(epsilon,0).find(body=>body.id===id);
  assert.ok(rock);
  assert.ok(distance(rock,{x:-3512.679136058694,y:1914.673847412762,z:-18883.763721144715})<1e-6);
  const restored={...epsilon,tick:0,mining:{fractures:{[id]:{integrity:0}}}};
  const contacts=nearbyAsteroids(restored,rock,0);
  assert.ok(!contacts.some(body=>body.id===id));
  const pieces=nearbyAsteroids(restored,rock,rock.radius).filter(body=>body.fragmentOf===id);
  assert.deepEqual(ids(pieces),Array.from({length:5},(_,i)=>id+'-frag-'+i));
});

test('giant-only and ordinary queries agree across old and expanded belt bands',()=>{
  const all=nearbyAsteroids(epsilon,origin,SYSTEM_RADIUS).filter(rock=>rock.giant);
  assert.deepEqual(ids(giantAsteroids(epsilon)),ids(all));
  assert.ok(all.some(rock=>distance(rock,origin)>20000));
});

test('survey contact is a real, mineable moving body, stable across matching snapshots and a restored clock', () => {
  const restored = {...epsilon,tick:0.5,beltTickOffset:123};
  const ore = firstBeltAsteroid(epsilon);
  assert.deepEqual(firstBeltAsteroid(restored),ore);
  assert.deepEqual(nearbyAsteroids(epsilon,ore,0).find(rock=>rock.id===ore.id),ore);
  assert.ok(ore.oreRock && ore.initialOre>=2);
  assert.ok(distance(ore,origin)-ore.radius>BELT_INNER_RADIUS);
  assert.deepEqual(nearbyAsteroids(restored,rim,900),nearbyAsteroids(epsilon,rim,900));
  const other = firstBeltAsteroid({systemId:'narn',tick:epsilon.tick});
  assert.notEqual(other.seed,ore.seed);
  assert.ok(distance(ore,other)>100);
});

test('repeat belt scans respect changed clearance sites, query modes and clocks',()=>{
  const world={...epsilon,sites:[]};
  const scan=()=>nearbyAsteroids(world,rim,2400);
  const first=scan(),rock=first.find(body=>!body.giant);
  assert.ok(rock);
  world.sites.push({kind:'port',x:rock.x,y:rock.y,z:rock.z,radius:100});
  assert.ok(!scan().some(body=>body.id===rock.id));
  world.sites.length=0;
  nearbyAsteroids(world,rim,2400,world.tick,true);
  world.tick+=300;
  assert.notDeepEqual(scan(),first);
  world.tick-=300;
  assert.deepEqual(scan(),first);
});

test('sampled bodies tumble independently and orbit the true system center with matching tangential velocities', () => {
  const rocks = nearbyAsteroids(epsilon,rim,2400);
  assert.ok(rocks.length>40);
  assert.ok(new Set(rocks.map(rock=>Math.round(rock.radius))).size>15);
  assert.ok(new Set(rocks.map(rock=>rock.spinAxis.x)).size>40);
  for (const rock of rocks) {
    const speed = Math.hypot(rock.vx,rock.vy,rock.vz);
    assert.ok(speed>0 && speed<=MAX_ASTEROID_SPEED);
    const crossX = rock.y*rock.vz-rock.z*rock.vy;
    const crossY = rock.z*rock.vx-rock.x*rock.vz;
    const crossZ = rock.x*rock.vy-rock.y*rock.vx;
    const momentum = Math.hypot(crossX,crossY,crossZ);
    const r = distance(rock,origin);
    const dt = 150;
    const angle = dt*speed/r;
    const future = {
      x:rock.x*Math.cos(angle)+rock.vx*r/speed*Math.sin(angle),
      y:rock.y*Math.cos(angle)+rock.vy*r/speed*Math.sin(angle),
      z:rock.z*Math.cos(angle)+rock.vz*r/speed*Math.sin(angle),
    };
    const found = nearbyAsteroids(epsilon,future,0,epsilon.tick+dt*30).find(other=>other.id===rock.id);
    assert.ok(found && distance(future,found)<1e-7);
    assert.ok(Math.abs(found.x*crossX+found.y*crossY+found.z*crossZ)/momentum<1e-8);
    assert.ok(Math.abs(Math.hypot(...Object.values(rock.spinAxis))-1)<1e-12);
    assert.ok(rock.spinRate>0);
  }
});

test('collision queries include rock surfaces, agree across overlapping searches and clock revolutions', () => {
  for (const tick of [0,12345,90000000]) {
    const wide = nearbyAsteroids(epsilon,rim,2300,tick);
    assert.equal(new Set(ids(wide)).size,wide.length);
    for (const rock of wide.slice(0,20)) {
      const surface = {x:rock.x+rock.radius-0.001,y:rock.y,z:rock.z};
      assert.ok(nearbyAsteroids(epsilon,surface,0,tick).some(other=>other.id===rock.id));
    }
    for (const center of [rim,{...rim,x:rim.x+650},{...rim,y:-550}]) {
      const expected = wide.filter(rock=>distance(rock,center)<=700+rock.radius);
      assert.deepEqual(ids(nearbyAsteroids(epsilon,center,700,tick)),ids(expected));
    }
  }
});

test('the planetary approach and exterior authored berths remain clear for the whole orbit', () => {
  const port = {...rim,id:'remote-port',kind:'port',radius:80};
  const world = {...epsilon,sites:[port]};
  assert.ok(nearbyAsteroids(epsilon,port,1000).length>0);
  for (const tick of [0,30000,900000]) {
    assert.deepEqual(nearbyAsteroids(world,port,1000+port.radius,tick),[]);
    assert.deepEqual(nearbyAsteroids(world,planetBody,planetBody.radius+1000,tick),[]);
  }
});
